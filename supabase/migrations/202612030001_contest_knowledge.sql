-- Run once in the Supabase SQL Editor or through supabase db push.
begin;

create table public.knowledge_entries (
    id uuid primary key,
    author_id uuid not null references auth.users(id) on delete cascade,
    contest_id text not null check (contest_id in (
        'advertising', 'biomedical-design', 'challenge-academic', 'challenge-business',
        'computer-design', 'cumcm', 'electronics', 'fltrp', 'innovation', 'lanqiao',
        'life-science', 'mathematics', 'mechanical-design', 'medical-innovation', 'physics-experiment'
    )),
    kind text not null check (kind in ('resource', 'pitfall')),
    title text not null check (length(trim(title)) between 1 and 100),
    body text not null check (length(trim(body)) between 1 and 5000),
    url text check (length(url) <= 2048 and url ~* '^https?://[^[:space:]/]+[^[:space:]]*$'),
    file_name text check (length(file_name) between 5 and 160 and lower(right(file_name, 4)) = '.pdf'),
    file_hash text check (file_hash ~ '^[0-9a-f]{64}$'),
    check ((file_name is null) = (file_hash is null)),
    state text not null default 'draft' check (state in ('draft', 'published', 'withdrawn')),
    created_at timestamptz not null default now()
);
create index knowledge_entries_public_feed on public.knowledge_entries (created_at desc, id desc)
    where state = 'published';
create index knowledge_entries_contest_feed on public.knowledge_entries (contest_id, created_at desc, id desc)
    where state = 'published';
alter table public.knowledge_entries enable row level security;
revoke all on public.knowledge_entries from public, anon, authenticated;
grant select (id, author_id, contest_id, kind, title, body, url, file_name, state, created_at)
    on public.knowledge_entries to anon, authenticated;
create policy "Read public shares or your own drafts" on public.knowledge_entries
    for select to anon, authenticated
    using (state = 'published' or author_id = (select auth.uid()));

-- Read the actual confirmed email managed by Auth. User-editable metadata never grants membership.
create function public.knowledge_is_fudan_member() returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (select 1 from auth.users u where u.id = (select auth.uid())
        and u.email_confirmed_at is not null
        and lower(u.email) ~ '^[^@[:space:]]+@(m\.)?fudan\.edu\.cn$');
$$;

create function public.knowledge_begin(
    p_id uuid, p_contest_id text, p_kind text, p_title text, p_body text,
    p_url text, p_file_name text, p_file_hash text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
    existing public.knowledge_entries%rowtype;
begin
    if not public.knowledge_is_fudan_member() then
        raise exception 'fudan_email_required' using errcode = '42501';
    end if;
    -- A client-generated draft ID also makes response loss and double submits retryable.
    insert into public.knowledge_entries
        (id, author_id, contest_id, kind, title, body, url, file_name, file_hash)
        values (p_id, auth.uid(), p_contest_id, p_kind, trim(p_title), trim(p_body),
            nullif(trim(p_url), ''), nullif(trim(p_file_name), ''), nullif(p_file_hash, ''))
        on conflict (id) do nothing;
    select * into existing from public.knowledge_entries where id = p_id for update;
    if existing.author_id <> auth.uid() or existing.state = 'withdrawn'
        or row(existing.contest_id, existing.kind, existing.title, existing.body,
               existing.url, existing.file_name, existing.file_hash)
            is distinct from row(p_contest_id, p_kind, trim(p_title), trim(p_body),
                                 nullif(trim(p_url), ''), nullif(trim(p_file_name), ''), nullif(p_file_hash, '')) then
        raise exception 'draft_conflict' using errcode = '22023';
    end if;
    return existing.state;
end;
$$;

create function public.knowledge_publish(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
    entry public.knowledge_entries%rowtype;
begin
    if not public.knowledge_is_fudan_member() then
        raise exception 'fudan_email_required' using errcode = '42501';
    end if;
    select * into entry from public.knowledge_entries
        where id = p_id and author_id = auth.uid() for update;
    if not found or entry.state = 'withdrawn' then
        raise exception 'draft_unavailable' using errcode = '42501';
    end if;
    if entry.state = 'published' then return; end if;
    if entry.file_name is not null and not exists (
        select 1 from storage.objects where bucket_id = 'contest-knowledge'
            and name = entry.author_id::text || '/' || entry.id::text || '.pdf'
    ) then raise exception 'attachment_missing'; end if;
    update public.knowledge_entries set state = 'published', created_at = now() where id = p_id;
end;
$$;

-- Hide the entry before deleting its file through the Storage API. A retry can finish either step.
create function public.knowledge_withdraw(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
    update public.knowledge_entries set state = 'withdrawn'
        where id = p_id and author_id = auth.uid();
    if not found then raise exception 'entry_unavailable' using errcode = '42501'; end if;
end;
$$;

create function public.knowledge_finish_withdraw(p_id uuid) returns void
language sql security definer set search_path = '' as $$
    delete from public.knowledge_entries k where k.id = p_id and k.author_id = auth.uid()
        and k.state = 'withdrawn' and not exists (
            select 1 from storage.objects o where o.bucket_id = 'contest-knowledge'
                and o.name = k.author_id::text || '/' || k.id::text || '.pdf'
        );
$$;
revoke all on function public.knowledge_is_fudan_member(), public.knowledge_begin(uuid,text,text,text,text,text,text,text),
    public.knowledge_publish(uuid), public.knowledge_withdraw(uuid), public.knowledge_finish_withdraw(uuid)
    from public, anon, authenticated;
grant execute on function public.knowledge_is_fudan_member(), public.knowledge_begin(uuid,text,text,text,text,text,text,text),
    public.knowledge_publish(uuid), public.knowledge_withdraw(uuid), public.knowledge_finish_withdraw(uuid)
    to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
    values ('contest-knowledge', 'contest-knowledge', false, 5242880, array['application/pdf']);
create policy "Read published PDFs or own attachments" on storage.objects
    for select to anon, authenticated using (
        bucket_id = 'contest-knowledge' and exists (
            select 1 from public.knowledge_entries k
            where storage.objects.name = k.author_id::text || '/' || k.id::text || '.pdf'
                and k.file_name is not null and (k.state = 'published' or k.author_id = (select auth.uid()))
        )
    );
create policy "Upload one PDF for your own draft" on storage.objects
    for insert to authenticated with check (
        bucket_id = 'contest-knowledge' and (select public.knowledge_is_fudan_member())
        and exists (select 1 from public.knowledge_entries k where k.author_id = (select auth.uid())
            and storage.objects.name = k.author_id::text || '/' || k.id::text || '.pdf'
            and k.file_name is not null and k.state = 'draft')
    );
create policy "Remove your withdrawn attachment" on storage.objects
    for delete to authenticated using (
        bucket_id = 'contest-knowledge' and exists (
            select 1 from public.knowledge_entries k where k.author_id = (select auth.uid())
                and storage.objects.name = k.author_id::text || '/' || k.id::text || '.pdf'
                and k.state = 'withdrawn')
    );
commit;

-- Apply after 202612030001_contest_knowledge.sql. Anonymous Supabase Auth users
-- have an auth.uid() and the authenticated role just like existing authors.
begin;

create or replace function public.knowledge_begin(
    p_id uuid, p_contest_id text, p_kind text, p_title text, p_body text,
    p_url text, p_file_name text, p_file_hash text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
    author uuid := auth.uid();
    existing public.knowledge_entries%rowtype;
begin
    if author is null then
        raise exception 'author_session_required' using errcode = '42501';
    end if;
    insert into public.knowledge_entries
        (id, author_id, contest_id, kind, title, body, url, file_name, file_hash)
        values (p_id, author, p_contest_id, p_kind, trim(p_title), trim(p_body),
            nullif(trim(p_url), ''), nullif(trim(p_file_name), ''), nullif(p_file_hash, ''))
        on conflict (id) do nothing;
    select * into existing from public.knowledge_entries where id = p_id for update;
    if existing.author_id <> author or existing.state = 'withdrawn'
        or row(existing.contest_id, existing.kind, existing.title, existing.body,
               existing.url, existing.file_name, existing.file_hash)
            is distinct from row(p_contest_id, p_kind, trim(p_title), trim(p_body),
                                 nullif(trim(p_url), ''), nullif(trim(p_file_name), ''), nullif(p_file_hash, '')) then
        raise exception 'draft_conflict' using errcode = '22023';
    end if;
    return existing.state;
end;
$$;

create or replace function public.knowledge_publish(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
    entry public.knowledge_entries%rowtype;
begin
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

alter policy "Upload one PDF for your own draft" on storage.objects
    with check (
        bucket_id = 'contest-knowledge'
        and exists (select 1 from public.knowledge_entries k where k.author_id = (select auth.uid())
            and storage.objects.name = k.author_id::text || '/' || k.id::text || '.pdf'
            and k.file_name is not null and k.state = 'draft')
    );
drop function if exists public.knowledge_is_fudan_member();
commit;

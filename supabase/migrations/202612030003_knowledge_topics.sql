begin;

alter table public.knowledge_entries
    add column topic text check (topic in ('experience', 'story', 'other'));
update public.knowledge_entries set topic = case when kind = 'pitfall' then 'story' else 'other' end;
alter table public.knowledge_entries alter column topic set not null;
grant select (topic) on public.knowledge_entries to anon, authenticated;
create index knowledge_entries_author_feed on public.knowledge_entries (author_id, created_at desc, id desc)
    where state = 'published';

-- One optional argument keeps previously opened clients working without an ambiguous RPC overload.
drop function public.knowledge_begin(uuid,text,text,text,text,text,text,text);
create function public.knowledge_begin(
    p_id uuid, p_contest_id text, p_kind text, p_title text, p_body text,
    p_url text, p_file_name text, p_file_hash text, p_topic text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
    author uuid := auth.uid();
    entry_topic text := coalesce(p_topic, case when p_kind = 'pitfall' then 'story' else 'other' end);
    existing public.knowledge_entries%rowtype;
begin
    if author is null then
        raise exception 'author_session_required' using errcode = '42501';
    end if;
    insert into public.knowledge_entries
        (id, author_id, contest_id, kind, topic, title, body, url, file_name, file_hash)
        values (p_id, author, p_contest_id, p_kind, entry_topic, trim(p_title), trim(p_body),
            nullif(trim(p_url), ''), nullif(trim(p_file_name), ''), nullif(p_file_hash, ''))
        on conflict (id) do nothing;
    select * into existing from public.knowledge_entries where id = p_id for update;
    if existing.author_id <> author or existing.state = 'withdrawn'
        or row(existing.contest_id, existing.kind, existing.topic, existing.title, existing.body,
               existing.url, existing.file_name, existing.file_hash)
            is distinct from row(p_contest_id, p_kind, entry_topic, trim(p_title), trim(p_body),
                                 nullif(trim(p_url), ''), nullif(trim(p_file_name), ''), nullif(p_file_hash, '')) then
        raise exception 'draft_conflict' using errcode = '22023';
    end if;
    return existing.state;
end;
$$;
revoke all on function public.knowledge_begin(uuid,text,text,text,text,text,text,text,text)
    from public, anon, authenticated;
grant execute on function public.knowledge_begin(uuid,text,text,text,text,text,text,text,text)
    to authenticated;
notify pgrst, 'reload schema';
commit;

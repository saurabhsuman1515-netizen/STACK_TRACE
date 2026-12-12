create table public.shared_reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null unique references public.diagnostic_sessions(id) on delete cascade,
  token_hash text not null unique,
  report jsonb not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

alter table public.shared_reports enable row level security;

create policy shared_reports_select_own
  on public.shared_reports
  for select to authenticated
  using (owner_id = auth.uid());

revoke all on public.shared_reports from anon, authenticated;

create view public.shared_report_view as
  select token_hash, report
  from public.shared_reports
  where revoked_at is null;

revoke all on public.shared_report_view from anon, authenticated;

create or replace function public.create_shared_report(p_session uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.diagnostic_sessions;
  v_result jsonb;
  v_names jsonb;
  v_token text;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into v_session
    from public.diagnostic_sessions
    where id = p_session and user_id = auth.uid() and status = 'completed';
  if not found then raise exception 'completed report not found' using errcode = '42501'; end if;
  v_result := v_session.summary -> 'result';
  if v_result is null then raise exception 'report snapshot unavailable' using errcode = '22023'; end if;

  with referenced(id) as (
    select v_result ->> 'targetId'
    union select assessed.value ->> 'conceptId'
      from jsonb_array_elements(coalesce(v_result -> 'assessed', '[]'::jsonb)) as assessed(value)
    union select passed.value
      from jsonb_array_elements_text(coalesce(v_result -> 'passed', '[]'::jsonb)) as passed(value)
    union select weak.value
      from jsonb_array_elements_text(coalesce(v_result -> 'needsRevision', '[]'::jsonb)) as weak(value)
    union select root.value
      from jsonb_array_elements_text(coalesce(v_result -> 'rootCauses', '[]'::jsonb)) as root(value)
    union select missing.value
      from jsonb_array_elements_text(coalesce(v_result -> 'unassessable', '[]'::jsonb)) as missing(value)
    union select chain_ids.id
      from jsonb_each(coalesce(v_result -> 'chains', '{}'::jsonb)) as chain(key, value),
           jsonb_array_elements_text(chain.value) as chain_ids(id)
    union select path_ids.id
      from jsonb_array_elements_text(coalesce(v_result -> 'learningPath', '[]'::jsonb)) as path_ids(id)
  )
  select coalesce(jsonb_object_agg(c.id::text, c.name), '{}'::jsonb)
    into v_names
    from public.concepts c
    join (select distinct id from referenced where id is not null) ids on ids.id = c.id::text;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.shared_reports (owner_id, session_id, token_hash, report)
  values (auth.uid(), p_session, encode(digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
          jsonb_build_object('result', v_result, 'conceptNames', v_names))
  on conflict (session_id) do update
    set token_hash = excluded.token_hash, report = excluded.report, created_at = now(), revoked_at = null
    where public.shared_reports.owner_id = auth.uid();
  return v_token;
end;
$$;

create or replace function public.get_report_share_status(p_session uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.shared_reports
    where session_id = p_session and owner_id = auth.uid() and revoked_at is null
  );
$$;

create or replace function public.revoke_shared_report(p_session uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.shared_reports
  set revoked_at = now()
  where session_id = p_session and owner_id = auth.uid() and revoked_at is null;
$$;

create or replace function public.get_shared_report(p_token text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select report
  from public.shared_report_view
  where token_hash = encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex')
  limit 1;
$$;

revoke all on function public.create_shared_report(uuid) from public, anon, authenticated;
revoke all on function public.get_report_share_status(uuid) from public, anon, authenticated;
revoke all on function public.revoke_shared_report(uuid) from public, anon, authenticated;
revoke all on function public.get_shared_report(text) from public, anon, authenticated;
grant execute on function public.create_shared_report(uuid) to authenticated;
grant execute on function public.get_report_share_status(uuid) to authenticated;
grant execute on function public.revoke_shared_report(uuid) to authenticated;
grant execute on function public.get_shared_report(text) to anon, authenticated;

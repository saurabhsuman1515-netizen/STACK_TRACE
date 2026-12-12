-- Rate-limit newly accepted diagnostic answers. Existing answers are looked up
-- first so a safe idempotent retry never consumes the rate limit.
create table public.action_rate_limits (
  user_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action = 'submit_answer'),
  attempted_at timestamptz not null default now()
);

create index action_rate_limits_window_idx
  on public.action_rate_limits(user_id, action, attempted_at desc);

alter table public.action_rate_limits enable row level security;
revoke all on public.action_rate_limits from anon, authenticated;

create or replace function public.consume_answer_rate_limit()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_attempts integer;
begin
  if v_user_id is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text || ':submit_answer', 0));
  delete from public.action_rate_limits
    where user_id = v_user_id and action = 'submit_answer'
      and attempted_at < now() - interval '10 minutes';

  select count(*) into v_attempts
    from public.action_rate_limits
    where user_id = v_user_id and action = 'submit_answer'
      and attempted_at > now() - interval '1 minute';

  if v_attempts >= 60 then
    raise exception 'too many answers; wait before continuing' using errcode = 'P4290';
  end if;

  insert into public.action_rate_limits (user_id, action) values (v_user_id, 'submit_answer');
end;
$$;

create or replace function public.submit_answer(p_session uuid, p_question uuid, p_selected int)
returns table (is_correct boolean, correct_index int, explanation text, duplicate boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  q public.questions;
  s public.diagnostic_sessions;
  existing public.diagnostic_answers;
  v_inserted integer;
begin
  select * into s from public.diagnostic_sessions where id = p_session and user_id = auth.uid();
  if not found then raise exception 'session not found' using errcode = '42501'; end if;
  if s.status <> 'in_progress' then raise exception 'session is not active' using errcode = '22023'; end if;
  if p_selected is null or p_selected not between 0 and 3 then raise exception 'invalid option' using errcode = '22023'; end if;
  select * into q from public.questions where id = p_question and is_active;
  if not found then raise exception 'question not found' using errcode = '22023'; end if;

  select * into existing from public.diagnostic_answers where session_id = p_session and question_id = p_question;
  if found then
    return query select existing.is_correct, q.correct_index::int, q.explanation, true;
    return;
  end if;

  perform public.consume_answer_rate_limit();
  insert into public.diagnostic_answers (session_id, user_id, question_id, concept_id, selected_index, is_correct)
  values (p_session, auth.uid(), p_question, q.concept_id, p_selected, p_selected = q.correct_index)
  on conflict (session_id, question_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    select * into existing from public.diagnostic_answers where session_id = p_session and question_id = p_question;
    return query select existing.is_correct, q.correct_index::int, q.explanation, true;
    return;
  end if;

  return query select (p_selected = q.correct_index), q.correct_index::int, q.explanation, false;
end;
$$;

revoke all on function public.consume_answer_rate_limit() from public, anon, authenticated;
revoke all on function public.submit_answer(uuid, uuid, int) from public, anon;
grant execute on function public.submit_answer(uuid, uuid, int) to authenticated;

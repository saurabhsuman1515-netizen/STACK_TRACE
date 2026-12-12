create table public.review_schedule (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  concept_id uuid not null references public.concepts(id) on delete cascade,
  session_id uuid not null references public.diagnostic_sessions(id) on delete cascade,
  interval_days smallint not null check (interval_days in (3, 7, 21)),
  due_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (session_id, concept_id, interval_days)
);

create index review_schedule_due_idx
  on public.review_schedule(user_id, due_at)
  where completed_at is null;

alter table public.review_schedule enable row level security;

create policy review_schedule_select_own
  on public.review_schedule
  for select to authenticated
  using (user_id = auth.uid());

create policy review_schedule_update_own
  on public.review_schedule
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.review_schedule from anon, authenticated;
grant select on public.review_schedule to authenticated;
grant update (completed_at) on public.review_schedule to authenticated;

create or replace function public.schedule_mastery_reviews()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'mastered' then
    insert into public.review_schedule (user_id, concept_id, session_id, interval_days, due_at)
    select new.user_id, new.concept_id, new.session_id, schedule.interval_days,
      now() + make_interval(days => schedule.interval_days)
    from unnest(array[3, 7, 21]) as schedule(interval_days)
    on conflict (session_id, concept_id, interval_days) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.schedule_mastery_reviews() from public, anon, authenticated;

create trigger schedule_reviews_after_mastery
  after insert on public.mastery_history
  for each row execute function public.schedule_mastery_reviews();

create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  reported_at timestamptz not null default now(),
  unique (user_id, question_id)
);

alter table public.question_reports enable row level security;

create policy question_reports_insert_own
  on public.question_reports
  for insert to authenticated
  with check (user_id = auth.uid());

revoke all on public.question_reports from anon, authenticated;
grant insert on public.question_reports to authenticated;

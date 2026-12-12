-- StackTrace schema, RLS and server-side grading functions.
-- Run once in the Supabase SQL Editor (or `supabase db push`).
-- Design rule: the browser never writes mastery values or answer correctness.
-- Answers are graded by submit_answer(); mastery is recomputed by record_concept_mastery().

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  college text not null default '' check (char_length(college) <= 160),
  branch text not null default 'CSE' check (char_length(branch) <= 80),
  semester smallint not null default 1 check (semester between 1 and 12),
  experience text not null default 'beginner' check (experience in ('beginner', 'intermediate', 'advanced')),
  goals text not null default '' check (char_length(goals) <= 1000),
  role text not null default 'student' check (role in ('student', 'instructor', 'admin')),
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- curriculum
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  branch text not null default 'CSE',
  description text not null default '',
  created_at timestamptz not null default now()
);

create table public.concepts (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  slug text not null unique,
  name text not null,
  description text not null default '',
  semester smallint not null check (semester between 1 and 12),
  difficulty smallint not null check (difficulty between 1 and 5),
  objectives text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index concepts_subject_idx on public.concepts(subject_id);

-- Edge: prerequisite_id must be understood before concept_id.
create table public.concept_prerequisites (
  concept_id uuid not null references public.concepts(id) on delete cascade,
  prerequisite_id uuid not null references public.concepts(id) on delete cascade,
  primary key (concept_id, prerequisite_id),
  check (concept_id <> prerequisite_id)
);
create index concept_prereq_rev_idx on public.concept_prerequisites(prerequisite_id);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references public.concepts(id) on delete cascade,
  body text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  correct_index smallint not null check (correct_index between 0 and 3),
  explanation text not null,
  difficulty smallint not null default 2 check (difficulty between 1 and 5),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (concept_id, body)
);
create index questions_concept_idx on public.questions(concept_id) where is_active;

create table public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references public.concepts(id) on delete cascade,
  title text not null,
  url text not null check (url ~* '^https?://'),
  kind text not null default 'reference' check (kind in ('reference', 'video', 'practice', 'article')),
  description text not null default '',
  unique (concept_id, url)
);
create index learning_resources_concept_idx on public.learning_resources(concept_id);

-- ---------------------------------------------------------------- student data
create table public.diagnostic_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id),
  target_concept_id uuid not null references public.concepts(id),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'abandoned')),
  threshold numeric(3,2) not null default 0.70 check (threshold between 0.05 and 0.99),
  questions_per_concept smallint not null default 3 check (questions_per_concept between 1 and 5),
  root_cause_ids uuid[] not null default '{}',
  summary jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);
create index diag_sessions_user_idx on public.diagnostic_sessions(user_id, started_at desc);

create table public.diagnostic_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.diagnostic_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null references public.questions(id),
  concept_id uuid not null references public.concepts(id),
  selected_index smallint not null check (selected_index between 0 and 3),
  is_correct boolean not null,
  answered_at timestamptz not null default now(),
  unique (session_id, question_id)  -- blocks duplicate submissions
);
create index diag_answers_session_idx on public.diagnostic_answers(session_id);
create index diag_answers_user_idx on public.diagnostic_answers(user_id, answered_at desc);

create table public.mastery_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  concept_id uuid not null references public.concepts(id) on delete cascade,
  mastery numeric(4,3) not null check (mastery between 0 and 1),
  status text not null check (status in ('mastered', 'shaky', 'gap')),
  evidence_count integer not null default 0 check (evidence_count >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, concept_id)
);
create index mastery_user_idx on public.mastery_records(user_id);

-- One row per (session, concept) so progression charts have real history.
create table public.mastery_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null references public.diagnostic_sessions(id) on delete cascade,
  concept_id uuid not null references public.concepts(id) on delete cascade,
  mastery numeric(4,3) not null check (mastery between 0 and 1),
  status text not null check (status in ('mastered', 'shaky', 'gap')),
  recorded_at timestamptz not null default now(),
  unique (session_id, concept_id)
);
create index mastery_history_user_idx on public.mastery_history(user_id, recorded_at);

create table public.learning_paths (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid references public.diagnostic_sessions(id) on delete set null,
  target_concept_id uuid not null references public.concepts(id),
  created_at timestamptz not null default now()
);
create index learning_paths_user_idx on public.learning_paths(user_id, created_at desc);

create table public.learning_path_items (
  id uuid primary key default gen_random_uuid(),
  path_id uuid not null references public.learning_paths(id) on delete cascade,
  concept_id uuid not null references public.concepts(id),
  position integer not null check (position >= 0),
  completed boolean not null default false,
  completed_at timestamptz,
  unique (path_id, position),
  unique (path_id, concept_id)
);

-- ---------------------------------------------------------------- helpers
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

-- Create a profile row automatically on sign-up (onboarding fills in the rest).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.concepts enable row level security;
alter table public.concept_prerequisites enable row level security;
alter table public.questions enable row level security;
alter table public.learning_resources enable row level security;
alter table public.diagnostic_sessions enable row level security;
alter table public.diagnostic_answers enable row level security;
alter table public.mastery_records enable row level security;
alter table public.mastery_history enable row level security;
alter table public.learning_paths enable row level security;
alter table public.learning_path_items enable row level security;

-- profiles: own row only. Role can never be changed from the client (column grants below).
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_insert_own on public.profiles for insert to authenticated with check (id = auth.uid() and role = 'student');
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_read on public.profiles for select to authenticated using (public.is_admin());

-- curriculum: read for any signed-in user, write for admins only.
create policy subjects_read on public.subjects for select to authenticated using (true);
create policy subjects_admin on public.subjects for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy concepts_read on public.concepts for select to authenticated using (true);
create policy concepts_admin on public.concepts for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy prereq_read on public.concept_prerequisites for select to authenticated using (true);
create policy prereq_admin on public.concept_prerequisites for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy resources_read on public.learning_resources for select to authenticated using (true);
create policy resources_admin on public.learning_resources for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- questions: base table (with answers) is admin only. Students use the questions_public view.
create policy questions_admin on public.questions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- student data: read own rows. Writes happen through the functions below.
create policy sessions_select_own on public.diagnostic_sessions for select to authenticated using (user_id = auth.uid());
create policy answers_select_own on public.diagnostic_answers for select to authenticated using (user_id = auth.uid());
create policy mastery_select_own on public.mastery_records for select to authenticated using (user_id = auth.uid());
create policy history_select_own on public.mastery_history for select to authenticated using (user_id = auth.uid());

-- learning paths: the student owns them and can tick items off.
create policy paths_select_own on public.learning_paths for select to authenticated using (user_id = auth.uid());
create policy paths_insert_own on public.learning_paths for insert to authenticated with check (user_id = auth.uid());
create policy paths_delete_own on public.learning_paths for delete to authenticated using (user_id = auth.uid());
create policy items_select_own on public.learning_path_items for select to authenticated
  using (exists (select 1 from public.learning_paths p where p.id = path_id and p.user_id = auth.uid()));
create policy items_insert_own on public.learning_path_items for insert to authenticated
  with check (exists (select 1 from public.learning_paths p where p.id = path_id and p.user_id = auth.uid()));
create policy items_update_own on public.learning_path_items for update to authenticated
  using (exists (select 1 from public.learning_paths p where p.id = path_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.learning_paths p where p.id = path_id and p.user_id = auth.uid()));

-- Table privileges: deny by default, then grant only what the app needs.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.subjects, public.concepts, public.concept_prerequisites, public.learning_resources to authenticated;
grant select, insert on public.profiles to authenticated;
grant update (full_name, college, branch, semester, experience, goals, onboarded) on public.profiles to authenticated;
grant select on public.diagnostic_sessions, public.diagnostic_answers, public.mastery_records, public.mastery_history to authenticated;
grant select, insert, delete on public.learning_paths to authenticated;
grant select, insert on public.learning_path_items to authenticated;
grant update (completed, completed_at) on public.learning_path_items to authenticated;
-- Admin writes to curriculum go through the dashboard / service role, not the browser.

-- Safe question view: no correct_index / explanation until a question is answered.
create or replace view public.questions_public as
  select id, concept_id, body, options, difficulty
  from public.questions
  where is_active;
grant select on public.questions_public to authenticated;

-- ---------------------------------------------------------------- functions
create or replace function public.start_session(p_target uuid, p_threshold numeric default 0.70, p_qpc int default 3)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_subject uuid; v_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select subject_id into v_subject from public.concepts where id = p_target;
  if v_subject is null then raise exception 'unknown concept' using errcode = '22023'; end if;
  insert into public.diagnostic_sessions (user_id, subject_id, target_concept_id, threshold, questions_per_concept)
  values (auth.uid(), v_subject, p_target, greatest(0.05, least(0.99, p_threshold)), greatest(1, least(5, p_qpc)))
  returning id into v_id;
  return v_id;
end $$;

-- Grades one answer on the server. Re-submitting returns the stored result (idempotent).
create or replace function public.submit_answer(p_session uuid, p_question uuid, p_selected int)
returns table (is_correct boolean, correct_index int, explanation text, duplicate boolean)
language plpgsql security definer set search_path = public as $$
declare q public.questions; s public.diagnostic_sessions; existing public.diagnostic_answers;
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

  insert into public.diagnostic_answers (session_id, user_id, question_id, concept_id, selected_index, is_correct)
  values (p_session, auth.uid(), p_question, q.concept_id, p_selected, p_selected = q.correct_index);
  return query select (p_selected = q.correct_index), q.correct_index::int, q.explanation, false;
end $$;

-- Recomputes mastery for one concept from the verified answers of a session.
-- Formula matches src/lib/diagnostic/engine.ts: (sum of correct weights + 0.5) / (sum of weights + 1)
create or replace function public.record_concept_mastery(p_session uuid, p_concept uuid)
returns numeric language plpgsql security definer set search_path = public as $$
declare s public.diagnostic_sessions; v_w numeric; v_c numeric; v_n int; v_m numeric; v_status text;
begin
  select * into s from public.diagnostic_sessions where id = p_session and user_id = auth.uid();
  if not found then raise exception 'session not found' using errcode = '42501'; end if;

  select coalesce(sum(greatest(1, least(5, q.difficulty))), 0),
         coalesce(sum(case when a.is_correct then greatest(1, least(5, q.difficulty)) else 0 end), 0),
         count(*)
    into v_w, v_c, v_n
  from public.diagnostic_answers a join public.questions q on q.id = a.question_id
  where a.session_id = p_session and a.concept_id = p_concept;

  if v_n = 0 then raise exception 'no answers for this concept' using errcode = '22023'; end if;
  v_m := round((v_c + 0.5) / (v_w + 1), 3);
  v_status := case when v_m >= s.threshold then 'mastered' when v_m >= least(0.5, s.threshold) then 'shaky' else 'gap' end;

  -- evidence_count = all verified answers for this concept across sessions (idempotent on retries).
  insert into public.mastery_records (user_id, concept_id, mastery, status, evidence_count)
  values (auth.uid(), p_concept, v_m, v_status,
          (select count(*) from public.diagnostic_answers where user_id = auth.uid() and concept_id = p_concept))
  on conflict (user_id, concept_id) do update
    set mastery = excluded.mastery, status = excluded.status,
        evidence_count = excluded.evidence_count, updated_at = now();

  insert into public.mastery_history (user_id, session_id, concept_id, mastery, status)
  values (auth.uid(), p_session, p_concept, v_m, v_status)
  on conflict (session_id, concept_id) do update set mastery = excluded.mastery, status = excluded.status, recorded_at = now();

  return v_m;
end $$;

-- Marks the session complete. Root causes must be weak concepts that this session actually measured.
create or replace function public.complete_session(p_session uuid, p_root_causes uuid[], p_summary jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare s public.diagnostic_sessions; v_bad int;
begin
  select * into s from public.diagnostic_sessions where id = p_session and user_id = auth.uid();
  if not found then raise exception 'session not found' using errcode = '42501'; end if;
  if s.status <> 'in_progress' then return; end if;
  if pg_column_size(p_summary) > 65536 then raise exception 'summary too large' using errcode = '22023'; end if;

  select count(*) into v_bad from unnest(coalesce(p_root_causes, '{}')) rc
  where not exists (
    select 1 from public.mastery_history h
    where h.session_id = p_session and h.concept_id = rc and h.mastery < s.threshold
  );
  if v_bad > 0 then raise exception 'root cause not supported by session evidence' using errcode = '22023'; end if;

  update public.diagnostic_sessions
     set status = 'completed', completed_at = now(), root_cause_ids = coalesce(p_root_causes, '{}'), summary = coalesce(p_summary, '{}')
   where id = p_session;
end $$;

create or replace function public.abandon_session(p_session uuid) returns void
language sql security definer set search_path = public as $$
  update public.diagnostic_sessions set status = 'abandoned', completed_at = now()
  where id = p_session and user_id = auth.uid() and status = 'in_progress';
$$;

revoke all on function public.start_session(uuid, numeric, int), public.submit_answer(uuid, uuid, int),
  public.record_concept_mastery(uuid, uuid), public.complete_session(uuid, uuid[], jsonb),
  public.abandon_session(uuid) from public, anon;
grant execute on function public.start_session(uuid, numeric, int), public.submit_answer(uuid, uuid, int),
  public.record_concept_mastery(uuid, uuid), public.complete_session(uuid, uuid[], jsonb),
  public.abandon_session(uuid) to authenticated;

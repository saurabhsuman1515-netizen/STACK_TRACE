-- Manual RLS/grading checks. Run against a scratch database (NOT production):
-- needs two rows in auth.users (see header of rls_setup note in README) and the migration + seed applied.
-- Verified locally on Postgres 16 with a stub auth schema; expected results are in the \echo labels.
\set ON_ERROR_STOP off
insert into auth.users values
  ('aaaaaaaa-0000-0000-0000-000000000001', '{"full_name":"Asha"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '{"full_name":"Bala"}'),
  ('cccccccc-0000-0000-0000-000000000003', '{"full_name":"Instructor C"}'),
  ('dddddddd-0000-0000-0000-000000000004', '{"full_name":"Admin D"}');
update public.profiles set role = 'instructor' where id = 'cccccccc-0000-0000-0000-000000000003';
update public.profiles set role = 'admin' where id = 'dddddddd-0000-0000-0000-000000000004';
\echo '--- profiles auto-created:'
select count(*) from public.profiles;

set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false);

\echo '--- A: sees only own profile (expect 1):'
select count(*) from public.profiles;
\echo '--- A: cannot read answer key from questions (expect permission denied):'
select correct_index from public.questions limit 1;
\echo '--- A: questions_public works and has no answer column:'
select count(*), bool_and(options is not null) from public.questions_public;
\echo '--- A: cannot promote self to admin (expect permission denied):'
update public.profiles set role = 'admin' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
\echo '--- A: cannot write mastery directly (expect permission denied):'
insert into public.mastery_records (user_id, concept_id, mastery, status) select 'aaaaaaaa-0000-0000-0000-000000000001', id, 1, 'mastered' from public.concepts limit 1;
\echo '--- A: cannot edit curriculum (expect permission denied):'
update public.concepts set name = 'hacked';
\echo '--- A: can report a question they saw (expect 1 inserted row):'
insert into public.question_reports (user_id, question_id)
select auth.uid(), id from public.questions limit 1;
\echo '--- A: cannot read question reports (expect permission denied):'
select count(*) from public.question_reports;

\echo '--- A: start session on AVL Trees'

\set ON_ERROR_STOP off
delete from public.diagnostic_sessions;
delete from public.mastery_records;
select id as cid from public.concepts where slug='avl-trees' \gset
select id as pid from public.concepts where slug='pointers' \gset
select id as qid, correct_index as ci from public.questions where concept_id=:'cid' order by difficulty limit 1 \gset
select difficulty as qd from public.questions where id=:'qid' \gset
\echo '--- first AVL question difficulty:' :qd

set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false) \gset
select public.start_session(:'cid') as sid \gset
\echo '--- correct answer:'
select is_correct, duplicate from public.submit_answer(:'sid', :'qid', :ci);
\echo '--- duplicate with a different option (expect duplicate=t, still is_correct=t):'
select is_correct, duplicate from public.submit_answer(:'sid', :'qid', 0);
select count(*) as answers_stored from public.diagnostic_answers;
\echo '--- invalid option index (expect error):'
select * from public.submit_answer(:'sid', :'qid', 7);
\echo '--- mastery for one correct answer at that difficulty:'
select public.record_concept_mastery(:'sid', :'cid');
select mastery, status from public.mastery_records;
\echo '--- mastered concepts schedule three private reviews (expect 3 when mastered):'
select count(*) from public.review_schedule where user_id = auth.uid() and concept_id = :'cid';
\echo '--- students cannot insert review schedules directly (expect permission denied):'
insert into public.review_schedule (user_id, concept_id, session_id, interval_days, due_at)
values (auth.uid(), :'cid', :'sid', 3, now() + interval '3 days');
\echo '--- root cause supported by evidence? pointers not measured -> expect error:'
select public.complete_session(:'sid', array[:'pid'::uuid]);
select public.complete_session(:'sid', '{}', jsonb_build_object('result', jsonb_build_object(
  'targetId', :'cid', 'assessed', '[]'::jsonb, 'passed', '[]'::jsonb,
  'needsRevision', '[]'::jsonb, 'unassessable', '[]'::jsonb,
  'rootCauses', '[]'::jsonb, 'learningPath', '[]'::jsonb, 'chains', '{}'::jsonb,
  'targetPassed', true
)));
\echo '--- A: opt-in report link returns only its report snapshot:'
select public.create_shared_report(:'sid') as share_token \gset
select public.get_shared_report(:'share_token') -> 'result' ->> 'targetId';
\echo '--- A: revocation makes the public token unusable (expect true):'
select public.revoke_shared_report(:'sid');
select public.get_shared_report(:'share_token') is null;
\echo '--- answer after completion (expect error):'
select * from public.submit_answer(:'sid', :'qid', :ci);

select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false) \gset
\echo '--- B submitting to As session (expect session not found):'
select * from public.submit_answer(:'sid', :'qid', 0);
\echo '--- B start_session on unknown concept (expect error):'
select public.start_session('00000000-0000-0000-0000-000000000000');
\echo '--- B cannot see A share status (expect false):'
select public.get_report_share_status(:'sid');

\echo '--- C: creates an instructor class; B joins using its code'
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000003',false) \gset
select class_id as class_id, class_code as class_code
  from public.create_instructor_class('RLS test class') \gset
select set_config('request.jwt.claim.sub','bbbbbbbb-0000-0000-0000-000000000002',false) \gset
select public.join_class_with_code(:'class_code');
\echo '--- B: cannot read the instructor-only aggregate (expect error):'
select * from public.get_instructor_class_progress(:'class_id');
select set_config('request.jwt.claim.sub','cccccccc-0000-0000-0000-000000000003',false) \gset
\echo '--- C: sees only the student who joined the owned class (expect Bala):'
select student_name, assessed_concepts from public.get_instructor_class_progress(:'class_id');
select set_config('request.jwt.claim.sub','aaaaaaaa-0000-0000-0000-000000000001',false) \gset
\echo '--- A: cannot see another instructor class (expect error):'
select * from public.get_instructor_class_progress(:'class_id');
\echo '--- D: admin edits a concept; a cyclic prerequisite update is rejected:'
select set_config('request.jwt.claim.sub','dddddddd-0000-0000-0000-000000000004',false) \gset
select id as basics_id from public.concepts where slug = 'c-basics' \gset
select id as avl_id from public.concepts where slug = 'avl-trees' \gset
select public.admin_update_concept(:'basics_id', 'C Basics', 'Validated test edit', 1, 1, '{}', '{}');
select public.admin_update_concept(:'basics_id', 'C Basics', 'This cyclic update must fail', 1, 1, '{}', array[:'avl_id'::uuid]);

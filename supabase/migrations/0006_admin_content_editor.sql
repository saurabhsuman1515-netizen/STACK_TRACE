create or replace function public.admin_update_concept(
  p_concept_id uuid,
  p_name text,
  p_description text,
  p_semester smallint,
  p_difficulty smallint,
  p_objectives text[],
  p_prerequisite_ids uuid[]
)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prerequisites uuid[] := (
    select coalesce(array_agg(distinct prerequisite_id), '{}'::uuid[])
    from unnest(coalesce(p_prerequisite_ids, '{}'::uuid[])) as p(prerequisite_id)
  );
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 2 and 120 then
    raise exception 'Concept name must be between 2 and 120 characters';
  end if;
  if p_semester is null or p_semester not between 1 and 12
     or p_difficulty is null or p_difficulty not between 1 and 5 then
    raise exception 'Semester or difficulty is outside the supported range';
  end if;
  if not exists (select 1 from public.concepts where id = p_concept_id) then
    raise exception 'Concept not found';
  end if;
  if cardinality(v_prerequisites) > 0 and exists (
    select 1 from unnest(v_prerequisites) as p(prerequisite_id)
    where not exists (select 1 from public.concepts c where c.id = p.prerequisite_id)
  ) then
    raise exception 'A prerequisite concept was not found';
  end if;
  if p_concept_id = any(v_prerequisites) then
    raise exception 'A concept cannot depend on itself';
  end if;
  if exists (
    with recursive dependency(concept_id, path) as (
      select p.prerequisite_id, array[p.prerequisite_id]
      from unnest(v_prerequisites) as p(prerequisite_id)
      union all
      select edge.prerequisite_id, dependency.path || edge.prerequisite_id
      from dependency
      join public.concept_prerequisites edge on edge.concept_id = dependency.concept_id
      where not edge.prerequisite_id = any(dependency.path)
    )
    select 1 from dependency where concept_id = p_concept_id
  ) then
    raise exception 'Prerequisite links would create a cycle';
  end if;

  update public.concepts
    set name = trim(p_name),
        description = coalesce(p_description, ''),
        semester = p_semester,
        difficulty = p_difficulty,
        objectives = coalesce(p_objectives, '{}')
    where id = p_concept_id;
  delete from public.concept_prerequisites where concept_id = p_concept_id;
  insert into public.concept_prerequisites (concept_id, prerequisite_id)
    select p_concept_id, p.prerequisite_id from unnest(v_prerequisites) as p(prerequisite_id);
end;
$$;

revoke all on function public.admin_update_concept(uuid, text, text, smallint, smallint, text[], uuid[]) from public, anon;
grant execute on function public.admin_update_concept(uuid, text, text, smallint, smallint, text[], uuid[]) to authenticated;

-- RLS already limits direct question-row access to administrators.
grant select, insert, update, delete on public.questions to authenticated;

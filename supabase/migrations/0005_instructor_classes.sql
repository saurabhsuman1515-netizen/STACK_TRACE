-- Instructor-owned classes with code-based enrollment and isolated progress reporting.
create table public.instructor_classes (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  class_code text not null unique check (class_code ~ '^[A-F0-9]{10}$'),
  created_at timestamptz not null default now()
);

create table public.class_memberships (
  class_id uuid not null references public.instructor_classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index class_memberships_student_idx on public.class_memberships(student_id);

alter table public.instructor_classes enable row level security;
alter table public.class_memberships enable row level security;

create policy instructor_classes_select_own on public.instructor_classes
  for select to authenticated using (instructor_id = auth.uid());
create policy class_memberships_select_own_or_instructor on public.class_memberships
  for select to authenticated using (
    student_id = auth.uid()
    or exists (
      select 1 from public.instructor_classes c
      where c.id = class_id and c.instructor_id = auth.uid()
    )
  );

revoke all on public.instructor_classes, public.class_memberships from anon, authenticated;
grant select on public.instructor_classes, public.class_memberships to authenticated;

create or replace function public.create_instructor_class(p_name text)
returns table(class_id uuid, class_name text, class_code text, created_at timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_code text;
  v_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'instructor'
  ) then
    raise exception 'Instructor access required';
  end if;
  if p_name is null or char_length(trim(p_name)) not between 2 and 80 then
    raise exception 'Class name must be between 2 and 80 characters';
  end if;
  loop
    v_code := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10));
    exit when not exists (select 1 from public.instructor_classes where instructor_classes.class_code = v_code);
  end loop;
  insert into public.instructor_classes (instructor_id, name, class_code)
    values (auth.uid(), trim(p_name), v_code)
    returning id into v_id;
  return query select c.id, c.name, c.class_code, c.created_at
    from public.instructor_classes c where c.id = v_id;
end;
$$;

create or replace function public.join_class_with_code(p_code text)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_class_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'student'
  ) then
    raise exception 'Student access required';
  end if;
  select id into v_class_id from public.instructor_classes
    where class_code = upper(trim(p_code));
  if v_class_id is null then raise exception 'Class code not found'; end if;
  insert into public.class_memberships (class_id, student_id)
    values (v_class_id, auth.uid()) on conflict (class_id, student_id) do nothing;
end;
$$;

create or replace function public.get_instructor_class_progress(p_class_id uuid)
returns table(
  student_id uuid,
  student_name text,
  assessed_concepts bigint,
  average_mastery numeric,
  weak_concepts jsonb
)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p
    join public.instructor_classes c on c.instructor_id = p.id
    where p.id = auth.uid() and p.role = 'instructor' and c.id = p_class_id
  ) then
    raise exception 'Instructor access to this class required';
  end if;
  return query
    select p.id,
      coalesce(nullif(p.full_name, ''), 'Student'),
      count(m.concept_id),
      coalesce(avg(m.mastery), 0)::numeric,
      coalesce(
        jsonb_agg(jsonb_build_object(
          'conceptId', m.concept_id,
          'conceptName', c.name,
          'mastery', m.mastery,
          'status', m.status
        ) order by m.mastery asc) filter (where m.status in ('gap', 'shaky')),
        '[]'::jsonb
      )
    from public.class_memberships cm
    join public.profiles p on p.id = cm.student_id
    left join public.mastery_records m on m.user_id = p.id
    left join public.concepts c on c.id = m.concept_id
    where cm.class_id = p_class_id
    group by p.id, p.full_name
    order by p.full_name;
end;
$$;

revoke all on function public.create_instructor_class(text) from public, anon;
revoke all on function public.join_class_with_code(text) from public, anon;
revoke all on function public.get_instructor_class_progress(uuid) from public, anon;
grant execute on function public.create_instructor_class(text) to authenticated;
grant execute on function public.join_class_with_code(text) to authenticated;
grant execute on function public.get_instructor_class_progress(uuid) to authenticated;

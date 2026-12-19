create or replace function public.save_sport_program(
  p_program_id uuid,
  p_name text,
  p_description text,
  p_exercises jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_program_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication is required to save a sport program.';
  end if;

  if p_name is null or length(btrim(p_name)) = 0 then
    raise exception 'A program name is required.';
  end if;

  if jsonb_typeof(p_exercises) is distinct from 'array' then
    raise exception 'Program exercises must be a JSON array.';
  end if;

  if p_program_id is null then
    insert into public.sport_programs (user_id, name, description)
    values (v_user_id, btrim(p_name), nullif(btrim(p_description), ''))
    returning id into v_program_id;
  else
    update public.sport_programs
    set name = btrim(p_name),
        description = nullif(btrim(p_description), '')
    where id = p_program_id and user_id = v_user_id
    returning id into v_program_id;

    if v_program_id is null then
      raise exception 'The program does not exist or is not owned by the current user.';
    end if;
  end if;

  delete from public.sport_program_exercises
  where user_id = v_user_id and program_id = v_program_id;

  insert into public.sport_program_exercises (
    user_id,
    program_id,
    exercise_id,
    position,
    target_sets,
    target_reps,
    target_weight_kg,
    target_duration_seconds,
    rest_seconds,
    notes
  )
  select
    v_user_id,
    v_program_id,
    (exercise.value ->> 'exerciseId')::uuid,
    (exercise.ordinality - 1)::integer,
    nullif(exercise.value ->> 'targetSets', '')::integer,
    nullif(exercise.value ->> 'targetReps', '')::integer,
    nullif(exercise.value ->> 'targetWeightKg', '')::numeric,
    nullif(exercise.value ->> 'targetDurationSeconds', '')::integer,
    nullif(exercise.value ->> 'restSeconds', '')::integer,
    nullif(btrim(exercise.value ->> 'notes'), '')
  from jsonb_array_elements(p_exercises) with ordinality as exercise(value, ordinality);

  return v_program_id;
end;
$$;

revoke all on function public.save_sport_program(uuid, text, text, jsonb) from public, anon;
grant execute on function public.save_sport_program(uuid, text, text, jsonb) to authenticated;

create or replace function public.get_sport_previous_performance(
  p_exercise_ids uuid[],
  p_before_date date default current_date
)
returns table (
  exercise_id uuid,
  session_date date,
  set_type text,
  weight_kg numeric,
  repetitions integer,
  duration_seconds integer,
  distance_meters numeric,
  assistance_kg numeric,
  rir smallint,
  rpe numeric,
  notes text
)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with latest_sessions as (
    select distinct on (exercise.exercise_id)
      exercise.exercise_id,
      session.id as session_id,
      session.session_date
    from public.sport_sessions as session
    join public.sport_session_exercises as exercise
      on exercise.user_id = session.user_id
      and exercise.session_id = session.id
    where session.user_id = auth.uid()
      and session.status = 'completed'
      and session.session_date <= p_before_date
      and exercise.exercise_id = any (p_exercise_ids)
    order by exercise.exercise_id, session.session_date desc, session.updated_at desc
  )
  select
    latest.exercise_id,
    latest.session_date,
    workout_set.set_type,
    workout_set.weight_kg,
    workout_set.repetitions,
    workout_set.duration_seconds,
    workout_set.distance_meters,
    workout_set.assistance_kg,
    workout_set.rir,
    workout_set.rpe,
    workout_set.notes
  from latest_sessions as latest
  join public.sport_session_exercises as exercise
    on exercise.user_id = auth.uid()
    and exercise.session_id = latest.session_id
    and exercise.exercise_id = latest.exercise_id
  join public.sport_session_sets as workout_set
    on workout_set.user_id = exercise.user_id
    and workout_set.session_exercise_id = exercise.id
  where workout_set.is_completed
    and workout_set.set_type = 'work'
  order by latest.exercise_id, workout_set.set_number;
$$;

create or replace function public.save_sport_session(
  p_session_id uuid,
  p_session jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_saved_id uuid;
  v_exercise jsonb;
  v_set jsonb;
  v_exercise_id uuid;
  v_position integer := 0;
  v_set_number integer;
begin
  if v_user_id is null then
    raise exception 'Authentication is required to save a sport session.';
  end if;

  if jsonb_typeof(p_session) is distinct from 'object'
    or jsonb_typeof(p_session -> 'exercises') is distinct from 'array'
  then
    raise exception 'A valid session payload with an exercises array is required.';
  end if;

  if p_session ->> 'user_id' is distinct from v_user_id::text then
    raise exception 'The session user does not match the authenticated user.';
  end if;

  insert into public.sport_sessions (
    id,
    user_id,
    program_id,
    program_name_snapshot,
    activity_type,
    status,
    session_date,
    started_at,
    ended_at,
    duration_seconds,
    distance_meters,
    elevation_gain_meters,
    steps_count,
    difficulty,
    average_heart_rate_bpm,
    feeling,
    fatigue_level,
    notes
  )
  values (
    p_session_id,
    v_user_id,
    nullif(p_session ->> 'program_id', '')::uuid,
    nullif(p_session ->> 'program_name_snapshot', ''),
    p_session ->> 'activity_type',
    p_session ->> 'status',
    coalesce(nullif(p_session ->> 'session_date', '')::date, current_date),
    nullif(p_session ->> 'started_at', '')::timestamptz,
    nullif(p_session ->> 'ended_at', '')::timestamptz,
    nullif(p_session ->> 'duration_seconds', '')::integer,
    nullif(p_session ->> 'distance_meters', '')::numeric,
    nullif(p_session ->> 'elevation_gain_meters', '')::numeric,
    nullif(p_session ->> 'steps_count', '')::integer,
    nullif(p_session ->> 'difficulty', '')::smallint,
    nullif(p_session ->> 'average_heart_rate_bpm', '')::smallint,
    nullif(p_session ->> 'feeling', ''),
    nullif(p_session ->> 'fatigue_level', '')::smallint,
    nullif(p_session ->> 'notes', '')
  )
  on conflict (id) do update
  set program_id = excluded.program_id,
      program_name_snapshot = excluded.program_name_snapshot,
      activity_type = excluded.activity_type,
      status = excluded.status,
      session_date = excluded.session_date,
      started_at = excluded.started_at,
      ended_at = excluded.ended_at,
      duration_seconds = excluded.duration_seconds,
      distance_meters = excluded.distance_meters,
      elevation_gain_meters = excluded.elevation_gain_meters,
      steps_count = excluded.steps_count,
      difficulty = excluded.difficulty,
      average_heart_rate_bpm = excluded.average_heart_rate_bpm,
      feeling = excluded.feeling,
      fatigue_level = excluded.fatigue_level,
      notes = excluded.notes
  where public.sport_sessions.user_id = v_user_id
  returning id into v_saved_id;

  if v_saved_id is null then
    raise exception 'The session does not exist or is not owned by the current user.';
  end if;

  delete from public.sport_session_exercises
  where user_id = v_user_id and session_id = p_session_id;

  for v_exercise in
    select value from jsonb_array_elements(p_session -> 'exercises')
  loop
    v_exercise_id := (v_exercise ->> 'id')::uuid;

    insert into public.sport_session_exercises (
      id,
      user_id,
      session_id,
      exercise_id,
      exercise_name_snapshot,
      measurement_type_snapshot,
      position,
      notes,
      discomfort_notes
    )
    values (
      v_exercise_id,
      v_user_id,
      p_session_id,
      nullif(v_exercise ->> 'exercise_id', '')::uuid,
      v_exercise ->> 'exercise_name_snapshot',
      v_exercise ->> 'measurement_type_snapshot',
      v_position,
      nullif(v_exercise ->> 'notes', ''),
      nullif(v_exercise ->> 'discomfort_notes', '')
    );

    v_set_number := 0;
    for v_set in
      select value from jsonb_array_elements(coalesce(v_exercise -> 'sets', '[]'::jsonb))
    loop
      v_set_number := v_set_number + 1;
      insert into public.sport_session_sets (
        id,
        user_id,
        session_exercise_id,
        set_number,
        set_type,
        weight_kg,
        repetitions,
        duration_seconds,
        distance_meters,
        assistance_kg,
        rir,
        rpe,
        is_completed,
        notes
      )
      values (
        (v_set ->> 'id')::uuid,
        v_user_id,
        v_exercise_id,
        v_set_number,
        coalesce(nullif(v_set ->> 'set_type', ''), 'work'),
        nullif(v_set ->> 'weight_kg', '')::numeric,
        nullif(v_set ->> 'repetitions', '')::integer,
        nullif(v_set ->> 'duration_seconds', '')::integer,
        nullif(v_set ->> 'distance_meters', '')::numeric,
        nullif(v_set ->> 'assistance_kg', '')::numeric,
        nullif(v_set ->> 'rir', '')::smallint,
        nullif(v_set ->> 'rpe', '')::numeric,
        coalesce((v_set ->> 'is_completed')::boolean, false),
        nullif(v_set ->> 'notes', '')
      );
    end loop;

    v_position := v_position + 1;
  end loop;

  return v_saved_id;
end;
$$;

revoke all on function public.get_sport_previous_performance(uuid[], date) from public, anon;
revoke all on function public.save_sport_session(uuid, jsonb) from public, anon;
grant execute on function public.get_sport_previous_performance(uuid[], date) to authenticated;
grant execute on function public.save_sport_session(uuid, jsonb) to authenticated;

begin;

select plan(26);

insert into auth.users (id, email)
values
  ('00000000-0000-4000-8000-000000000001', 'sport-owner-one@example.test'),
  ('00000000-0000-4000-8000-000000000002', 'sport-owner-two@example.test');

insert into public.sport_exercises (id, user_id, name)
values
  (
    '00000000-0000-4000-8000-000000000011',
    '00000000-0000-4000-8000-000000000001',
    'Owner one exercise'
  ),
  (
    '00000000-0000-4000-8000-000000000012',
    '00000000-0000-4000-8000-000000000002',
    'Owner two exercise'
  ),
  (
    '00000000-0000-4000-8000-000000000013',
    '00000000-0000-4000-8000-000000000001',
    'Owner one second exercise'
  );

insert into public.sport_programs (id, user_id, name)
values
  (
    '00000000-0000-4000-8000-000000000021',
    '00000000-0000-4000-8000-000000000001',
    'Owner one program'
  ),
  (
    '00000000-0000-4000-8000-000000000022',
    '00000000-0000-4000-8000-000000000002',
    'Owner two program'
  );

insert into public.sport_sessions (id, user_id, program_id, activity_type, status)
values
  (
    '00000000-0000-4000-8000-000000000031',
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000021',
    'strength',
    'completed'
  ),
  (
    '00000000-0000-4000-8000-000000000032',
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000022',
    'strength',
    'completed'
  );

set local role authenticated;

select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000001',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}',
  true
);

select is(
  (select count(*)::integer from public.sport_programs),
  1,
  'first user can only read their own program'
);
select is(
  (select count(*)::integer from public.sport_sessions),
  1,
  'first user can only read their own session'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.save_sport_program(uuid, text, text, jsonb)',
    'execute'
  ),
  'anonymous users cannot execute the program save function'
);
select ok(
  not has_function_privilege(
    'anon',
    'public.save_sport_session(uuid, jsonb)',
    'execute'
  )
  and not has_function_privilege(
    'anon',
    'public.get_sport_previous_performance(uuid[], date)',
    'execute'
  ),
  'anonymous users cannot execute session functions'
);
select is(
  public.save_sport_session(
    '00000000-0000-4000-8000-000000000033',
    '{
      "user_id":"00000000-0000-4000-8000-000000000001",
      "program_id":null,
      "program_name_snapshot":null,
      "activity_type":"strength",
      "status":"in_progress",
      "session_date":"2026-12-08",
      "started_at":"2026-12-08T12:00:00Z",
      "ended_at":null,
      "exercises":[{
        "id":"00000000-0000-4000-8000-000000000041",
        "exercise_id":"00000000-0000-4000-8000-000000000011",
        "exercise_name_snapshot":"Owner one exercise",
        "measurement_type_snapshot":"weight_reps",
        "position":0,
        "sets":[
          {
            "id":"00000000-0000-4000-8000-000000000051",
            "set_number":1,
            "set_type":"work",
            "weight_kg":20,
            "repetitions":10,
            "is_completed":true
          },
          {
            "id":"00000000-0000-4000-8000-000000000052",
            "set_number":2,
            "set_type":"work",
            "weight_kg":25,
            "repetitions":8,
            "is_completed":false
          }
        ]
      }]
    }'::jsonb
  ),
  '00000000-0000-4000-8000-000000000033'::uuid,
  'session save returns the stable client id'
);
select is(
  (select count(*)::integer
   from public.sport_session_sets
   where session_exercise_id = '00000000-0000-4000-8000-000000000041'),
  2,
  'session save persists its individual sets'
);
select is(
  (select count(*)::integer
   from public.sport_session_sets
   where session_exercise_id = '00000000-0000-4000-8000-000000000041'
     and is_completed),
  1,
  'only explicitly completed sets are stored as completed'
);
select is(
  public.save_sport_session(
    '00000000-0000-4000-8000-000000000033',
    '{
      "user_id":"00000000-0000-4000-8000-000000000001",
      "program_id":null,
      "program_name_snapshot":null,
      "activity_type":"strength",
      "status":"in_progress",
      "session_date":"2026-12-08",
      "started_at":"2026-12-08T12:00:00Z",
      "ended_at":null,
      "exercises":[{
        "id":"00000000-0000-4000-8000-000000000041",
        "exercise_id":"00000000-0000-4000-8000-000000000011",
        "exercise_name_snapshot":"Owner one exercise",
        "measurement_type_snapshot":"weight_reps",
        "position":0,
        "sets":[
          {
            "id":"00000000-0000-4000-8000-000000000051",
            "set_number":1,
            "set_type":"work",
            "weight_kg":20,
            "repetitions":10,
            "is_completed":true
          },
          {
            "id":"00000000-0000-4000-8000-000000000052",
            "set_number":2,
            "set_type":"work",
            "weight_kg":25,
            "repetitions":8,
            "is_completed":false
          }
        ]
      }]
    }'::jsonb
  ),
  '00000000-0000-4000-8000-000000000033'::uuid,
  'repeated synchronization keeps the same session id'
);
select is(
  (select count(*)::integer
   from public.sport_session_sets
   where session_exercise_id = '00000000-0000-4000-8000-000000000041'),
  2,
  'repeated synchronization does not duplicate sets'
);
select is(
  public.save_sport_session(
    '00000000-0000-4000-8000-000000000033',
    '{
      "user_id":"00000000-0000-4000-8000-000000000001",
      "program_id":null,
      "program_name_snapshot":null,
      "activity_type":"strength",
      "status":"completed",
      "session_date":"2026-12-08",
      "started_at":"2026-12-08T12:00:00Z",
      "ended_at":"2026-12-08T13:00:00Z",
      "duration_seconds":3600,
      "exercises":[{
        "id":"00000000-0000-4000-8000-000000000041",
        "exercise_id":"00000000-0000-4000-8000-000000000011",
        "exercise_name_snapshot":"Owner one exercise",
        "measurement_type_snapshot":"weight_reps",
        "position":0,
        "sets":[
          {
            "id":"00000000-0000-4000-8000-000000000051",
            "set_number":1,
            "set_type":"work",
            "weight_kg":20,
            "repetitions":10,
            "is_completed":true
          },
          {
            "id":"00000000-0000-4000-8000-000000000052",
            "set_number":2,
            "set_type":"warmup",
            "weight_kg":25,
            "repetitions":8,
            "is_completed":true
          }
        ]
      }]
    }'::jsonb
  ),
  '00000000-0000-4000-8000-000000000033'::uuid,
  'session can be finalized without replacing its identity'
);
select is(
  (select count(*)::integer
   from public.get_sport_previous_performance(
     array['00000000-0000-4000-8000-000000000011']::uuid[],
     current_date
   )),
  1,
  'previous performance only returns completed work sets'
);
select throws_ok(
  $$
    select public.save_sport_session(
      '00000000-0000-4000-8000-000000000033',
      '{
        "user_id":"00000000-0000-4000-8000-000000000001",
        "activity_type":"strength",
        "status":"in_progress",
        "exercises":[{
          "id":"not-a-uuid",
          "exercise_name_snapshot":"invalid",
          "measurement_type_snapshot":"weight_reps",
          "position":0,
          "sets":[]
        }]
      }'::jsonb
    )
  $$,
  '22P02',
  'invalid nested session data is rejected'
);
select is(
  (select status from public.sport_sessions
   where id = '00000000-0000-4000-8000-000000000033'),
  'completed',
  'failed session synchronization rolls back header changes'
);
select is(
  (select count(*)::integer
   from public.sport_session_sets
   where session_exercise_id = '00000000-0000-4000-8000-000000000041'),
  2,
  'failed session synchronization preserves its existing sets'
);
select throws_ok(
  $$
    select public.save_sport_session(
      '00000000-0000-4000-8000-000000000032',
      '{
        "user_id":"00000000-0000-4000-8000-000000000001",
        "activity_type":"strength",
        "status":"in_progress",
        "exercises":[]
      }'::jsonb
    )
  $$,
  'P0001',
  'a user cannot update another user’s session through the save function'
);
select is(
  public.save_sport_program(
    '00000000-0000-4000-8000-000000000021',
    'Updated program',
    'Program description',
    '[
      {
        "exerciseId":"00000000-0000-4000-8000-000000000013",
        "targetSets":2,
        "targetReps":8
      },
      {
        "exerciseId":"00000000-0000-4000-8000-000000000011",
        "targetSets":3,
        "targetReps":10,
        "targetWeightKg":25,
        "restSeconds":90
      }
    ]'::jsonb
  ),
  '00000000-0000-4000-8000-000000000021'::uuid,
  'program save returns its id'
);
select is(
  (select count(*)::integer
   from public.sport_program_exercises
   where program_id = '00000000-0000-4000-8000-000000000021'),
  2,
  'program save persists all configured exercises'
);
select is(
  (select array_agg(exercise_id)::text
   from (
     select exercise_id
     from public.sport_program_exercises
     where program_id = '00000000-0000-4000-8000-000000000021'
     order by position
   ) ordered_exercises),
  '{00000000-0000-4000-8000-000000000013,00000000-0000-4000-8000-000000000011}',
  'program save preserves exercise order'
);
select throws_ok(
  $$
    select public.save_sport_program(
      '00000000-0000-4000-8000-000000000021',
      'Should roll back',
      null,
      '[{"exerciseId":"not-a-uuid"}]'::jsonb
    )
  $$,
  '22P02',
  'invalid exercise input is rejected'
);
select is(
  (select name from public.sport_programs
   where id = '00000000-0000-4000-8000-000000000021'),
  'Updated program',
  'failed program save rolls back the parent update'
);
select is(
  (select count(*)::integer
   from public.sport_program_exercises
   where program_id = '00000000-0000-4000-8000-000000000021'),
  2,
  'failed program save preserves the existing exercise list'
);
select throws_ok(
  $$
    select public.save_sport_program(
      '00000000-0000-4000-8000-000000000022',
      'Not this user’s program',
      null,
      '[]'::jsonb
    )
  $$,
  'P0001',
  'a user cannot update another user’s program through the save function'
);

select throws_ok(
  $$
    insert into public.sport_programs (user_id, name)
    values ('00000000-0000-4000-8000-000000000002', 'Cross-account insert')
  $$,
  '42501',
  'authenticated user cannot create a program for another user'
);

select throws_ok(
  $$
    insert into public.sport_program_exercises (user_id, program_id, exercise_id, position)
    values (
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000022',
      '00000000-0000-4000-8000-000000000011',
      0
    )
  $$,
  '23503',
  'a program exercise cannot reference another user’s program'
);

select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000002',
  true
);
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}',
  true
);

select is(
  (select count(*)::integer from public.sport_programs),
  1,
  'second user can only read their own program'
);
select is(
  (select count(*)::integer from public.sport_sessions),
  1,
  'second user can only read their own session'
);

reset role;
select * from finish();
rollback;

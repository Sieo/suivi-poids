create table public.sport_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  template_key text,
  name text not null check (length(btrim(name)) > 0),
  description text,
  primary_muscle_group text not null default 'other'
    check (primary_muscle_group in (
      'chest', 'back', 'shoulders', 'biceps', 'triceps', 'abs', 'quadriceps',
      'hamstrings', 'glutes', 'adductors', 'abductors', 'calves', 'forearms',
      'full_body', 'other'
    )),
  secondary_muscle_groups text[] not null default '{}'
    check (secondary_muscle_groups <@ array[
      'chest', 'back', 'shoulders', 'biceps', 'triceps', 'abs', 'quadriceps',
      'hamstrings', 'glutes', 'adductors', 'abductors', 'calves', 'forearms',
      'full_body', 'other'
    ]::text[]),
  equipment_type text not null default 'other'
    check (equipment_type in (
      'machine', 'dumbbells', 'barbell', 'cable', 'bodyweight', 'band',
      'kettlebell', 'other'
    )),
  measurement_type text not null default 'weight_reps'
    check (measurement_type in (
      'weight_reps', 'bodyweight_reps', 'duration', 'distance_duration',
      'assistance_reps', 'other'
    )),
  image_url text,
  notes text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

create unique index sport_exercises_active_name_idx
  on public.sport_exercises (user_id, lower(name))
  where not is_archived;
create unique index sport_exercises_template_key_idx
  on public.sport_exercises (user_id, template_key)
  where template_key is not null;
create index sport_exercises_user_archived_idx
  on public.sport_exercises (user_id, is_archived);

create table public.sport_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  description text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);

create unique index sport_programs_active_name_idx
  on public.sport_programs (user_id, lower(name))
  where not is_archived;
create index sport_programs_user_archived_idx
  on public.sport_programs (user_id, is_archived);

create table public.sport_program_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid not null,
  exercise_id uuid not null,
  position integer not null check (position >= 0),
  target_sets integer check (target_sets is null or target_sets > 0),
  target_reps integer check (target_reps is null or target_reps > 0),
  target_weight_kg numeric(8, 3) check (target_weight_kg is null or target_weight_kg >= 0),
  target_duration_seconds integer
    check (target_duration_seconds is null or target_duration_seconds >= 0),
  rest_seconds integer check (rest_seconds is null or rest_seconds >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, program_id, position),
  foreign key (user_id, program_id)
    references public.sport_programs (user_id, id) on delete cascade,
  foreign key (user_id, exercise_id)
    references public.sport_exercises (user_id, id)
    on delete no action deferrable initially deferred
);

create table public.sport_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid,
  program_name_snapshot text,
  activity_type text not null
    check (activity_type in (
      'strength', 'walking', 'hiking', 'cycling', 'running',
      'yoga', 'climbing', 'swimming', 'other'
    )),
  status text not null default 'draft'
    check (status in ('draft', 'in_progress', 'completed', 'cancelled')),
  session_date date not null default current_date,
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  distance_meters numeric(10, 2) check (distance_meters is null or distance_meters >= 0),
  elevation_gain_meters numeric(10, 2)
    check (elevation_gain_meters is null or elevation_gain_meters >= 0),
  steps_count integer check (steps_count is null or steps_count >= 0),
  difficulty smallint check (difficulty is null or difficulty between 1 and 10),
  average_heart_rate_bpm smallint
    check (average_heart_rate_bpm is null or average_heart_rate_bpm between 1 and 250),
  feeling text,
  fatigue_level smallint check (fatigue_level is null or fatigue_level between 1 and 5),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, program_id)
    references public.sport_programs (user_id, id) on delete set null (program_id),
  check (ended_at is null or started_at is null or ended_at >= started_at),
  check (program_id is null or program_name_snapshot is not null)
);

create index sport_sessions_user_date_idx
  on public.sport_sessions (user_id, session_date desc);
create index sport_sessions_user_status_date_idx
  on public.sport_sessions (user_id, status, session_date desc);

create table public.sport_session_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  exercise_id uuid,
  exercise_name_snapshot text not null check (length(btrim(exercise_name_snapshot)) > 0),
  measurement_type_snapshot text not null
    check (measurement_type_snapshot in (
      'weight_reps', 'bodyweight_reps', 'duration', 'distance_duration',
      'assistance_reps', 'other'
    )),
  position integer not null check (position >= 0),
  notes text,
  discomfort_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, session_id, position),
  foreign key (user_id, session_id)
    references public.sport_sessions (user_id, id) on delete cascade,
  foreign key (user_id, exercise_id)
    references public.sport_exercises (user_id, id)
    on delete no action deferrable initially deferred
);

create index sport_session_exercises_exercise_idx
  on public.sport_session_exercises (user_id, exercise_id)
  where exercise_id is not null;

create table public.sport_session_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_exercise_id uuid not null,
  set_number integer not null check (set_number > 0),
  set_type text not null default 'work'
    check (set_type in ('warmup', 'work', 'other')),
  weight_kg numeric(8, 3) check (weight_kg is null or weight_kg >= 0),
  repetitions integer check (repetitions is null or repetitions >= 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  distance_meters numeric(10, 2) check (distance_meters is null or distance_meters >= 0),
  assistance_kg numeric(8, 3) check (assistance_kg is null or assistance_kg >= 0),
  rir smallint check (rir is null or rir between 0 and 10),
  rpe numeric(3, 1) check (rpe is null or rpe between 0 and 10),
  is_completed boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, session_exercise_id, set_number),
  foreign key (user_id, session_exercise_id)
    references public.sport_session_exercises (user_id, id) on delete cascade
);

create function public.set_sport_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger sport_exercises_set_updated_at
  before update on public.sport_exercises
  for each row execute function public.set_sport_updated_at();

create trigger sport_programs_set_updated_at
  before update on public.sport_programs
  for each row execute function public.set_sport_updated_at();

create trigger sport_program_exercises_set_updated_at
  before update on public.sport_program_exercises
  for each row execute function public.set_sport_updated_at();

create trigger sport_sessions_set_updated_at
  before update on public.sport_sessions
  for each row execute function public.set_sport_updated_at();

create trigger sport_session_exercises_set_updated_at
  before update on public.sport_session_exercises
  for each row execute function public.set_sport_updated_at();

create trigger sport_session_sets_set_updated_at
  before update on public.sport_session_sets
  for each row execute function public.set_sport_updated_at();

alter table public.sport_exercises enable row level security;
alter table public.sport_programs enable row level security;
alter table public.sport_program_exercises enable row level security;
alter table public.sport_sessions enable row level security;
alter table public.sport_session_exercises enable row level security;
alter table public.sport_session_sets enable row level security;

revoke all on table
  public.sport_exercises,
  public.sport_programs,
  public.sport_program_exercises,
  public.sport_sessions,
  public.sport_session_exercises,
  public.sport_session_sets
from anon, authenticated;

grant select, insert, update, delete on table
  public.sport_exercises,
  public.sport_programs,
  public.sport_program_exercises,
  public.sport_sessions,
  public.sport_session_exercises,
  public.sport_session_sets
to authenticated;

create policy "Users manage their own sport exercises"
  on public.sport_exercises for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own sport programs"
  on public.sport_programs for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own sport program exercises"
  on public.sport_program_exercises for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own sport sessions"
  on public.sport_sessions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own sport session exercises"
  on public.sport_session_exercises for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own sport session sets"
  on public.sport_session_sets for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

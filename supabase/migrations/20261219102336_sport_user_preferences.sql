create table public.sport_user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  weekly_session_goal smallint not null default 0
    check (weekly_session_goal between 0 and 14),
  dashboard_order text[] not null default array[
    'new-session',
    'weekly-count',
    'weekly-duration',
    'activity-breakdown',
    'history',
    'progress',
    'programs',
    'exercises',
    'latest-session'
  ]::text[],
  hidden_dashboard_items text[] not null default '{}'::text[],
  updated_at timestamptz not null default now(),
  constraint sport_user_preferences_dashboard_order_check check (
    cardinality(dashboard_order) = 9
    and dashboard_order @> array[
      'new-session',
      'weekly-count',
      'weekly-duration',
      'activity-breakdown',
      'history',
      'progress',
      'programs',
      'exercises',
      'latest-session'
    ]::text[]
    and dashboard_order <@ array[
      'new-session',
      'weekly-count',
      'weekly-duration',
      'activity-breakdown',
      'history',
      'progress',
      'programs',
      'exercises',
      'latest-session'
    ]::text[]
  ),
  constraint sport_user_preferences_hidden_items_check check (
    hidden_dashboard_items <@ array[
      'new-session',
      'weekly-count',
      'weekly-duration',
      'activity-breakdown',
      'history',
      'progress',
      'programs',
      'exercises',
      'latest-session'
    ]::text[]
  )
);

alter table public.sport_user_preferences enable row level security;

revoke all on table public.sport_user_preferences from anon, authenticated;
grant select, insert, update, delete on table public.sport_user_preferences to authenticated;

create policy "Users manage their own sport preferences"
  on public.sport_user_preferences for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

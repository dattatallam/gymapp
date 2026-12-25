begin;

-- Usernames for username/password login. Only the service role (the Supabase
-- server function) reads or writes this table.
create table public.stillroom_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,30}$'),
  created_at timestamptz not null default now()
);

alter table public.stillroom_profiles enable row level security;
revoke all on public.stillroom_profiles from public, anon, authenticated;
grant select, insert, delete on public.stillroom_profiles to service_role;

create table public.stillroom_workouts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  title text not null check (length(btrim(title)) between 1 and 80),
  exercises jsonb not null check (
    case when jsonb_typeof(exercises) = 'array'
      then jsonb_array_length(exercises) between 1 and 60 and pg_column_size(exercises) <= 350000
      else false
    end
  ),
  created_at timestamptz not null default now()
);

create index stillroom_workouts_owner_history
  on public.stillroom_workouts (owner_id, date desc, created_at desc, id desc);

alter table public.stillroom_workouts enable row level security;
revoke all on public.stillroom_workouts from public, anon, authenticated;
grant select on public.stillroom_workouts to authenticated;
grant insert (owner_id, date, title, exercises) on public.stillroom_workouts to authenticated;

create policy stillroom_read_own_workouts on public.stillroom_workouts
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy stillroom_log_own_workouts on public.stillroom_workouts
  for insert to authenticated with check ((select auth.uid()) = owner_id);

commit;

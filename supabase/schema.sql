-- Grach cloud sync. Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Each row is one local store (planner, year, maps, notes, me, settings) of one user.

create table if not exists public.user_state (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  key        text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_state enable row level security;

-- Every user can only see and change their own rows.
drop policy if exists "own rows" on public.user_state;
create policy "own rows" on public.user_state
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

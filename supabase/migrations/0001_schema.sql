create extension if not exists pgcrypto;

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  carnet text not null unique check (carnet ~ '^[0-9]{8}$'),
  full_name text not null,
  year_label text,
  career text,
  phone text,
  email text,
  team_id uuid not null references public.teams (id) on delete restrict,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, team_id)
);

create index participants_team_id_idx on public.participants (team_id);

create table public.evaluations (
  id uuid primary key default gen_random_uuid(),
  evaluator_id uuid not null,
  evaluated_id uuid not null,
  team_id uuid not null,
  score_1 smallint not null check (score_1 between 1 and 5),
  score_2 smallint not null check (score_2 between 1 and 5),
  score_3 smallint not null check (score_3 between 1 and 5),
  score_4 smallint not null check (score_4 between 1 and 5),
  score_5 smallint not null check (score_5 between 1 and 5),
  score_6 smallint not null check (score_6 between 1 and 5),
  average numeric(4, 2) generated always as (
    round((score_1 + score_2 + score_3 + score_4 + score_5 + score_6)::numeric / 6, 2)
  ) stored,
  submitted_at timestamptz not null default now(),
  check (evaluator_id <> evaluated_id),
  unique (evaluator_id, evaluated_id),
  foreign key (evaluator_id, team_id) references public.participants (id, team_id) on update restrict,
  foreign key (evaluated_id, team_id) references public.participants (id, team_id) on update restrict
);

create index evaluations_evaluated_id_idx on public.evaluations (evaluated_id);
create index evaluations_team_id_idx on public.evaluations (team_id);

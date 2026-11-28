-- Quicksave App · 011_sugestoes.sql
-- Versão 0.2.0: plataformas de cada pessoa, "O que jogar hoje" e data aproximada de quando zerou.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 010. Pode rodar de novo sem problema.

-- ---------------------------------------------------------------
-- Plataformas do IGDB (a função "igdb" preenche e atualiza uma vez por mês)
-- ---------------------------------------------------------------
create table if not exists public.platforms (
  igdb_id integer primary key,
  name text not null,
  abbreviation text,
  slug text,
  generation smallint,
  platform_type smallint,
  synced_at timestamptz not null default now()
);

alter table public.platforms enable row level security;
revoke all on public.platforms from anon, authenticated;
grant select on public.platforms to authenticated;
grant select, insert, update, delete on public.platforms to service_role;
drop policy if exists "plataformas para logados" on public.platforms;
create policy "plataformas para logados" on public.platforms for select to authenticated using (true);

-- As funções do servidor (chave secreta, papel service_role) leem perfis e registros.
-- Neste projeto o service_role não tinha leitura em profiles e profile_private.
grant select, update on public.profiles, public.profile_private to service_role;
grant select on public.logs to service_role;

-- Plataformas em que a pessoa joga (ids do IGDB). Ela mesma altera.
alter table public.profiles add column if not exists platforms integer[] not null default '{}';
alter table public.profiles drop constraint if exists profiles_platforms_max;
alter table public.profiles add constraint profiles_platforms_max check (cardinality(platforms) <= 30);
grant update (platforms) on public.profiles to authenticated;

-- ---------------------------------------------------------------
-- Jogos: dados a mais para a sugestão
-- ---------------------------------------------------------------
alter table public.games add column if not exists platform_ids integer[] not null default '{}';
alter table public.games add column if not exists similar_ids integer[];        -- null = ainda não buscado
alter table public.games add column if not exists adult boolean not null default false; -- classificação 18+
alter table public.games add column if not exists total_rating real;

-- ---------------------------------------------------------------
-- Registros: precisão da data de término ("Já joguei" com data aproximada)
-- ---------------------------------------------------------------
alter table public.logs add column if not exists finished_precision text not null default 'day';
alter table public.logs drop constraint if exists logs_finished_precision_check;
alter table public.logs add constraint logs_finished_precision_check
  check (finished_precision in ('day', 'month', 'year'));
alter table public.logs drop constraint if exists logs_finished_not_future;
alter table public.logs add constraint logs_finished_not_future
  check (finished_at is null or finished_at <= current_date + 1);

-- ---------------------------------------------------------------
-- Sugestões (só a função "igdb" escreve; a pessoa lê a própria)
-- ---------------------------------------------------------------
-- Jogos bem avaliados por plataforma, para quem ainda não tem histórico
create table if not exists public.suggestion_pool (
  platform_id integer not null,
  game_id integer not null references public.games (igdb_id) on delete cascade,
  primary key (platform_id, game_id)
);

create table if not exists public.suggestion_pool_meta (
  platform_id integer primary key,
  built_at timestamptz not null default now()
);

-- Sugestão do dia de cada pessoa
create table if not exists public.daily_suggestions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  game_id integer not null references public.games (igdb_id),
  reason_game_id integer references public.games (igdb_id),
  swaps smallint not null default 0,
  dismissed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Jogos já sugeridos (não repete)
create table if not exists public.suggestion_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  game_id integer not null references public.games (igdb_id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

alter table public.suggestion_pool enable row level security;
alter table public.suggestion_pool_meta enable row level security;
alter table public.daily_suggestions enable row level security;
alter table public.suggestion_seen enable row level security;

revoke all on public.suggestion_pool, public.suggestion_pool_meta, public.daily_suggestions, public.suggestion_seen
  from anon, authenticated;
grant select, insert, update, delete on public.suggestion_pool, public.suggestion_pool_meta,
  public.daily_suggestions, public.suggestion_seen to service_role;

grant select on public.daily_suggestions to authenticated;
drop policy if exists "minha sugestao" on public.daily_suggestions;
create policy "minha sugestao" on public.daily_suggestions for select to authenticated
  using (user_id = (select auth.uid()));

create index if not exists daily_suggestions_day_idx on public.daily_suggestions (day);
create index if not exists suggestion_pool_game_idx on public.suggestion_pool (game_id);

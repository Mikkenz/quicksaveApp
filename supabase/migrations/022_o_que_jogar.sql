-- Quicksave App · 022_o_que_jogar.sql
-- Versão 0.4.0: área "O que jogar". Guarda os jogos que a pessoa passou, para não repetir por 30 dias.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 021. Pode rodar de novo sem problema.

create table if not exists public.suggestion_passes (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  game_id integer not null references public.games (igdb_id) on delete cascade,
  passed_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

alter table public.suggestion_passes enable row level security;
revoke all on public.suggestion_passes from anon, authenticated;
grant select, insert, update, delete on public.suggestion_passes to authenticated;
grant select, insert, update, delete on public.suggestion_passes to service_role;

-- Só a própria pessoa vê e muda os jogos que passou
drop policy if exists "meus jogos passados" on public.suggestion_passes;
create policy "meus jogos passados" on public.suggestion_passes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A função "igdb" lê os registros e os perfis com a chave secreta (papel service_role).
-- O 011 já dava estas permissões, mas no banco faltava a de logs. Repetir não causa problema.
grant select on public.logs to service_role;
grant select, update on public.profiles, public.profile_private to service_role;
grant select, insert, update, delete on public.platforms, public.suggestion_pool, public.suggestion_pool_meta,
  public.daily_suggestions, public.suggestion_seen to service_role;

notify pgrst, 'reload schema';

-- Conferência: todas as linhas precisam mostrar "true"
select t as tabela, has_table_privilege('service_role', 'public.' || t, 'select') as funcao_consegue_ler
  from unnest(array['logs', 'profiles', 'profile_private', 'games', 'platforms', 'suggestion_passes',
                    'suggestion_pool', 'suggestion_pool_meta', 'daily_suggestions', 'suggestion_seen']) as t;

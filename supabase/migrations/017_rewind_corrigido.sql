-- Quicksave App · 017_rewind_corrigido.sql
-- Rewind com as contas certas:
--   1. Zerados contam no mês (ou ano) em que a pessoa zerou, pela data escolhida no "Zerei",
--      não no dia em que fez o registro. "Só o ano" (ex.: 2022) entra só no Rewind anual.
--   2. Jogos zerados antes do período ficam fora de todas as contas daquele período.
--   3. Horas: as que foram acrescentadas dentro do período, de todos os jogos
--      (jogando, zerados e largados), a partir de um histórico novo de horas.
--   4. Novo: o jogo com mais horas no período ("mais_jogado"), para a imagem de compartilhar.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 016. Pode rodar de novo sem problema.
-- Depois de rodar, gere de novo o Rewind de novembro na tela de admin (não manda notificação de novo).

-- ---------------------------------------------------------------
-- Histórico de horas: cada vez que o total de um jogo muda, guarda quanto mudou e quando
-- ---------------------------------------------------------------
create table if not exists public.hours_history (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  game_id integer not null,
  delta integer not null,
  changed_at timestamptz not null default now(),
  foreign key (user_id, game_id) references public.logs (user_id, game_id) on delete cascade
);
create index if not exists hours_history_user_changed_idx on public.hours_history (user_id, changed_at);

-- Só as funções do servidor leem (o Rewind); o app não acessa
alter table public.hours_history enable row level security;
revoke all on public.hours_history from anon, authenticated;

create or replace function public.logs_hours_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delta integer := coalesce(new.hours_played, 0)
                     - case when tg_op = 'INSERT' then 0 else coalesce(old.hours_played, 0) end;
begin
  if v_delta <> 0 then
    insert into public.hours_history (user_id, game_id, delta) values (new.user_id, new.game_id, v_delta);
  end if;
  return null;
end;
$$;
revoke all on function public.logs_hours_history() from public, anon, authenticated;

drop trigger if exists logs_hours_history on public.logs;
create trigger logs_hours_history after insert or update of hours_played on public.logs
  for each row execute function public.logs_hours_history();

-- Horas que já existiam (antes do histórico): contam no dia da última alteração do registro
insert into public.hours_history (user_id, game_id, delta, changed_at)
select l.user_id, l.game_id, l.hours_played, l.updated_at
  from public.logs l
 where l.hours_played > 0
   and not exists (select 1 from public.hours_history h where h.user_id = l.user_id and h.game_id = l.game_id);

-- ---------------------------------------------------------------
-- Cálculo de um Rewind (uma pessoa, um intervalo de datas). Datas no fuso de São Paulo.
-- ---------------------------------------------------------------
create or replace function private.rewind_compute(p_user uuid, p_start date, p_end date, p_kind text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_ini timestamptz := p_start::timestamp at time zone 'America/Sao_Paulo';
  v_fim timestamptz := (p_end + 1)::timestamp at time zone 'America/Sao_Paulo';
  v_antigos integer[];
  v_jogos integer[];
  v_zerados integer[];
  v_largados integer[];
  v_meus_zerados integer;
  v_percentil integer;
  v_total_jogadores integer;
begin
  -- Zerados antes do período (ex.: "Terminei em 2022"): ficam fora de tudo neste período
  v_antigos := array(select l.game_id from public.logs l
                      where l.user_id = p_user and l.status = 'finished' and l.finished_at < p_start);

  -- Zerados no período pela data escolhida. "Só o ano" não entra no Rewind de um mês.
  v_zerados := array(select l.game_id from public.logs l
                      where l.user_id = p_user and l.status = 'finished'
                        and l.finished_at between p_start and p_end
                        and (p_kind <> 'month' or l.finished_precision <> 'year'));

  v_jogos := array(select distinct x.game_id from (
                     select e.game_id from public.events e
                      where e.user_id = p_user and e.type <> 'wishlisted'
                        and e.created_at >= v_ini and e.created_at < v_fim
                     union
                     select unnest(v_zerados)
                   ) x
                   where x.game_id <> all(v_antigos));
  v_largados := array(select distinct e.game_id from public.events e
                       where e.user_id = p_user and e.type = 'dropped'
                         and e.created_at >= v_ini and e.created_at < v_fim
                         and e.game_id <> all(v_antigos));
  v_meus_zerados := cardinality(v_zerados);

  -- Comparação com quem jogou no mesmo período (só números), com a mesma regra de zerados
  with jogadores as (
    select distinct e.user_id from public.events e
     where e.type <> 'wishlisted' and e.created_at >= v_ini and e.created_at < v_fim
  ), zerados as (
    select l.user_id, count(*) as z from public.logs l
     where l.status = 'finished' and l.finished_at between p_start and p_end
       and (p_kind <> 'month' or l.finished_precision <> 'year')
     group by l.user_id
  )
  select count(*)::integer,
         case when count(*) > 0
              then round(100.0 * count(*) filter (where coalesce(z.z, 0) < v_meus_zerados) / count(*))::integer
              else 0 end
    into v_total_jogadores, v_percentil
    from jogadores j left join zerados z on z.user_id = j.user_id;

  return jsonb_build_object(
    'jogos', cardinality(v_jogos),
    'zerados', v_meus_zerados,
    'largados', cardinality(v_largados),
    'horas', greatest(coalesce((select sum(h.delta) from public.hours_history h
                                 where h.user_id = p_user and h.changed_at >= v_ini and h.changed_at < v_fim
                                   and h.game_id <> all(v_antigos)), 0), 0),
    'mais_jogado', (select jsonb_build_object('id', g.igdb_id, 'name', g.name, 'cover', g.cover_image_id, 'horas', x.horas)
                      from (select h.game_id, sum(h.delta) as horas from public.hours_history h
                             where h.user_id = p_user and h.changed_at >= v_ini and h.changed_at < v_fim
                               and h.game_id <> all(v_antigos)
                             group by h.game_id having sum(h.delta) > 0
                             order by sum(h.delta) desc limit 1) x
                      join public.games g on g.igdb_id = x.game_id),
    'reviews', (select count(*) from public.logs l
                 where l.user_id = p_user and l.game_id = any(v_jogos) and l.review is not null
                   and exists (select 1 from public.events e
                                where e.user_id = p_user and e.game_id = l.game_id
                                  and (e.type = 'reviewed' or e.with_review)
                                  and e.created_at >= v_ini and e.created_at < v_fim)),
    'media_notas', (select round(avg(l.rating), 1) from public.logs l
                     where l.user_id = p_user and l.game_id = any(v_jogos) and l.rating is not null),
    'top', coalesce((select jsonb_agg(x) from (
              select g.igdb_id as id, g.name, g.cover_image_id as cover, l.rating, l.status
                from public.logs l join public.games g on g.igdb_id = l.game_id
               where l.user_id = p_user and l.game_id = any(v_jogos) and l.rating is not null
               order by l.rating desc, l.updated_at desc
               limit 5) x), '[]'::jsonb),
    'genero_favorito', (select gen from public.logs l join public.games g on g.igdb_id = l.game_id, unnest(g.genres) as gen
                         where l.user_id = p_user and l.game_id = any(v_jogos)
                         group by gen order by count(*) desc, gen limit 1),
    'generos_distintos', (select count(distinct gen) from public.logs l join public.games g on g.igdb_id = l.game_id, unnest(g.genres) as gen
                           where l.user_id = p_user and l.game_id = any(v_jogos))::integer,
    'plataforma_favorita', (select l.platform from public.logs l
                             where l.user_id = p_user and l.game_id = any(v_jogos) and l.platform is not null
                             group by l.platform order by count(*) desc, l.platform limit 1),
    'meses', case when p_kind = 'year' then (
               select jsonb_agg(coalesce(c.n, 0) order by m.mes)
                 from generate_series(1, 12) as m(mes)
                 left join (
                   select extract(month from e.created_at at time zone 'America/Sao_Paulo')::integer as mes,
                          count(distinct e.game_id) as n
                     from public.events e
                    where e.user_id = p_user and e.type <> 'wishlisted' and e.created_at >= v_ini and e.created_at < v_fim
                      and e.game_id <> all(v_antigos)
                    group by 1) c on c.mes = m.mes)
             end,
    'review_mais_curtida', (select jsonb_build_object('id', g.igdb_id, 'name', g.name, 'cover', g.cover_image_id,
                                                      'trecho', left(l.review, 160), 'spoiler', l.has_spoilers, 'curtidas', x.n)
                              from public.logs l
                              join public.games g on g.igdb_id = l.game_id
                              join lateral (select count(*) as n from public.review_likes rl
                                             where rl.owner_id = l.user_id and rl.game_id = l.game_id) x on true
                             where l.user_id = p_user and l.game_id = any(v_jogos) and l.review is not null and x.n > 0
                             order by x.n desc limit 1),
    'reacoes_recebidas', (select count(*) from public.event_reactions r join public.events e on e.id = r.event_id
                           where e.user_id = p_user and r.user_id <> p_user and r.created_at >= v_ini and r.created_at < v_fim)::integer,
    'comentarios_recebidos', (select count(*) from public.event_comments c join public.events e on e.id = c.event_id
                               where e.user_id = p_user and c.user_id <> p_user and c.created_at >= v_ini and c.created_at < v_fim)::integer,
    'curtidas_reviews', (select count(*) from public.review_likes rl
                          where rl.owner_id = p_user and rl.created_at >= v_ini and rl.created_at < v_fim)::integer,
    'topicos', (select count(*) from public.community_posts p
                 where p.user_id = p_user and p.removed_at is null and p.created_at >= v_ini and p.created_at < v_fim)::integer,
    'respostas', (select count(*) from public.community_replies r
                   where r.user_id = p_user and r.removed_at is null and r.created_at >= v_ini and r.created_at < v_fim)::integer,
    'novos_amigos', (select count(*) from public.friendships f
                      where f.status = 'accepted' and (f.requester = p_user or f.addressee = p_user)
                        and f.accepted_at >= v_ini and f.accepted_at < v_fim)::integer,
    'quero_jogar', (select count(distinct e.game_id) from public.events e
                     where e.user_id = p_user and e.type = 'wishlisted' and e.created_at >= v_ini and e.created_at < v_fim)::integer,
    'percentil_zerados', v_percentil,
    'total_jogadores', v_total_jogadores
  );
end;
$$;

revoke all on function private.rewind_compute(uuid, date, date, text) from public, anon, authenticated;

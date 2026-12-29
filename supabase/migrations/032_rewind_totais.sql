-- Quicksave App · 032_rewind_totais.sql
-- Totais do Rewind (mensal e anual) com a mesma regra do perfil:
--   1. Jogos: contam também os que só tiveram horas somadas no período.
--   2. Quem voltou para Quero jogar não conta (nem as horas).
--   3. Jogos por mês (anual): a mesma regra.
--   4. Publicar gera tudo de novo antes de avisar, para nunca sair uma prévia antiga.
-- Zerados em anos anteriores continuam de fora, como no 017.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 031. Pode rodar de novo sem problema.
-- Os Rewinds que já existem só mudam quando forem gerados de novo na tela de admin.

-- ---------------------------------------------------------------
-- Cálculo de um Rewind: mesma função do 017, com as mudanças acima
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
  -- Ficam fora de tudo neste período: zerados antes dele (ex.: "Terminei em 2022")
  -- e os que hoje estão em Quero jogar (o perfil também não conta esses)
  v_antigos := array(select l.game_id from public.logs l
                      where l.user_id = p_user
                        and ((l.status = 'finished' and l.finished_at < p_start) or l.status = 'wishlist'));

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
                     union
                     -- Só somou horas no período, sem mudar status, nota ou review
                     select h.game_id from public.hours_history h
                      where h.user_id = p_user and h.changed_at >= v_ini and h.changed_at < v_fim
                      group by h.game_id having sum(h.delta) > 0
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
                   select extract(month from y.em at time zone 'America/Sao_Paulo')::integer as mes,
                          count(distinct y.game_id) as n
                     from (select e.game_id, e.created_at as em from public.events e
                            where e.user_id = p_user and e.type <> 'wishlisted'
                           union all
                           select h.game_id, h.changed_at from public.hours_history h
                            where h.user_id = p_user and h.delta > 0) y
                    where y.em >= v_ini and y.em < v_fim
                      and y.game_id <> all(v_antigos)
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

-- ---------------------------------------------------------------
-- Gerar: mesma função do 018; entra também quem só somou horas no período
-- ---------------------------------------------------------------
create or replace function private.rewind_generate(p_period text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_p public.rewind_periods%rowtype;
  v_total integer;
begin
  select * into v_p from public.rewind_periods where id = p_period;
  if not found then raise exception 'periodo_nao_encontrado'; end if;

  insert into public.rewinds (period_id, user_id, data)
  select v_p.id, x.user_id, x.data
    from (
      select u.user_id, private.rewind_compute(u.user_id, v_p.starts_on, v_p.ends_on, v_p.kind) as data
        from (
          select distinct a.user_id
            from (select e.user_id, e.created_at as em from public.events e where e.type <> 'wishlisted'
                  union all
                  select h.user_id, h.changed_at from public.hours_history h where h.delta > 0) a
            join public.profiles pr on pr.id = a.user_id and pr.username is not null
           where a.em >= (v_p.starts_on::timestamp at time zone 'America/Sao_Paulo')
             and a.em < ((v_p.ends_on + 1)::timestamp at time zone 'America/Sao_Paulo')
        ) u
    ) x
   where private.rewind_tem_jogos(x.data)
  on conflict (period_id, user_id) do update set data = excluded.data, created_at = now();
  get diagnostics v_total = row_count;

  -- Gerado de novo com as contas novas: quem ficou sem jogos sai
  delete from public.rewinds r where r.period_id = p_period and not private.rewind_tem_jogos(r.data);

  update public.rewind_periods set generated_at = now() where id = p_period;
  return v_total;
end;
$$;

-- ---------------------------------------------------------------
-- Publicar: mesma função do 009, gerando de novo antes do aviso
-- ---------------------------------------------------------------
create or replace function private.rewind_publish(p_period text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.rewind_periods where id = p_period and status = 'draft') then return; end if;
  perform private.rewind_generate(p_period);
  update public.rewind_periods set status = 'published', published_at = now() where id = p_period and status = 'draft';
  if not found then return; end if;
  insert into public.notifications (user_id, type)
  select r.user_id, 'rewind' from public.rewinds r where r.period_id = p_period;
end;
$$;

revoke all on function
  private.rewind_compute(uuid, date, date, text),
  private.rewind_generate(text),
  private.rewind_publish(text)
from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Conferência: calcula o ano atual para até 20 pessoas. Só lê, não grava nada.
-- ---------------------------------------------------------------
do $$
declare
  v_ano integer := extract(year from now() at time zone 'America/Sao_Paulo')::integer;
  v_pessoa uuid;
  v jsonb;
begin
  for v_pessoa in select distinct h.user_id from public.hours_history h limit 20 loop
    v := private.rewind_compute(v_pessoa, make_date(v_ano, 1, 1), make_date(v_ano, 12, 31), 'year');
    if (v ->> 'jogos')::integer < (v ->> 'zerados')::integer
       or (v ->> 'jogos' = '0' and v -> 'mais_jogado' <> 'null'::jsonb)
       or jsonb_array_length(v -> 'meses') <> 12 then
      raise exception 'conferencia do Rewind: %', v;
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';

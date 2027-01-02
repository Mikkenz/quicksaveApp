-- Quicksave App · 038_conquistas.sql
-- Conquistas do próprio app, missões da semana e moedas (versão 0.5.0, etapa 1).
--   achievements        as conquistas (textos, meta e moedas podem mudar depois, pelo admin do site)
--   weekly_missions     as missões, que renovam toda segunda (horário de Brasília)
--   user_achievements   o que cada pessoa já liberou e o que ela destaca no perfil
--   coin_entries        extrato das moedas: o saldo é a soma. Cada prêmio entra uma vez só.
-- As moedas só são ganhas no app: não existe compra.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 037. Pode rodar de novo sem problema.
-- Só acrescenta: a versão 0.4.0 continua funcionando igual, e ninguém recebe aviso.

create table if not exists public.achievements (
  id text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  category text not null check (category in ('registrar', 'zerar', 'horas', 'variedade', 'reviews', 'social')),
  position integer not null,
  icon text not null,
  name_pt text not null check (char_length(name_pt) between 1 and 40),
  name_en text not null check (char_length(name_en) between 1 and 40),
  description_pt text not null check (char_length(description_pt) between 1 and 100),
  description_en text not null check (char_length(description_en) between 1 and 100),
  metric text not null,
  goal integer not null check (goal > 0),
  coins integer not null check (coins between 0 and 1000),
  secret boolean not null default false,
  active boolean not null default true
);

create table if not exists public.weekly_missions (
  id text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  position integer not null,
  name_pt text not null check (char_length(name_pt) between 1 and 60),
  name_en text not null check (char_length(name_en) between 1 and 60),
  metric text not null,
  coins integer not null check (coins between 0 and 1000),
  active boolean not null default true
);

create table if not exists public.user_achievements (
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id text not null references public.achievements (id),
  unlocked_at timestamptz not null default now(),
  seen_at timestamptz,                                -- quando a pessoa viu o aviso
  pin smallint check (pin between 1 and 3),           -- posição no destaque do perfil
  primary key (user_id, achievement_id)
);
create unique index if not exists user_achievements_pin_idx on public.user_achievements (user_id, pin) where pin is not null;

create table if not exists public.coin_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount integer not null,
  kind text not null check (char_length(kind) between 1 and 30),  -- achievement, mission (jogos e cartas nas próximas etapas)
  ref text not null check (char_length(ref) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);

-- Fechadas: o app só usa pelas funções abaixo (e as secretas continuam secretas)
alter table public.achievements enable row level security;
alter table public.weekly_missions enable row level security;
alter table public.user_achievements enable row level security;
alter table public.coin_entries enable row level security;
revoke all on public.achievements, public.weekly_missions, public.user_achievements, public.coin_entries from anon, authenticated;
-- O admin do site usa a chave secreta
grant select, insert, update on public.achievements, public.weekly_missions to service_role;
grant select on public.user_achievements, public.coin_entries to service_role;

-- Se já existirem, ficam como estão (para não desfazer o que mudar pelo admin)
insert into public.achievements
  (id, category, position, icon, name_pt, name_en, description_pt, description_en, metric, goal, coins, secret)
values
  ('jogos_1', 'registrar', 1, 'prateleira', 'Primeiro save', 'First Save', 'Registrar 1 jogo', 'Log 1 game', 'jogos', 1, 10, false),
  ('jogos_5', 'registrar', 2, 'prateleira', 'Primeira prateleira', 'First Shelf', 'Registrar 5 jogos', 'Log 5 games', 'jogos', 5, 20, false),
  ('jogos_25', 'registrar', 3, 'prateleira', 'Estante cheia', 'Full Bookcase', 'Registrar 25 jogos', 'Log 25 games', 'jogos', 25, 50, false),
  ('jogos_100', 'registrar', 4, 'trofeu', 'Coleção de respeito', 'Serious Collection', 'Registrar 100 jogos', 'Log 100 games', 'jogos', 100, 100, false),
  ('zerados_1', 'zerar', 1, 'bandeira', 'Créditos finais', 'Roll Credits', 'Zerar 1 jogo', 'Beat 1 game', 'zerados', 1, 15, false),
  ('zerados_10', 'zerar', 2, 'bandeira', 'Maratona', 'Marathon', 'Zerar 10 jogos', 'Beat 10 games', 'zerados', 10, 50, false),
  ('zerados_50', 'zerar', 3, 'trofeu', 'Lenda do sofá', 'Couch Legend', 'Zerar 50 jogos', 'Beat 50 games', 'zerados', 50, 100, false),
  ('horas_100', 'horas', 1, 'relogio', 'Cem horas', 'One Hundred Hours', 'Registrar 100 horas jogadas', 'Log 100 hours played', 'horas', 100, 50, false),
  ('horas_500', 'horas', 2, 'relogio', 'Só mais uma fase', 'Just One More Level', 'Registrar 500 horas jogadas', 'Log 500 hours played', 'horas', 500, 100, false),
  ('generos_5', 'variedade', 1, 'formas', 'De tudo um pouco', 'A Bit of Everything', 'Registrar jogos de 5 gêneros', 'Log games from 5 genres', 'generos', 5, 30, false),
  ('plataformas_5', 'variedade', 2, 'controle', 'Multiplataforma', 'Cross-Platform', 'Jogar em 5 plataformas', 'Play on 5 platforms', 'plataformas', 5, 30, false),
  ('antigo', 'variedade', 3, 'cartucho', 'Relíquia', 'Relic', 'Registrar um jogo de antes de 2000', 'Log a game from before 2000', 'antigos', 1, 20, true),
  ('reviews_1', 'reviews', 1, 'editar', 'Primeira crítica', 'First Take', 'Escrever uma review com 30 letras ou mais', 'Write a review of 30 characters or more', 'reviews', 1, 15, false),
  ('reviews_10', 'reviews', 2, 'editar', 'Coluna própria', 'Regular Critic', 'Escrever 10 reviews com 30 letras ou mais', 'Write 10 reviews of 30 characters or more', 'reviews', 10, 50, false),
  ('amigos_1', 'social', 1, 'amigos', 'Player 2', 'Player 2', 'Fazer o primeiro amigo', 'Make your first friend', 'amigos', 1, 15, false),
  ('marcacao_1', 'social', 2, 'grupo', 'Co-op', 'Co-op', 'Marcar um amigo em um jogo e ele confirmar', 'Tag a friend in a game and have them confirm', 'marcacoes', 1, 15, false),
  ('lista_1', 'social', 3, 'lista', 'Curadoria', 'Curated', 'Criar uma lista com 3 jogos', 'Create a list with 3 games', 'listas', 1, 15, false)
on conflict (id) do nothing;

insert into public.weekly_missions (id, position, name_pt, name_en, metric, coins) values
  ('atualizar', 1, 'Atualizar um jogo', 'Update a game', 'semana_jogo', 25),
  ('review', 2, 'Escrever uma review', 'Write a review', 'semana_review', 20),
  ('comentar', 3, 'Comentar a atividade de um amigo', 'Comment on a friend''s activity', 'semana_comentario', 15)
on conflict (id) do nothing;

-- ---------------------------------------------------------------
-- Contas
-- ---------------------------------------------------------------

-- Segunda-feira da semana atual, em Brasília
create or replace function private.semana_atual()
returns date language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'America/Sao_Paulo')::date;
$$;

-- Quanto a pessoa já fez em cada medida. "Quero jogar" não conta.
create or replace function private.achievement_values(p_user uuid)
returns table (metric text, value integer)
language sql stable security definer set search_path = '' as $$
  with meus as (
    select l.*, g.genres, g.first_release
      from public.logs l join public.games g on g.igdb_id = l.game_id
     where l.user_id = p_user and l.status <> 'wishlist'
  ), semana as (
    select private.semana_atual()::timestamp at time zone 'America/Sao_Paulo' as ini
  )
  select 'jogos', count(*)::integer from meus
  union all select 'zerados', count(*)::integer from meus where status = 'finished'
  union all select 'horas', coalesce(sum(hours_played), 0)::integer from meus
  union all select 'generos', count(distinct x.genero)::integer from meus cross join lateral unnest(meus.genres) as x(genero)
  union all select 'plataformas', count(distinct lower(x.nome))::integer from (
      select m.platform as nome from meus m
      union all
      select i.item ->> 'name' from meus m
        cross join lateral jsonb_array_elements(case when jsonb_typeof(m.platform_hours) = 'array' then m.platform_hours else '[]'::jsonb end) as i(item)
    ) x where x.nome is not null
  union all select 'antigos', count(*)::integer from meus where first_release < date '2000-01-01'
  union all select 'reviews', count(*)::integer from meus where char_length(btrim(review)) >= 30
  union all select 'amigos', count(*)::integer from public.friendships f
     where f.status = 'accepted' and (f.requester = p_user or f.addressee = p_user)
  union all select 'marcacoes', count(*)::integer from public.play_tags t where t.tagger = p_user and t.status = 'accepted'
  union all select 'listas', count(*)::integer from public.lists l
     where l.user_id = p_user and (select count(*) from public.list_items i where i.list_id = l.id) >= 3
  -- Da semana: mudança de verdade no registro (status, nota, review ou horas), não só abrir e salvar
  union all select 'semana_jogo', (
      exists (select 1 from public.events e, semana s where e.user_id = p_user and e.type <> 'wishlisted' and e.created_at >= s.ini)
      or exists (select 1 from public.hours_history h, semana s where h.user_id = p_user and h.changed_at >= s.ini)
    )::integer
  union all select 'semana_review', exists (
      select 1 from public.events e cross join semana s
        join public.logs l on l.user_id = e.user_id and l.game_id = e.game_id
       where e.user_id = p_user and e.created_at >= s.ini and (e.with_review or e.type = 'reviewed')
         and char_length(btrim(l.review)) >= 30
    )::integer
  union all select 'semana_comentario', exists (
      select 1 from public.event_comments c cross join semana s
        join public.events e on e.id = c.event_id
       where c.user_id = p_user and c.created_at >= s.ini and e.user_id <> p_user
         and private.are_friends(p_user, e.user_id)
    )::integer;
$$;

-- Libera o que já foi alcançado e paga as moedas. Repetir não paga de novo.
create or replace function private.award_achievements(p_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.is_suspended(p_user) then return; end if;

  with feito as materialized (
    select v.metric, v.value from private.achievement_values(p_user) v
  ), novas as (
    insert into public.user_achievements (user_id, achievement_id)
    select p_user, a.id from public.achievements a join feito f on f.metric = a.metric
     where a.active and f.value >= a.goal
    on conflict do nothing
    returning achievement_id
  ), pagas as (
    insert into public.coin_entries (user_id, amount, kind, ref)
    select p_user, a.coins, 'achievement', a.id
      from novas n join public.achievements a on a.id = n.achievement_id
    on conflict do nothing
  )
  insert into public.coin_entries (user_id, amount, kind, ref)
  select p_user, m.coins, 'mission', private.semana_atual()::text || ':' || m.id
    from public.weekly_missions m join feito f on f.metric = m.metric
   where m.active and f.value >= 1
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------
-- O que o app chama
-- ---------------------------------------------------------------

-- Confere, paga e devolve tudo da própria pessoa
create or replace function public.my_achievements()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_eu uuid := auth.uid();
begin
  if v_eu is null or not exists (select 1 from public.profiles p where p.id = v_eu) then
    raise exception 'sem_acesso';
  end if;
  perform private.award_achievements(v_eu);

  return (
    with feito as materialized (
      select v.metric, v.value from private.achievement_values(v_eu) v
    )
    select jsonb_build_object(
      'coins', (select coalesce(sum(c.amount), 0) from public.coin_entries c where c.user_id = v_eu),
      -- Nunca viu nenhum aviso: o app mostra o resumo da primeira vez
      'first', not exists (select 1 from public.user_achievements u where u.user_id = v_eu and u.seen_at is not null),
      'achievements', coalesce((
        select jsonb_agg(
          case when a.secret and u.user_id is null
            then jsonb_build_object('id', a.id, 'category', a.category, 'secret', true)
            else jsonb_build_object('id', a.id, 'category', a.category, 'secret', a.secret, 'icon', a.icon,
                   'name_pt', a.name_pt, 'name_en', a.name_en, 'description_pt', a.description_pt, 'description_en', a.description_en,
                   'coins', coalesce(c.amount, a.coins), 'goal', a.goal, 'value', least(coalesce(f.value, 0), a.goal),
                   'unlocked_at', u.unlocked_at, 'new', u.user_id is not null and u.seen_at is null, 'pin', u.pin)
          end
          order by array_position(array['registrar', 'zerar', 'horas', 'variedade', 'reviews', 'social'], a.category), a.position, a.id)
          from public.achievements a
          left join feito f on f.metric = a.metric
          left join public.user_achievements u on u.user_id = v_eu and u.achievement_id = a.id
          left join public.coin_entries c on c.user_id = v_eu and c.kind = 'achievement' and c.ref = a.id
         where a.active or u.user_id is not null), '[]'::jsonb),
      'missions', coalesce((
        select jsonb_agg(jsonb_build_object('id', m.id, 'name_pt', m.name_pt, 'name_en', m.name_en,
                           'coins', coalesce(c.amount, m.coins), 'done', c.id is not null) order by m.position, m.id)
          from public.weekly_missions m
          left join public.coin_entries c on c.user_id = v_eu and c.kind = 'mission' and c.ref = private.semana_atual()::text || ':' || m.id
         where m.active), '[]'::jsonb)
    )
  );
end;
$$;

-- A pessoa viu o aviso destas conquistas
create or replace function public.see_achievements(p_ids text[])
returns void
language sql security definer set search_path = '' as $$
  update public.user_achievements set seen_at = now()
   where user_id = auth.uid() and seen_at is null and achievement_id = any (p_ids);
$$;

-- Destaques do perfil, na ordem enviada (até 3)
create or replace function public.pin_achievements(p_ids text[])
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_eu uuid := auth.uid();
begin
  if v_eu is null then raise exception 'sem_acesso'; end if;
  if cardinality(coalesce(p_ids, '{}')) > 3 then raise exception 'limite_destaques'; end if;
  update public.user_achievements set pin = null where user_id = v_eu and pin is not null;
  update public.user_achievements u set pin = x.ord
    from (select i.id, min(i.ord)::smallint as ord from unnest(p_ids) with ordinality as i(id, ord) group by i.id) x
   where u.user_id = v_eu and u.achievement_id = x.id;
end;
$$;

-- Conquistas de outra pessoa (mesma regra dos favoritos). Não mostra moedas.
-- Secreta que eu ainda não liberei aparece sem nome, para não estragar a surpresa.
create or replace function public.person_achievements(p_user uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'total', (select count(*) from public.achievements a where a.active),
    'achievements', coalesce((
      select jsonb_agg(
        case when a.secret and p_user <> auth.uid()
              and not exists (select 1 from public.user_achievements m where m.user_id = auth.uid() and m.achievement_id = a.id)
          then jsonb_build_object('id', a.id, 'secret', true, 'unlocked_at', u.unlocked_at, 'pin', u.pin)
          else jsonb_build_object('id', a.id, 'secret', a.secret, 'icon', a.icon, 'name_pt', a.name_pt, 'name_en', a.name_en,
                 'description_pt', a.description_pt, 'description_en', a.description_en, 'unlocked_at', u.unlocked_at, 'pin', u.pin)
        end order by u.unlocked_at desc, a.position desc, a.id)
        from public.user_achievements u join public.achievements a on a.id = u.achievement_id
       where u.user_id = p_user), '[]'::jsonb)
  )
  where private.can_see_favorites(p_user);
$$;

-- ---------------------------------------------------------------
-- "Baixar meus dados": igual ao 037, mais as conquistas e o extrato de moedas
-- ---------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'gerado_em', now(),
    'perfil', (select to_jsonb(p) - 'role' from public.profiles p where p.id = auth.uid()),
    'dados_privados', (select jsonb_build_object('nascimento', pp.birth_date, 'email_responsavel', pp.guardian_email,
                                                 'autorizacao_responsavel', pp.guardian_consent_at,
                                                 'versao_termos', pp.terms_version, 'aceite_termos', pp.terms_accepted_at)
                         from public.profile_private pp where pp.id = auth.uid()),
    'email', (select u.email from auth.users u where u.id = auth.uid()),
    'registros', coalesce((select jsonb_agg(jsonb_build_object(
                    'jogo', g.name, 'igdb_id', l.game_id, 'status', l.status, 'plataforma', l.platform, 'nota', l.rating,
                    'horas', l.hours_played, 'horas_por_plataforma', l.platform_hours, 'review', l.review, 'spoiler', l.has_spoilers, 'visibilidade', l.visibility,
                    'inicio', l.started_at, 'fim', l.finished_at, 'precisao_do_fim', l.finished_precision, 'capa_escolhida', l.custom_cover, 'criado', l.created_at, 'atualizado', l.updated_at)
                    order by l.updated_at desc)
                  from public.logs l join public.games g on g.igdb_id = l.game_id where l.user_id = auth.uid()), '[]'::jsonb),
    'favoritos', coalesce((select jsonb_agg(jsonb_build_object('posicao', f.position, 'jogo', g.name) order by f.position)
                  from public.favorites f join public.games g on g.igdb_id = f.game_id where f.user_id = auth.uid()), '[]'::jsonb),
    'amigos', coalesce((select jsonb_agg(p.username)
                  from public.friendships f
                  join public.profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
                 where f.status = 'accepted' and (f.requester = auth.uid() or f.addressee = auth.uid())), '[]'::jsonb),
    'grupos', coalesce((select jsonb_agg(jsonb_build_object('grupo', gr.name, 'situacao', m.status))
                  from public.group_members m join public.groups gr on gr.id = m.group_id where m.user_id = auth.uid()), '[]'::jsonb),
    'comentarios', coalesce((select jsonb_agg(jsonb_build_object('texto', c.body, 'spoiler', c.has_spoilers, 'em', c.created_at) order by c.id)
                  from public.event_comments c where c.user_id = auth.uid()), '[]'::jsonb),
    'comunidades', coalesce((select jsonb_agg(jsonb_build_object('comunidade', c.name, 'papel', m.role))
                  from public.community_members m join public.communities c on c.id = m.community_id where m.user_id = auth.uid()), '[]'::jsonb),
    'topicos', coalesce((select jsonb_agg(jsonb_build_object('titulo', p.title, 'texto', p.body, 'em', p.created_at) order by p.id)
                  from public.community_posts p where p.user_id = auth.uid()), '[]'::jsonb),
    'respostas', coalesce((select jsonb_agg(jsonb_build_object('texto', r.body, 'em', r.created_at) order by r.id)
                  from public.community_replies r where r.user_id = auth.uid()), '[]'::jsonb),
    'horas_por_semana', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'semana', w.week_start,
                    'horas_no_comeco', w.hours_start, 'horas_no_fim', w.hours_end) order by w.week_start desc, g.name)
                  from public.weekly_hours w join public.games g on g.igdb_id = w.game_id where w.user_id = auth.uid()), '[]'::jsonb),
    'historico_de_horas', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'mudanca', h.delta, 'em', h.changed_at) order by h.id)
                  from public.hours_history h join public.games g on g.igdb_id = h.game_id where h.user_id = auth.uid()), '[]'::jsonb),
    'semanas_respondidas', coalesce((select jsonb_agg(jsonb_build_object('semana', w.week_start, 'resposta', w.status) order by w.week_start desc)
                  from public.weekly_checkins w where w.user_id = auth.uid()), '[]'::jsonb),
    'jogos_recusados', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'em', s.passed_at) order by s.passed_at desc)
                  from public.suggestion_passes s join public.games g on g.igdb_id = s.game_id where s.user_id = auth.uid()), '[]'::jsonb),
    'jogos_sugeridos', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'em', s.seen_at) order by s.seen_at desc)
                  from public.suggestion_seen s join public.games g on g.igdb_id = s.game_id where s.user_id = auth.uid()), '[]'::jsonb),
    'reacoes', coalesce((select jsonb_agg(jsonb_build_object('reacao', x.kind, 'atividade_de', p.username, 'jogo', g.name, 'em', x.created_at) order by x.created_at desc)
                  from public.event_reactions x
                  join public.events e on e.id = x.event_id
                  left join public.profiles p on p.id = e.user_id
                  left join public.games g on g.igdb_id = e.game_id where x.user_id = auth.uid()), '[]'::jsonb),
    'reviews_curtidas', coalesce((select jsonb_agg(jsonb_build_object('review_de', p.username, 'jogo', g.name, 'em', x.created_at) order by x.created_at desc)
                  from public.review_likes x
                  left join public.profiles p on p.id = x.owner_id
                  left join public.games g on g.igdb_id = x.game_id where x.user_id = auth.uid()), '[]'::jsonb),
    'topicos_curtidos', coalesce((select jsonb_agg(jsonb_build_object('topico', p.title, 'em', x.created_at) order by x.created_at desc)
                  from public.post_likes x join public.community_posts p on p.id = x.post_id where x.user_id = auth.uid()), '[]'::jsonb),
    'respostas_curtidas', coalesce((select jsonb_agg(jsonb_build_object('no_topico', p.title, 'em', x.created_at) order by x.created_at desc)
                  from public.reply_likes x
                  join public.community_replies r on r.id = x.reply_id
                  join public.community_posts p on p.id = r.post_id where x.user_id = auth.uid()), '[]'::jsonb),
    'pessoas_bloqueadas', coalesce((select jsonb_agg(jsonb_build_object('pessoa', p.username, 'em', b.created_at) order by b.created_at desc)
                  from public.blocks b join public.profiles p on p.id = b.blocked where b.blocker = auth.uid()), '[]'::jsonb),
    'marcacoes', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'quem_marcou', a.username, 'pessoa_marcada', b.username,
                    'situacao', t.status, 'em', t.created_at) order by t.created_at desc)
                  from public.play_tags t
                  join public.games g on g.igdb_id = t.game_id
                  join public.profiles a on a.id = t.tagger
                  join public.profiles b on b.id = t.tagged
                 where (t.tagger = auth.uid() and t.status <> 'declined') or t.tagged = auth.uid()), '[]'::jsonb),
    'listas', coalesce((select jsonb_agg(jsonb_build_object('nome', x.name, 'descricao', x.description, 'visibilidade', x.visibility,
                    'numerada', x.numbered, 'criada', x.created_at, 'atualizada', x.updated_at,
                    'jogos', coalesce((select jsonb_agg(g.name order by i.position)
                                from public.list_items i join public.games g on g.igdb_id = i.game_id where i.list_id = x.id), '[]'::jsonb))
                    order by x.created_at)
                  from public.lists x where x.user_id = auth.uid()), '[]'::jsonb),
    'listas_curtidas', coalesce((select jsonb_agg(jsonb_build_object('lista', x.name, 'lista_de', p.username, 'em', k.created_at) order by k.created_at desc)
                  from public.list_likes k
                  join public.lists x on x.id = k.list_id
                  join public.profiles p on p.id = x.user_id where k.user_id = auth.uid()), '[]'::jsonb),
    'empresas_seguidas', coalesce((select jsonb_agg(jsonb_build_object('empresa', c.name, 'desde', f.created_at) order by f.created_at)
                  from public.company_follows f join public.companies c on c.igdb_id = f.company_id where f.user_id = auth.uid()), '[]'::jsonb),
    'indicacoes', coalesce((select jsonb_agg(jsonb_build_object('jogo', g.name, 'de', a.username, 'para', b.username, 'grupo', gr.name,
                    'mensagem', x.message, 'em', x.created_at) order by x.created_at desc)
                  from public.game_shares x
                  join public.games g on g.igdb_id = x.game_id
                  join public.profiles a on a.id = x.sender_id
                  left join public.profiles b on b.id = x.recipient_id
                  left join public.groups gr on gr.id = x.group_id
                 where x.sender_id = auth.uid() or x.recipient_id = auth.uid()), '[]'::jsonb),
    'conquistas', coalesce((select jsonb_agg(jsonb_build_object('conquista', a.name_pt, 'em', u.unlocked_at, 'destaque', u.pin) order by u.unlocked_at, a.id)
                  from public.user_achievements u join public.achievements a on a.id = u.achievement_id where u.user_id = auth.uid()), '[]'::jsonb),
    'moedas', coalesce((select jsonb_agg(jsonb_build_object('quantidade', c.amount, 'motivo', c.kind, 'referencia', c.ref, 'em', c.created_at) order by c.id)
                  from public.coin_entries c where c.user_id = auth.uid()), '[]'::jsonb),
    'preferencias_de_avisos', (select to_jsonb(n) - 'user_id' from public.notification_prefs n where n.user_id = auth.uid())
  )
  where auth.uid() is not null;
$$;

-- ---------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------
revoke all on function private.semana_atual(), private.achievement_values(uuid), private.award_achievements(uuid)
  from public, anon, authenticated;
revoke all on function public.my_achievements(), public.see_achievements(text[]), public.pin_achievements(text[]),
  public.person_achievements(uuid), public.export_my_data() from public, anon;
grant execute on function public.my_achievements(), public.see_achievements(text[]), public.pin_achievements(text[]),
  public.person_achievements(uuid), public.export_my_data() to authenticated;

-- ---------------------------------------------------------------
-- Conferência: libera as conquistas de uma pessoa, confere e desfaz tudo no final. Nada fica salvo.
-- ---------------------------------------------------------------
do $$
declare
  v_a uuid;
  v_r jsonb;
  v_r2 jsonb;
  v_ids text[];
begin
  select l.user_id into v_a from public.logs l join public.profiles p on p.id = l.user_id
   where l.status <> 'wishlist' and p.suspended_at is null
   group by l.user_id order by count(*) desc limit 1;
  if v_a is null then return; end if;

  begin
    perform set_config('request.jwt.claim.sub', v_a::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    v_r := public.my_achievements();
    select array_agg(x ->> 'id') into v_ids from jsonb_array_elements(v_r -> 'achievements') x where x ->> 'unlocked_at' is not null;
    if coalesce(cardinality(v_ids), 0) < 1 then raise exception 'conferencia 1'; end if;
    if (v_r ->> 'coins')::integer <> (select sum(amount) from public.coin_entries where user_id = v_a) then raise exception 'conferencia 2'; end if;

    -- Chamar de novo não paga de novo
    v_r2 := public.my_achievements();
    if v_r2 ->> 'coins' <> v_r ->> 'coins' then raise exception 'conferencia 3'; end if;

    perform public.pin_achievements(v_ids[1:3]);
    perform public.pin_achievements(v_ids[1:1]);
    if (select count(*) from public.user_achievements where user_id = v_a and pin is not null) <> 1 then raise exception 'conferencia 4'; end if;

    perform public.see_achievements(v_ids);
    if exists (select 1 from jsonb_array_elements(public.my_achievements() -> 'achievements') x where (x ->> 'new')::boolean) then
      raise exception 'conferencia 5';
    end if;
    if jsonb_array_length(public.person_achievements(v_a) -> 'achievements') <> cardinality(v_ids) then raise exception 'conferencia 6'; end if;
    if jsonb_array_length(public.export_my_data() -> 'conquistas') <> cardinality(v_ids) then raise exception 'conferencia 7'; end if;
    raise exception 'desfazer_teste';
  exception when others then
    if sqlerrm <> 'desfazer_teste' then raise; end if;
  end;
end;
$$;

notify pgrst, 'reload schema';

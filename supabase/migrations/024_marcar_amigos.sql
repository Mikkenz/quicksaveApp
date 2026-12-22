-- Quicksave App · 024_marcar_amigos.sql
-- Versão 0.4.0: marcar amigos num jogo ("Jogando com") e ver os amigos que estão jogando.
--   play_tags        quem marcou quem, em qual jogo, e a resposta
--   tag_friends      marca e desmarca amigos num jogo
--   respond_play_tag confirma ou recusa uma marcação
--   play_companions  as marcações de um jogo, para a própria pessoa
--   friends_playing  amigos com o jogo em "Jogando"
-- O nome só aparece para os outros depois de confirmado, e só para quem pode ver aquele perfil.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 023. Pode rodar de novo sem problema.

create table if not exists public.play_tags (
  tagger uuid not null references public.profiles (id) on delete cascade,
  tagged uuid not null references public.profiles (id) on delete cascade,
  game_id integer not null references public.games (igdb_id) on delete cascade,
  -- pending: esperando; accepted: confirmada; declined: a pessoa marcada recusou ou saiu; cancelled: quem marcou tirou
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  notified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (tagger, game_id, tagged),
  check (tagger <> tagged)
);
create index if not exists play_tags_tagged_idx on public.play_tags (tagged, game_id);

-- Fechada: o app só usa pelas funções abaixo
alter table public.play_tags enable row level security;
revoke all on public.play_tags from anon, authenticated;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'friend_request', 'friend_accepted', 'group_invite', 'reaction', 'comment', 'review_like', 'group_activity',
  'post_reply', 'mod_action', 'report', 'rewind', 'play_tag', 'play_tag_accepted'
));

-- ---------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------

-- Com quem p_owner joga p_game: só marcações confirmadas de pessoas que quem está logado pode ver
create or replace function private.play_companions(p_owner uuid, p_game integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username) order by p.username), '[]'::jsonb)
    from public.profiles p
   where p.id in (
           select case when t.tagger = p_owner then t.tagged else t.tagger end
             from public.play_tags t
            where t.game_id = p_game and t.status = 'accepted' and (t.tagger = p_owner or t.tagged = p_owner))
     and private.can_see_profile(p.id)
     and not private.blocked_between(auth.uid(), p.id);
$$;

create or replace function private.accept_play_tag(p_tagger uuid, p_tagged uuid, p_game integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.play_tags set status = 'accepted'
   where tagger = p_tagger and tagged = p_tagged and game_id = p_game and status = 'pending';
  if found then
    insert into public.notifications (user_id, actor_id, type, game_id)
    values (p_tagger, p_tagged, 'play_tag_accepted', p_game);
  end if;
end;
$$;

revoke all on function private.play_companions(uuid, integer), private.accept_play_tag(uuid, uuid, integer)
  from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Marcar e desmarcar
-- ---------------------------------------------------------------
create or replace function public.tag_friends(p_game integer, p_add uuid[] default '{}', p_remove uuid[] default '{}')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_status text;
  v_notificado timestamptz;
  v_aviso bigint;
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;

  -- Tirar: a pessoa marcada que sai não pode ser marcada de novo por quem a marcou
  update public.play_tags set status = 'cancelled'
   where tagger = v_uid and tagged = any (p_remove) and game_id = p_game and status in ('pending', 'accepted');
  update public.play_tags set status = 'declined'
   where tagged = v_uid and tagger = any (p_remove) and game_id = p_game and status = 'accepted';
  delete from public.notifications
   where type = 'play_tag' and game_id = p_game
     and ((actor_id = v_uid and user_id = any (p_remove))
       or (user_id = v_uid and actor_id = any (p_remove)
           and exists (select 1 from public.play_tags t
                        where t.tagger = actor_id and t.tagged = v_uid and t.game_id = p_game and t.status = 'declined')));

  if coalesce(cardinality(p_add), 0) = 0 then return; end if;
  if cardinality(p_add) > 20 then raise exception 'limite_marcados'; end if;
  if private.is_suspended(v_uid) then raise exception 'conta_suspensa'; end if;
  if private.needs_guardian(v_uid) then raise exception 'precisa_responsavel'; end if;
  if not exists (select 1 from public.logs l where l.user_id = v_uid and l.game_id = p_game and l.status <> 'wishlist') then
    raise exception 'sem_registro';
  end if;

  foreach v_id in array p_add loop
    continue when v_id is null or v_id = v_uid
      or not private.are_friends(v_uid, v_id) or private.needs_guardian(v_id);

    -- A outra pessoa já tinha marcado: os dois disseram que sim
    if exists (select 1 from public.play_tags t
                where t.tagger = v_id and t.tagged = v_uid and t.game_id = p_game and t.status = 'pending') then
      perform private.accept_play_tag(v_id, v_uid, p_game);
      continue;
    end if;
    continue when exists (select 1 from public.play_tags t
                           where t.tagger = v_id and t.tagged = v_uid and t.game_id = p_game and t.status = 'accepted');

    v_status := null;
    v_notificado := null;
    select t.status, t.notified_at into v_status, v_notificado
      from public.play_tags t where t.tagger = v_uid and t.tagged = v_id and t.game_id = p_game;
    continue when v_status in ('pending', 'accepted', 'declined');

    if (select count(*) from public.play_tags t
         where t.game_id = p_game
           and ((t.tagger = v_uid and t.status in ('pending', 'accepted'))
             or (t.tagged = v_uid and t.status = 'accepted'))) >= 8 then
      raise exception 'limite_marcados';
    end if;
    if (select count(*) from public.play_tags t
         where t.tagger = v_uid and t.notified_at > now() - interval '1 day') >= 40 then
      raise exception 'limite_marcacoes_dia';
    end if;

    insert into public.play_tags (tagger, tagged, game_id) values (v_uid, v_id, p_game)
    on conflict (tagger, game_id, tagged) do update set
      status = 'pending',
      created_at = now(),
      notified_at = case when public.play_tags.notified_at > now() - interval '1 day'
                         then public.play_tags.notified_at else now() end;

    insert into public.notifications (user_id, actor_id, type, game_id)
    values (v_id, v_uid, 'play_tag', p_game) returning id into v_aviso;
    -- Tirar e marcar de novo no mesmo dia: aparece no sino, sem tocar o celular outra vez
    if v_notificado > now() - interval '1 day' then
      delete from public.push_outbox where notification_id = v_aviso;
    end if;
  end loop;
end;
$$;

create or replace function public.respond_play_tag(p_game integer, p_user uuid, p_accept boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  if not exists (select 1 from public.play_tags
                  where tagger = p_user and tagged = v_uid and game_id = p_game and status = 'pending') then
    raise exception 'marcacao_nao_encontrada';
  end if;
  if p_accept then
    if private.is_suspended(v_uid) then raise exception 'conta_suspensa'; end if;
    if private.needs_guardian(v_uid) then raise exception 'precisa_responsavel'; end if;
    perform private.accept_play_tag(p_user, v_uid, p_game);
  else
    update public.play_tags set status = 'declined'
     where tagger = p_user and tagged = v_uid and game_id = p_game;
    delete from public.notifications
     where user_id = v_uid and actor_id = p_user and type = 'play_tag' and game_id = p_game;
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- Leitura
-- ---------------------------------------------------------------

-- state: accepted, received (falta você responder), sent (esperando a pessoa) ou declined (não dá para marcar de novo)
create or replace function public.play_companions(p_game integer)
returns table (id uuid, username text, display_name text, avatar_url text, state text)
language sql stable security definer set search_path = '' as $$
  select distinct on (p.id) p.id, p.username, p.display_name, p.avatar_url, x.state
    from (
      select case when t.tagger = auth.uid() then t.tagged else t.tagger end as pessoa,
             case when t.status = 'accepted' then 'accepted'
                  when t.status = 'pending' and t.tagged = auth.uid() then 'received'
                  when t.status = 'pending' then 'sent'
                  else 'declined' end as state,
             case when t.status = 'accepted' then 1
                  when t.status = 'pending' and t.tagged = auth.uid() then 2
                  when t.status = 'pending' then 3
                  else 4 end as ordem
        from public.play_tags t
       where t.game_id = p_game
         and ((t.tagger = auth.uid() and t.status <> 'cancelled')
           or (t.tagged = auth.uid() and t.status in ('pending', 'accepted')))
    ) x
    join public.profiles p on p.id = x.pessoa
   order by p.id, x.ordem;
$$;

create or replace function public.friends_playing(p_game integer)
returns table (id uuid, username text, display_name text, avatar_url text, platform text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.avatar_url, l.platform
    from public.friendships f
    join public.profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
    join public.logs l on l.user_id = p.id and l.game_id = p_game and l.status = 'playing'
   where f.status = 'accepted' and (f.requester = auth.uid() or f.addressee = auth.uid())
     and private.can_see_log(l.user_id, l.visibility)
   order by l.updated_at desc
   limit 30;
$$;

-- ---------------------------------------------------------------
-- Limpeza automática
-- ---------------------------------------------------------------

-- Acabou a amizade (ou houve bloqueio, que também desfaz a amizade): as marcações entre os dois somem
create or replace function public.friendships_clear_tags()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.play_tags
   where (tagger = old.requester and tagged = old.addressee) or (tagger = old.addressee and tagged = old.requester);
  delete from public.notifications
   where type in ('play_tag', 'play_tag_accepted')
     and ((user_id = old.requester and actor_id = old.addressee) or (user_id = old.addressee and actor_id = old.requester));
  return null;
end;
$$;
drop trigger if exists friendships_clear_tags on public.friendships;
create trigger friendships_clear_tags after delete on public.friendships
  for each row execute function public.friendships_clear_tags();

-- Apagou o registro ou voltou para "Quero jogar": sai das marcações daquele jogo.
-- O que a pessoa ainda não respondeu continua esperando a resposta dela.
create or replace function public.logs_clear_tags()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications n using public.play_tags t
   where n.type = 'play_tag' and n.game_id = old.game_id
     and t.game_id = old.game_id and n.actor_id = t.tagger and n.user_id = t.tagged
     and ((t.tagger = old.user_id and t.status in ('pending', 'accepted'))
       or (t.tagged = old.user_id and t.status = 'accepted'));
  update public.play_tags set status = 'cancelled'
   where game_id = old.game_id
     and ((tagger = old.user_id and status in ('pending', 'accepted'))
       or (tagged = old.user_id and status = 'accepted'));
  return null;
end;
$$;
drop trigger if exists logs_clear_tags_delete on public.logs;
create trigger logs_clear_tags_delete after delete on public.logs
  for each row execute function public.logs_clear_tags();
drop trigger if exists logs_clear_tags_update on public.logs;
create trigger logs_clear_tags_update after update of status on public.logs
  for each row when (new.status = 'wishlist' and old.status <> 'wishlist')
  execute function public.logs_clear_tags();

revoke all on function public.friendships_clear_tags(), public.logs_clear_tags() from public, anon, authenticated;

revoke all on function public.tag_friends(integer, uuid[], uuid[]), public.respond_play_tag(integer, uuid, boolean),
  public.play_companions(integer), public.friends_playing(integer) from public, anon;
grant execute on function public.tag_friends(integer, uuid[], uuid[]), public.respond_play_tag(integer, uuid, boolean),
  public.play_companions(integer), public.friends_playing(integer) to authenticated;

-- ---------------------------------------------------------------
-- Sino: mesma função do 006, com a situação da marcação e se a pessoa já registrou o jogo
-- ---------------------------------------------------------------
drop function if exists public.my_notifications(integer);

create or replace function public.my_notifications(p_limit integer default 50)
returns table (
  id bigint, type text, created_at timestamptz, read boolean,
  actor_username text, actor_avatar_url text,
  event_id bigint, event_type text, group_id uuid, group_name text, game_id integer, game_name text,
  post_id bigint, post_title text, community_slug text, community_name text,
  actor_id uuid, tag_status text, has_log boolean
)
language sql stable security definer set search_path = '' as $$
  select n.id, n.type, n.created_at, n.read_at is not null,
         a.username, a.avatar_url,
         n.event_id, e.type, n.group_id, gr.name, n.game_id, g.name,
         n.post_id, cp.title, c.slug, c.name,
         n.actor_id,
         case when n.type = 'play_tag' then (
           select t.status from public.play_tags t
            where t.tagger = n.actor_id and t.tagged = n.user_id and t.game_id = n.game_id) end,
         n.type = 'play_tag' and exists (
           select 1 from public.logs l
            where l.user_id = n.user_id and l.game_id = n.game_id and l.status <> 'wishlist')
    from public.notifications n
    left join public.profiles a on a.id = n.actor_id
    left join public.events e on e.id = n.event_id
    left join public.groups gr on gr.id = n.group_id
    left join public.games g on g.igdb_id = n.game_id
    left join public.community_posts cp on cp.id = n.post_id
    left join public.communities c on c.id = n.community_id
   where n.user_id = auth.uid()
     and (n.actor_id is null or not private.blocked_between(auth.uid(), n.actor_id))
   order by n.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

revoke all on function public.my_notifications(integer) from public, anon;
grant execute on function public.my_notifications(integer) to authenticated;

-- ---------------------------------------------------------------
-- Feed: mesma função do 016, com uma coluna a mais no fim (com quem a pessoa joga)
-- ---------------------------------------------------------------
drop function if exists public.activity_feed(text, uuid, bigint, integer, bigint, uuid);

create or replace function public.activity_feed(
  p_scope text,                 -- 'friends', 'group', 'user' ou 'event'
  p_group uuid default null,
  p_before bigint default null, -- para carregar mais: id da última atividade mostrada
  p_limit integer default 20,
  p_event bigint default null,
  p_user uuid default null
)
returns table (
  event_id bigint, created_at timestamptz, type text,
  user_id uuid, username text, display_name text, avatar_url text,
  game_id integer, game_name text, cover_image_id text,
  rating smallint, platform text, hours_played integer, review text, has_spoilers boolean,
  reactions jsonb, my_reaction text, comments integer,
  custom_cover text,
  details jsonb,
  companions jsonb
)
language sql stable security definer set search_path = '' as $$
  select e.id, e.created_at, e.type,
         p.id, p.username, p.display_name, p.avatar_url,
         g.igdb_id, g.name, g.cover_image_id,
         e.rating, e.platform,
         case when e.type in ('finished', 'dropped') then l.hours_played end,
         case when e.with_review then l.review end,
         l.has_spoilers,
         (select coalesce(jsonb_object_agg(x.kind, x.n), '{}'::jsonb)
            from (select r.kind, count(*) as n from public.event_reactions r where r.event_id = e.id group by r.kind) x),
         (select r.kind from public.event_reactions r where r.event_id = e.id and r.user_id = auth.uid()),
         (select count(*) from public.event_comments c where c.event_id = e.id)::integer,
         l.custom_cover,
         e.details,
         case when e.type not in ('wishlisted', 'week') then private.play_companions(e.user_id, e.game_id) end
    from public.events e
    join public.profiles p on p.id = e.user_id
    join public.games g on g.igdb_id = e.game_id
    join public.logs l on l.user_id = e.user_id and l.game_id = e.game_id
   where auth.uid() is not null
     and not private.blocked_between(auth.uid(), e.user_id)
     and (p_before is null or e.id < p_before)
     and case p_scope
       when 'friends' then e.user_id in (
         select case when f.requester = auth.uid() then f.addressee else f.requester end
           from public.friendships f
          where f.status = 'accepted' and (f.requester = auth.uid() or f.addressee = auth.uid()))
       when 'group' then
         exists (select 1 from public.group_members eu
                  where eu.group_id = p_group and eu.user_id = auth.uid() and eu.status = 'member')
         and e.user_id in (select m.user_id from public.group_members m where m.group_id = p_group and m.status = 'member')
       when 'user' then e.user_id = p_user and private.can_see_log(e.user_id, e.visibility)
       when 'event' then e.id = p_event and private.can_see_log(e.user_id, e.visibility)
       else false
     end
   order by e.id desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

revoke all on function public.activity_feed(text, uuid, bigint, integer, bigint, uuid) from public, anon;
grant execute on function public.activity_feed(text, uuid, bigint, integer, bigint, uuid) to authenticated;

-- ---------------------------------------------------------------
-- "Gerar arquivo": mesma função do 023, com as marcações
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
                    'horas', l.hours_played, 'review', l.review, 'spoiler', l.has_spoilers, 'visibilidade', l.visibility,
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
    'preferencias_de_avisos', (select to_jsonb(n) - 'user_id' from public.notification_prefs n where n.user_id = auth.uid())
  )
  where auth.uid() is not null;
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

notify pgrst, 'reload schema';

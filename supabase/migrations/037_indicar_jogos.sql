-- Quicksave App · 037_indicar_jogos.sql
-- Enviar um jogo para amigos e grupos, com uma mensagem opcional.
--   game_shares   uma linha por pessoa ou grupo que recebeu
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 036 e ANTES de publicar a função "push".
-- Pode rodar de novo sem problema.

create table if not exists public.game_shares (
  id bigint generated always as identity primary key,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid references public.profiles (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  game_id integer not null references public.games (igdb_id) on delete cascade,
  message text check (char_length(message) between 1 and 140),
  hidden_at timestamptz,                       -- texto escondido por denúncias
  created_at timestamptz not null default now(),
  check ((recipient_id is null) <> (group_id is null))
);
create index if not exists game_shares_sender_idx on public.game_shares (sender_id, created_at desc);
create index if not exists game_shares_recipient_idx on public.game_shares (recipient_id) where recipient_id is not null;
create index if not exists game_shares_group_idx on public.game_shares (group_id, id desc) where group_id is not null;
alter table public.game_shares enable row level security;
revoke all on public.game_shares from anon, authenticated;
-- A função "push" lê a mensagem para escrever o aviso
grant select on public.game_shares to service_role;

alter table public.notifications add column if not exists share_id bigint references public.game_shares (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'friend_request', 'friend_accepted', 'group_invite', 'reaction', 'comment', 'review_like', 'group_activity',
  'post_reply', 'mod_action', 'report', 'rewind', 'play_tag', 'play_tag_accepted', 'reply_reply', 'mention',
  'company_release', 'wishlist_release', 'game_share'
));

-- ---------------------------------------------------------------
-- Enviar
-- ---------------------------------------------------------------
create or replace function private.is_member(p_group uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = p_user and m.status = 'member');
$$;

-- Quem recebeu, quem é do grupo e quem enviou
create or replace function private.can_see_share(p_id bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.game_shares s
     where s.id = p_id
       and (s.sender_id = auth.uid() or s.recipient_id = auth.uid() or private.is_member(s.group_id, auth.uid())));
$$;

-- Devolve para quantos (pessoas e grupos) foi enviado. O mesmo jogo não vai duas vezes para o mesmo lugar em 24 h.
create or replace function public.share_game(p_game integer, p_friends uuid[], p_groups uuid[], p_message text default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := nullif(btrim(coalesce(p_message, '')), '');
  v_adulto boolean;
  v_id uuid;
  v_share bigint;
  v_total integer := 0;
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  if private.is_suspended(v_uid) then raise exception 'conta_suspensa'; end if;
  if private.needs_guardian(v_uid) then raise exception 'precisa_responsavel'; end if;
  if char_length(v_texto) > 140 then raise exception 'mensagem_longa'; end if;
  if coalesce(cardinality(p_friends), 0) + coalesce(cardinality(p_groups), 0) > 20 then raise exception 'limite_indicacoes_vez'; end if;
  if (select count(*) from public.game_shares s where s.sender_id = v_uid and s.created_at > now() - interval '1 day') >= 60 then
    raise exception 'limite_indicacoes_dia';
  end if;
  select g.adult into v_adulto from public.games g where g.igdb_id = p_game;
  if not found or (v_adulto and public.is_minor(v_uid)) then raise exception 'sem_acesso'; end if;

  for v_id in select distinct x from unnest(p_friends) x where x is not null loop
    continue when not private.are_friends(v_uid, v_id) or private.needs_guardian(v_id)
      or (v_adulto and public.is_minor(v_id))
      or exists (select 1 from public.game_shares s
                  where s.sender_id = v_uid and s.recipient_id = v_id and s.game_id = p_game and s.created_at > now() - interval '1 day');
    insert into public.game_shares (sender_id, recipient_id, game_id, message) values (v_uid, v_id, p_game, v_texto) returning id into v_share;
    insert into public.notifications (user_id, actor_id, type, game_id, share_id) values (v_id, v_uid, 'game_share', p_game, v_share);
    v_total := v_total + 1;
  end loop;

  for v_id in select distinct x from unnest(p_groups) x where x is not null loop
    continue when not private.is_member(v_id, v_uid)
      or exists (select 1 from public.game_shares s
                  where s.sender_id = v_uid and s.group_id = v_id and s.game_id = p_game and s.created_at > now() - interval '1 day');
    insert into public.game_shares (sender_id, group_id, game_id, message) values (v_uid, v_id, p_game, v_texto) returning id into v_share;
    -- Quem já recebeu este jogo da mesma pessoa hoje (direto ou por outro grupo) não é avisado de novo
    insert into public.notifications (user_id, actor_id, type, game_id, group_id, share_id)
    select m.user_id, v_uid, 'game_share', p_game, v_id, v_share
      from public.group_members m
     where m.group_id = v_id and m.status = 'member' and m.notify and m.user_id <> v_uid
       and not private.blocked_between(v_uid, m.user_id)
       and not private.needs_guardian(m.user_id)
       and not (v_adulto and public.is_minor(m.user_id))
       and not exists (select 1 from public.notifications n
                        where n.user_id = m.user_id and n.actor_id = v_uid and n.type = 'game_share' and n.game_id = p_game
                          and n.created_at > now() - interval '1 day');
    v_total := v_total + 1;
  end loop;

  if v_total = 0 then raise exception 'indicacao_nao_enviada'; end if;
  return v_total;
end;
$$;

-- Jogos indicados no grupo, do mais novo para o mais antigo
create or replace function public.group_shares(p_group uuid)
returns table (id bigint, created_at timestamptz, message text, username text, avatar_url text, mine boolean, can_delete boolean,
  game_id integer, game_name text, cover_image_id text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at, case when s.hidden_at is null then s.message end, p.username, p.avatar_url,
         s.sender_id = auth.uid(), s.sender_id = auth.uid() or gr.owner_id = auth.uid(),
         g.igdb_id, g.name, g.cover_image_id
    from public.game_shares s
    join public.groups gr on gr.id = s.group_id
    join public.profiles p on p.id = s.sender_id
    join public.games g on g.igdb_id = s.game_id
   where s.group_id = p_group
     and private.is_member(p_group, auth.uid())
     and not private.blocked_between(auth.uid(), s.sender_id)
     and not (g.adult and (select public.is_minor(auth.uid())))
   order by s.id desc
   limit 30;
$$;

-- Quem enviou ou quem é dono do grupo tira a indicação (e os avisos dela)
create or replace function public.delete_game_share(p_id bigint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.game_shares s
   where s.id = p_id
     and (s.sender_id = auth.uid()
          or exists (select 1 from public.groups g where g.id = s.group_id and g.owner_id = auth.uid()));
  if not found then raise exception 'sem_acesso'; end if;
end;
$$;

-- ---------------------------------------------------------------
-- Avisos: a mesma da 035, com a mensagem da indicação
-- ---------------------------------------------------------------
drop function if exists public.my_notifications(integer);
create or replace function public.my_notifications(p_limit integer default 50)
returns table (
  id bigint, type text, created_at timestamptz, read boolean,
  actor_username text, actor_avatar_url text,
  event_id bigint, event_type text, group_id uuid, group_name text, game_id integer, game_name text,
  post_id bigint, post_title text, community_slug text, community_name text,
  actor_id uuid, tag_status text, has_log boolean, reply_id bigint,
  company_id integer, company_name text, share_id bigint, share_message text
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
            where l.user_id = n.user_id and l.game_id = n.game_id and l.status <> 'wishlist'),
         n.reply_id,
         n.company_id, co.name,
         n.share_id, case when s.hidden_at is null then s.message end
    from public.notifications n
    left join public.profiles a on a.id = n.actor_id
    left join public.events e on e.id = n.event_id
    left join public.groups gr on gr.id = n.group_id
    left join public.games g on g.igdb_id = n.game_id
    left join public.community_posts cp on cp.id = n.post_id
    left join public.communities c on c.id = n.community_id
    left join public.companies co on co.igdb_id = n.company_id
    left join public.game_shares s on s.id = n.share_id
   where n.user_id = auth.uid()
     and (n.actor_id is null or not private.blocked_between(auth.uid(), n.actor_id))
   order by n.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

-- ---------------------------------------------------------------
-- Denúncias: as mesmas da 031, com a mensagem da indicação
-- ---------------------------------------------------------------
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('post', 'reply', 'community', 'comment', 'review', 'profile', 'list', 'share'));

create or replace function public.report_content(p_type text, p_target text, p_reason text, p_details text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_comm uuid;
  v_total integer;
  v_novo boolean;
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  if (select count(*) from public.reports where reporter_id = v_uid and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'limite_denuncias';
  end if;

  -- Descobre a comunidade (para mandar à moderação certa) e confere se o alvo existe
  if p_type = 'post' then
    select community_id into v_comm from public.community_posts where id = p_target::bigint;
  elsif p_type = 'reply' then
    select p.community_id into v_comm from public.community_replies r join public.community_posts p on p.id = r.post_id where r.id = p_target::bigint;
  elsif p_type = 'community' then
    select id into v_comm from public.communities where id = p_target::uuid;
  elsif p_type = 'comment' then
    if not exists (select 1 from public.event_comments where id = p_target::bigint) then raise exception 'alvo_nao_encontrado'; end if;
  elsif p_type = 'review' then
    if not exists (select 1 from public.logs where user_id = split_part(p_target, ':', 1)::uuid
                     and game_id = split_part(p_target, ':', 2)::integer and review is not null) then
      raise exception 'alvo_nao_encontrado';
    end if;
  elsif p_type = 'profile' then
    if not exists (select 1 from public.profiles where id = p_target::uuid) then raise exception 'alvo_nao_encontrado'; end if;
  elsif p_type = 'list' then
    if not private.can_see_list(p_target::uuid) then raise exception 'alvo_nao_encontrado'; end if;
  elsif p_type = 'share' then
    if not private.can_see_share(p_target::bigint) then raise exception 'alvo_nao_encontrado'; end if;
  else
    raise exception 'alvo_nao_encontrado';
  end if;
  if p_type in ('post', 'reply', 'community') and v_comm is null then raise exception 'alvo_nao_encontrado'; end if;

  insert into public.reports (reporter_id, target_type, target_id, community_id, reason, details)
  values (v_uid, p_type, p_target, case when p_type = 'community' then null else v_comm end, p_reason, nullif(btrim(coalesce(p_details, '')), ''))
  on conflict (reporter_id, target_type, target_id) do nothing;
  if not found then return; end if;

  select count(*) into v_total from public.reports where target_type = p_type and target_id = p_target and status = 'open';
  v_novo := v_total = 1;

  -- 3 denúncias de pessoas diferentes: esconde até a moderação analisar
  if v_total >= 3 then
    if p_type = 'post' then update public.community_posts set hidden_at = coalesce(hidden_at, now()) where id = p_target::bigint and removed_at is null;
    elsif p_type = 'reply' then update public.community_replies set hidden_at = coalesce(hidden_at, now()) where id = p_target::bigint and removed_at is null;
    elsif p_type = 'list' then update public.lists set hidden_at = coalesce(hidden_at, now()) where id = p_target::uuid;
    elsif p_type = 'share' then update public.game_shares set hidden_at = coalesce(hidden_at, now()) where id = p_target::bigint;
    end if;
  end if;

  -- Primeira denúncia: avisa quem analisa (moderação da comunidade ou admins)
  if v_novo then
    if p_type in ('post', 'reply') then
      insert into public.notifications (user_id, type, community_id)
      select m.user_id, 'report', v_comm from public.community_members m
       where m.community_id = v_comm and m.role in ('owner', 'mod') and m.user_id <> v_uid;
    else
      insert into public.notifications (user_id, type)
      select p.id, 'report' from public.profiles p where p.role = 'admin' and p.id <> v_uid;
    end if;
  end if;
end;
$$;

create or replace function private.reports_queue_rows(p_status text, p_todas boolean)
returns table (
  target_type text, target_id text, total integer, reasons text[], details text[], last_at timestamptz,
  community_slug text, community_name text, preview text, author_username text,
  post_id bigint, event_id bigint, game_id integer, profile_username text
)
language sql stable security definer set search_path = '' as $$
  with grupo as (
    select r.target_type, r.target_id, r.community_id,
           count(*)::integer as total,
           array_agg(distinct r.reason) as reasons,
           array_remove(array_agg(r.details order by r.created_at desc), null) as details,
           max(r.created_at) as last_at
      from public.reports r
     where r.status = coalesce(p_status, 'open')
       and (p_todas or (r.community_id is not null and private.can_moderate(r.community_id)))
     group by r.target_type, r.target_id, r.community_id
  )
  select g.target_type, g.target_id, g.total, g.reasons, g.details[1:5], g.last_at,
         c.slug, c.name,
         case g.target_type
           when 'post' then (select p.title || ' — ' || left(p.body, 200) from public.community_posts p where p.id = g.target_id::bigint)
           when 'reply' then (select left(r.body, 240) from public.community_replies r where r.id = g.target_id::bigint)
           when 'community' then (select x.name || ' — ' || coalesce(x.description, '') from public.communities x where x.id = g.target_id::uuid)
           when 'comment' then (select left(ec.body, 240) from public.event_comments ec where ec.id = g.target_id::bigint)
           when 'review' then (select left(l.review, 240) from public.logs l
                                where l.user_id = split_part(g.target_id, ':', 1)::uuid and l.game_id = split_part(g.target_id, ':', 2)::integer)
           when 'profile' then (select coalesce(pr.display_name, '') || ' ' || coalesce(pr.bio, '') from public.profiles pr where pr.id = g.target_id::uuid)
           when 'list' then (select x.name || coalesce(' — ' || x.description, '') from public.lists x where x.id = g.target_id::uuid)
           when 'share' then (select s.message from public.game_shares s where s.id = g.target_id::bigint)
         end,
         case g.target_type
           when 'post' then (select u.username from public.community_posts p join public.profiles u on u.id = p.user_id where p.id = g.target_id::bigint)
           when 'reply' then (select u.username from public.community_replies r join public.profiles u on u.id = r.user_id where r.id = g.target_id::bigint)
           when 'comment' then (select u.username from public.event_comments ec join public.profiles u on u.id = ec.user_id where ec.id = g.target_id::bigint)
           when 'review' then (select u.username from public.profiles u where u.id = split_part(g.target_id, ':', 1)::uuid)
           when 'profile' then (select u.username from public.profiles u where u.id = g.target_id::uuid)
           when 'community' then (select u.username from public.communities x join public.profiles u on u.id = x.owner_id where x.id = g.target_id::uuid)
           when 'list' then (select u.username from public.lists x join public.profiles u on u.id = x.user_id where x.id = g.target_id::uuid)
           when 'share' then (select u.username from public.game_shares s join public.profiles u on u.id = s.sender_id where s.id = g.target_id::bigint)
         end,
         case g.target_type
           when 'post' then g.target_id::bigint
           when 'reply' then (select r.post_id from public.community_replies r where r.id = g.target_id::bigint)
         end,
         case when g.target_type = 'comment' then (select ec.event_id from public.event_comments ec where ec.id = g.target_id::bigint) end,
         case g.target_type
           when 'review' then split_part(g.target_id, ':', 2)::integer
           when 'share' then (select s.game_id from public.game_shares s where s.id = g.target_id::bigint)
         end,
         case when g.target_type = 'profile' then (select u.username from public.profiles u where u.id = g.target_id::uuid) end
    from grupo g
    left join public.communities c on c.id = coalesce(g.community_id, case when g.target_type = 'community' then g.target_id::uuid end)
   order by g.total desc, g.last_at desc
   limit 100;
$$;

create or replace function private.resolve_report_core(p_type text, p_target text, p_action text, p_actor uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_autor uuid;
  v_post bigint;
  v_comm uuid;
begin
  if p_action not in ('dismiss', 'remove') then raise exception 'acao_invalida'; end if;

  if p_type = 'post' then
    select user_id, community_id into v_autor, v_comm from public.community_posts where id = p_target::bigint;
    if p_action = 'remove' then
      update public.community_posts set removed_at = now(), removed_by = p_actor, hidden_at = null where id = p_target::bigint;
      if v_autor is not null and v_autor is distinct from p_actor then
        insert into public.notifications (user_id, type, post_id, community_id) values (v_autor, 'mod_action', p_target::bigint, v_comm);
      end if;
    else
      update public.community_posts set removed_at = null, removed_by = null, hidden_at = null where id = p_target::bigint;
    end if;
  elsif p_type = 'reply' then
    select r.user_id, r.post_id, p.community_id into v_autor, v_post, v_comm
      from public.community_replies r join public.community_posts p on p.id = r.post_id where r.id = p_target::bigint;
    if p_action = 'remove' then
      update public.community_replies set removed_at = now(), removed_by = p_actor, hidden_at = null where id = p_target::bigint;
      if v_autor is not null and v_autor is distinct from p_actor then
        insert into public.notifications (user_id, type, post_id, community_id) values (v_autor, 'mod_action', v_post, v_comm);
      end if;
    else
      update public.community_replies set removed_at = null, removed_by = null, hidden_at = null where id = p_target::bigint;
    end if;
  elsif p_type = 'community' then
    update public.communities set hidden_at = case when p_action = 'remove' then now() else null end where id = p_target::uuid;
  elsif p_type = 'list' then
    update public.lists set hidden_at = case when p_action = 'remove' then now() else null end where id = p_target::uuid;
  elsif p_type = 'share' then
    -- A indicação do jogo fica; o que sai é o texto
    update public.game_shares set message = case when p_action = 'remove' then null else message end, hidden_at = null where id = p_target::bigint;
  elsif p_type = 'comment' and p_action = 'remove' then
    delete from public.event_comments where id = p_target::bigint;
  elsif p_type = 'review' and p_action = 'remove' then
    update public.logs set review = null, has_spoilers = false
     where user_id = split_part(p_target, ':', 1)::uuid and game_id = split_part(p_target, ':', 2)::integer;
  end if;
  -- perfil: a conta é tratada na tela de usuários (suspender/excluir)

  update public.reports
     set status = case when p_action = 'remove' then 'resolved' else 'dismissed' end,
         resolved_by = p_actor, resolved_at = now()
   where target_type = p_type and target_id = p_target and status = 'open';
end;
$$;

-- ---------------------------------------------------------------
-- "Gerar arquivo": a mesma da 035, com as indicações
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
    'preferencias_de_avisos', (select to_jsonb(n) - 'user_id' from public.notification_prefs n where n.user_id = auth.uid())
  )
  where auth.uid() is not null;
$$;

-- ---------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------
revoke all on function private.is_member(uuid, uuid), private.can_see_share(bigint),
  private.reports_queue_rows(text, boolean), private.resolve_report_core(text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.share_game(integer, uuid[], uuid[], text), public.group_shares(uuid), public.delete_game_share(bigint),
  public.my_notifications(integer), public.report_content(text, text, text, text), public.export_my_data() from public, anon;
grant execute on function public.share_game(integer, uuid[], uuid[], text), public.group_shares(uuid), public.delete_game_share(bigint),
  public.my_notifications(integer), public.report_content(text, text, text, text), public.export_my_data() to authenticated;

-- ---------------------------------------------------------------
-- Conferência: envia um jogo de teste entre dois amigos, confere e desfaz tudo no final. Nada fica salvo e ninguém é avisado.
-- ---------------------------------------------------------------
do $$
declare
  v_a uuid;
  v_b uuid;
  v_jogo integer;
  v_share bigint;
begin
  select f.requester, f.addressee into v_a, v_b from public.friendships f
   where f.status = 'accepted' and not private.needs_guardian(f.requester) and not private.needs_guardian(f.addressee)
     and not private.is_suspended(f.requester) and not private.is_suspended(f.addressee)
   limit 1;
  select g.igdb_id into v_jogo from public.games g
   where not g.adult and not exists (select 1 from public.game_shares s where s.sender_id = v_a and s.game_id = g.igdb_id)
   limit 1;
  if v_a is null or v_jogo is null then return; end if;

  begin
    perform set_config('request.jwt.claim.sub', v_a::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    if public.share_game(v_jogo, array[v_b, v_b], '{}', ' Teste ') <> 1 then raise exception 'conferencia 1'; end if;

    perform set_config('request.jwt.claim.sub', v_b::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_b, 'role', 'authenticated')::text, true);
    select n.share_id into v_share from public.my_notifications(1) n where n.type = 'game_share' and n.share_message = 'Teste' and n.game_id = v_jogo;
    if v_share is null then raise exception 'conferencia 2'; end if;
    perform public.report_content('share', v_share::text, 'outro', null);
    if not exists (select 1 from private.reports_queue_rows('open', true) q where q.target_type = 'share' and q.preview = 'Teste') then
      raise exception 'conferencia 3';
    end if;
    perform private.resolve_report_core('share', v_share::text, 'remove', null);
    if (select s.message from public.game_shares s where s.id = v_share) is not null then raise exception 'conferencia 4'; end if;
    if jsonb_array_length(public.export_my_data() -> 'indicacoes') < 1 then raise exception 'conferencia 5'; end if;
    raise exception 'desfazer_teste';
  exception when others then
    if sqlerrm <> 'desfazer_teste' then raise; end if;
  end;
end;
$$;

notify pgrst, 'reload schema';

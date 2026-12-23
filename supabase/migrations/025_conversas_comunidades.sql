-- Quicksave App · 025_conversas_comunidades.sql
-- Comunidades: responder uma mensagem direta (conversas ligadas, com um nível só) e marcar pessoas com @.
--   community_replies.parent_id   a mensagem que começou a conversa (vazio = a própria mensagem começa uma)
--   mentions                      quem foi marcado no texto (tópicos e respostas)
--   mention_people                sugestões enquanto a pessoa digita @
-- As respostas que já existem continuam como estão, cada uma como o começo de uma conversa.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 024. Pode rodar de novo sem problema.

alter table public.community_replies add column if not exists parent_id bigint references public.community_replies (id) on delete set null;
alter table public.community_replies add column if not exists mentions uuid[] not null default '{}';
alter table public.community_posts add column if not exists mentions uuid[] not null default '{}';
create index if not exists community_replies_parent_idx on public.community_replies (parent_id);

-- Avisos: resposta à sua mensagem e marcação com @
alter table public.notifications add column if not exists reply_id bigint references public.community_replies (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'friend_request', 'friend_accepted', 'group_invite', 'reaction', 'comment', 'review_like', 'group_activity',
  'post_reply', 'mod_action', 'report', 'rewind', 'play_tag', 'play_tag_accepted', 'reply_reply', 'mention'
));

-- ---------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------

-- Quem está logado pode marcar p_user? Precisa ser membro da comunidade, amigo ou já estar na conversa do tópico,
-- e poder responder (adulto, não banido, não suspenso). Bloqueios valem nos dois sentidos.
create or replace function private.can_mention(p_comm uuid, p_post bigint, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user <> auth.uid()
     and (private.community_role(p_comm, p_user) is not null
          or private.are_friends(auth.uid(), p_user)
          or exists (select 1 from public.community_posts p where p.id = p_post and p.user_id = p_user)
          or exists (select 1 from public.community_replies r where r.post_id = p_post and r.user_id = p_user and r.removed_at is null))
     and not public.is_minor(p_user)
     and not private.needs_guardian(p_user)
     and not private.is_banned(p_comm, p_user)
     and not private.is_suspended(p_user)
     and not private.blocked_between(auth.uid(), p_user);
$$;

-- As pessoas marcadas num texto: até 5, na ordem em que aparecem. E-mails (nome@site) não contam.
create or replace function private.mentions_in(p_text text, p_comm uuid, p_post bigint)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce((array_agg(x.id order by x.ord))[1:5], '{}')
    from (
      select p.id, min(m.ord) as ord
        from regexp_matches(coalesce(p_text, ''), '(?<![A-Za-z0-9_.@])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_])', 'g')
             with ordinality as m(achado, ord)
        join public.profiles p on p.username = lower(m.achado[1])
       where private.can_mention(p_comm, p_post, p.id)
       group by p.id
    ) x;
$$;

create or replace function private.mentions_json(p_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username)), '[]'::jsonb)
    from public.profiles p
   where p.id = any (p_ids) and not private.blocked_between(auth.uid(), p.id);
$$;

-- Avisa quem foi marcado. A mesma pessoa marcando de novo no mesmo tópico, em menos de 1 hora
-- e com o aviso anterior ainda não lido, não gera outro.
create or replace function private.notify_mention(p_user uuid, p_post bigint, p_comm uuid, p_reply bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.notifications n
                  where n.user_id = p_user and n.actor_id = auth.uid() and n.type = 'mention' and n.post_id = p_post
                    and n.read_at is null and n.created_at > now() - interval '1 hour') then
    insert into public.notifications (user_id, actor_id, type, post_id, community_id, reply_id)
    values (p_user, auth.uid(), 'mention', p_post, p_comm, p_reply);
  end if;
end;
$$;

revoke all on function private.can_mention(uuid, bigint, uuid), private.mentions_in(text, uuid, bigint),
  private.mentions_json(uuid[]), private.notify_mention(uuid, bigint, uuid, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Sugestões do @: quem está na conversa, depois amigos, depois membros
-- ---------------------------------------------------------------
create or replace function public.mention_people(p_community uuid, p_q text default '', p_post bigint default null)
returns table (id uuid, username text, display_name text, avatar_url text, is_member boolean)
language sql stable security definer set search_path = '' as $$
  with q as (select lower(btrim(coalesce(p_q, ''))) as t),
  conversa as (
    select x.user_id, max(x.quando) as quando
      from (
        select p.user_id, p.created_at as quando from public.community_posts p where p.id = p_post and p.community_id = p_community
        union all
        select r.user_id, r.created_at
          from public.community_replies r
          join public.community_posts p on p.id = r.post_id
         where r.post_id = p_post and p.community_id = p_community and r.removed_at is null
      ) x
     group by x.user_id
  ),
  amigos as (
    select case when f.requester = auth.uid() then f.addressee else f.requester end as user_id
      from public.friendships f
     where f.status = 'accepted' and (f.requester = auth.uid() or f.addressee = auth.uid())
  ),
  membros as (select m.user_id from public.community_members m where m.community_id = p_community)
  select u.id, u.username, u.display_name, u.avatar_url,
         exists (select 1 from membros m where m.user_id = u.id)
    from public.profiles u
    cross join q
    left join conversa c on c.user_id = u.id
   where private.can_post(p_community)
     and u.username is not null
     and u.id in (select user_id from conversa union select user_id from amigos union select user_id from membros)
     and (q.t = '' or starts_with(u.username, q.t) or position(' ' || q.t in ' ' || lower(coalesce(u.display_name, ''))) > 0)
     and private.can_mention(p_community, p_post, u.id)
   order by case when c.user_id is not null then 0 when u.id in (select user_id from amigos) then 1 else 2 end,
            c.quando desc nulls last, u.username
   limit 8;
$$;

revoke all on function public.mention_people(uuid, text, bigint) from public, anon;
grant execute on function public.mention_people(uuid, text, bigint) to authenticated;

-- ---------------------------------------------------------------
-- Tópicos: mesmas funções do 008, com as marcações
-- ---------------------------------------------------------------
create or replace function public.create_post(p_community uuid, p_kind text, p_title text, p_body text, p_games integer[], p_spoiler boolean default false)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id bigint;
  v_marcados uuid[];
  v_pessoa uuid;
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  if public.is_minor(v_uid) or private.needs_guardian(v_uid) then raise exception 'so_adultos'; end if;
  if private.is_banned(p_community, v_uid) then raise exception 'banido'; end if;
  if not private.can_post(p_community) then raise exception 'precisa_participar'; end if;
  if (select count(*) from public.community_posts where user_id = v_uid and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'limite_topicos';
  end if;
  v_marcados := private.mentions_in(p_body, p_community, null);
  insert into public.community_posts (community_id, user_id, kind, title, body, games, has_spoilers, mentions)
  values (p_community, v_uid, coalesce(p_kind, 'discussao'), btrim(p_title), btrim(coalesce(p_body, '')),
          (private.valid_games(p_games, 5))[1:5], coalesce(p_spoiler, false), v_marcados)
  returning id into v_id;
  foreach v_pessoa in array v_marcados loop
    perform private.notify_mention(v_pessoa, v_id, p_community, null);
  end loop;
  return v_id;
end;
$$;

create or replace function public.edit_post(p_id bigint, p_kind text, p_title text, p_body text, p_games integer[], p_spoiler boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_post public.community_posts%rowtype;
  v_marcados uuid[];
  v_pessoa uuid;
begin
  select * into v_post from public.community_posts where id = p_id and user_id = auth.uid() and removed_at is null;
  if not found then raise exception 'sem_acesso'; end if;
  -- Quem perdeu o acesso (banido, por exemplo) ainda corrige o texto, mas não marca ninguém
  v_marcados := case when private.can_post(v_post.community_id) then private.mentions_in(p_body, v_post.community_id, p_id) else '{}'::uuid[] end;
  update public.community_posts
     set kind = coalesce(p_kind, kind), title = btrim(p_title), body = btrim(coalesce(p_body, '')),
         games = (private.valid_games(p_games, 5))[1:5], has_spoilers = coalesce(p_spoiler, false), edited_at = now(),
         mentions = v_marcados
   where id = p_id;
  -- Só quem entrou agora no texto é avisado
  foreach v_pessoa in array v_marcados loop
    if not (v_pessoa = any (v_post.mentions)) then
      perform private.notify_mention(v_pessoa, p_id, v_post.community_id, null);
    end if;
  end loop;
end;
$$;

drop function if exists public.post_view(bigint);
create or replace function public.post_view(p_id bigint)
returns table (
  id bigint, community_id uuid, community_slug text, community_name text,
  kind text, title text, body text, games jsonb,
  user_id uuid, username text, avatar_url text,
  pinned boolean, locked boolean, removed boolean, removed_by_author boolean, hidden boolean,
  edited boolean, reply_count integer, like_count integer, liked boolean, created_at timestamptz,
  is_author boolean, can_moderate boolean, can_reply boolean, has_spoilers boolean, mentions jsonb
)
language sql stable security definer set search_path = '' as $$
  select p.id, c.id, c.slug, c.name,
         p.kind, p.title,
         case when (p.removed_at is null and p.hidden_at is null) or private.can_moderate(c.id) then p.body end,
         case when (p.removed_at is null and p.hidden_at is null) or private.can_moderate(c.id) then private.games_json(p.games) else '[]'::jsonb end,
         u.id, u.username, u.avatar_url,
         p.pinned, p.locked, p.removed_at is not null, p.removed_by = p.user_id, p.hidden_at is not null,
         p.edited_at is not null, p.reply_count, p.like_count,
         exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = auth.uid()),
         p.created_at,
         p.user_id = auth.uid(),
         private.can_moderate(c.id),
         private.can_post(c.id) and p.removed_at is null and p.hidden_at is null and (not p.locked or private.can_moderate(c.id)),
         p.has_spoilers,
         private.mentions_json(p.mentions)
    from public.community_posts p
    join public.communities c on c.id = p.community_id
    join public.profiles u on u.id = p.user_id
   where p.id = p_id
     and auth.uid() is not null
     and not private.needs_guardian(auth.uid())
     and (c.hidden_at is null or public.is_admin())
     and not private.blocked_between(auth.uid(), p.user_id)
     and ((p.removed_at is null and p.hidden_at is null) or private.can_moderate(c.id) or p.user_id = auth.uid());
$$;

-- ---------------------------------------------------------------
-- Respostas
-- ---------------------------------------------------------------
drop function if exists public.create_reply(bigint, text, integer[], boolean);
drop function if exists public.create_reply(bigint, text, integer[], boolean, bigint);
create or replace function public.create_reply(
  p_post bigint, p_body text, p_games integer[], p_spoiler boolean default false,
  p_reply_to bigint default null -- a mensagem respondida; vazio = começa uma conversa nova
)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_post public.community_posts%rowtype;
  v_alvo public.community_replies%rowtype;
  v_marcados uuid[];
  v_avisados uuid[] := '{}';
  v_pessoa uuid;
  v_id bigint;
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  select * into v_post from public.community_posts where id = p_post;
  if not found or v_post.removed_at is not null or v_post.hidden_at is not null then raise exception 'topico_nao_encontrado'; end if;
  if public.is_minor(v_uid) or private.needs_guardian(v_uid) then raise exception 'so_adultos'; end if;
  if private.is_banned(v_post.community_id, v_uid) then raise exception 'banido'; end if;
  if not private.can_post(v_post.community_id) then raise exception 'precisa_participar'; end if;
  if v_post.locked and not private.can_moderate(v_post.community_id) then raise exception 'topico_trancado'; end if;
  if (select count(*) from public.community_replies where user_id = v_uid and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'limite_respostas';
  end if;
  if p_reply_to is not null then
    select * into v_alvo from public.community_replies
     where id = p_reply_to and post_id = p_post and removed_at is null and hidden_at is null;
    if not found or private.blocked_between(v_uid, v_alvo.user_id) then raise exception 'resposta_nao_encontrada'; end if;
  end if;

  v_marcados := private.mentions_in(p_body, v_post.community_id, p_post);
  -- Um nível só: responder dentro de uma conversa continua a mesma conversa
  insert into public.community_replies (post_id, user_id, body, games, has_spoilers, parent_id, mentions)
  values (p_post, v_uid, btrim(p_body), (private.valid_games(p_games, 3))[1:3], coalesce(p_spoiler, false),
          coalesce(v_alvo.parent_id, v_alvo.id), v_marcados)
  returning id into v_id;
  update public.community_posts set reply_count = reply_count + 1, last_activity_at = now() where id = p_post;

  -- Um aviso por pessoa: resposta direta, depois marcação, depois "respondeu seu tópico"
  if v_alvo.id is not null and v_alvo.user_id <> v_uid then
    insert into public.notifications (user_id, actor_id, type, post_id, community_id, reply_id)
    values (v_alvo.user_id, v_uid, 'reply_reply', p_post, v_post.community_id, v_id);
    v_avisados := array_append(v_avisados, v_alvo.user_id);
  end if;
  foreach v_pessoa in array v_marcados loop
    if not (v_pessoa = any (v_avisados)) then
      perform private.notify_mention(v_pessoa, p_post, v_post.community_id, v_id);
      v_avisados := array_append(v_avisados, v_pessoa);
    end if;
  end loop;
  if v_post.user_id <> v_uid
     and not (v_post.user_id = any (v_avisados))
     and not private.blocked_between(v_post.user_id, v_uid)
     and not exists (select 1 from public.notifications
                      where user_id = v_post.user_id and type = 'post_reply' and post_id = p_post and read_at is null) then
    insert into public.notifications (user_id, actor_id, type, post_id, community_id, reply_id)
    values (v_post.user_id, v_uid, 'post_reply', p_post, v_post.community_id, v_id);
  end if;
  return v_id;
end;
$$;

create or replace function public.edit_reply(p_id bigint, p_body text, p_games integer[], p_spoiler boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_resposta public.community_replies%rowtype;
  v_comm uuid;
  v_marcados uuid[];
  v_pessoa uuid;
begin
  select * into v_resposta from public.community_replies where id = p_id and user_id = auth.uid() and removed_at is null;
  if not found then raise exception 'sem_acesso'; end if;
  select community_id into v_comm from public.community_posts where id = v_resposta.post_id;
  v_marcados := case when private.can_post(v_comm) then private.mentions_in(p_body, v_comm, v_resposta.post_id) else '{}'::uuid[] end;
  update public.community_replies
     set body = btrim(p_body), games = (private.valid_games(p_games, 3))[1:3], has_spoilers = coalesce(p_spoiler, false),
         edited_at = now(), mentions = v_marcados
   where id = p_id;
  foreach v_pessoa in array v_marcados loop
    if not (v_pessoa = any (v_resposta.mentions)) then
      perform private.notify_mention(v_pessoa, v_resposta.post_id, v_comm, p_id);
    end if;
  end loop;
end;
$$;

drop function if exists public.post_replies(bigint);
create or replace function public.post_replies(p_post bigint)
returns table (
  id bigint, body text, games jsonb, user_id uuid, username text, avatar_url text,
  removed boolean, removed_by_author boolean, hidden boolean, edited boolean,
  like_count integer, liked boolean, created_at timestamptz, is_author boolean, has_spoilers boolean,
  parent_id bigint, mentions jsonb
)
language sql stable security definer set search_path = '' as $$
  select r.id,
         case when (r.removed_at is null and r.hidden_at is null) or private.can_moderate(p.community_id) then r.body end,
         case when (r.removed_at is null and r.hidden_at is null) or private.can_moderate(p.community_id) then private.games_json(r.games) else '[]'::jsonb end,
         u.id, u.username, u.avatar_url,
         r.removed_at is not null, r.removed_by = r.user_id, r.hidden_at is not null, r.edited_at is not null,
         r.like_count,
         exists (select 1 from public.reply_likes l where l.reply_id = r.id and l.user_id = auth.uid()),
         r.created_at,
         r.user_id = auth.uid(),
         r.has_spoilers,
         r.parent_id,
         private.mentions_json(r.mentions)
    from public.community_replies r
    join public.community_posts p on p.id = r.post_id
    join public.communities c on c.id = p.community_id
    join public.profiles u on u.id = r.user_id
   where r.post_id = p_post
     and auth.uid() is not null
     and not private.needs_guardian(auth.uid())
     and (c.hidden_at is null or public.is_admin())
     and (p.removed_at is null or private.can_moderate(p.community_id) or p.user_id = auth.uid())
     and not private.blocked_between(auth.uid(), r.user_id)
   order by r.id
   limit 500;
$$;

-- ---------------------------------------------------------------
-- Sino: mesma função do 024, com a resposta citada
-- ---------------------------------------------------------------
drop function if exists public.my_notifications(integer);
create or replace function public.my_notifications(p_limit integer default 50)
returns table (
  id bigint, type text, created_at timestamptz, read boolean,
  actor_username text, actor_avatar_url text,
  event_id bigint, event_type text, group_id uuid, group_name text, game_id integer, game_name text,
  post_id bigint, post_title text, community_slug text, community_name text,
  actor_id uuid, tag_status text, has_log boolean, reply_id bigint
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
         n.reply_id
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

-- ---------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------
revoke all on function
  public.create_post(uuid, text, text, text, integer[], boolean),
  public.edit_post(bigint, text, text, text, integer[], boolean),
  public.post_view(bigint),
  public.create_reply(bigint, text, integer[], boolean, bigint),
  public.edit_reply(bigint, text, integer[], boolean),
  public.post_replies(bigint),
  public.my_notifications(integer)
from public, anon;
grant execute on function
  public.create_post(uuid, text, text, text, integer[], boolean),
  public.edit_post(bigint, text, text, text, integer[], boolean),
  public.post_view(bigint),
  public.create_reply(bigint, text, integer[], boolean, bigint),
  public.edit_reply(bigint, text, integer[], boolean),
  public.post_replies(bigint),
  public.my_notifications(integer)
to authenticated;

notify pgrst, 'reload schema';

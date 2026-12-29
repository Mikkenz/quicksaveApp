-- Listas de jogos: cada pessoa monta as suas, na ordem que quiser, e escolhe quem pode ver.
-- Pode rodar mais de uma vez. As tabelas ficam fechadas: o app só usa as funções.

-- ---------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------
create table if not exists public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  description text check (char_length(description) <= 300),
  visibility text not null default 'friends' check (visibility in ('private', 'friends', 'public')),
  numbered boolean not null default false,
  shared_at timestamptz,  -- quando outras pessoas puderam ver pela primeira vez (é a data no Início)
  hidden_at timestamptz,  -- escondida pela moderação: só quem criou vê
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lists_user_idx on public.lists (user_id, updated_at desc);
create index if not exists lists_shared_idx on public.lists (shared_at desc) where shared_at is not null;

create table if not exists public.list_items (
  list_id uuid not null references public.lists (id) on delete cascade,
  game_id integer not null references public.games (igdb_id),
  position integer not null,
  added_at timestamptz not null default now(),
  primary key (list_id, game_id)
);

create table if not exists public.list_likes (
  list_id uuid not null references public.lists (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
create index if not exists list_likes_user_idx on public.list_likes (user_id);

alter table public.lists enable row level security;
alter table public.list_items enable row level security;
alter table public.list_likes enable row level security;
revoke all on public.lists, public.list_items, public.list_likes from anon, authenticated;

-- Menores de 18 e contas suspensas não publicam para todos (mesma regra dos registros)
create or replace function private.lists_before_save()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility = 'public' and (public.is_minor(new.user_id) or private.is_suspended(new.user_id)) then
    new.visibility := 'friends';
  end if;
  return new;
end;
$$;

drop trigger if exists lists_before_save on public.lists;
create trigger lists_before_save before insert or update on public.lists
  for each row execute function private.lists_before_save();
drop trigger if exists block_suspended on public.lists;
create trigger block_suspended before insert on public.lists
  for each row execute function private.block_suspended();
drop trigger if exists block_suspended on public.list_likes;
create trigger block_suspended before insert on public.list_likes
  for each row execute function private.block_suspended();

-- ---------------------------------------------------------------
-- Regras internas
-- ---------------------------------------------------------------
create or replace function private.can_see_list(p_list uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lists x
     where x.id = p_list
       and auth.uid() is not null
       and (x.user_id = auth.uid()
            or (x.visibility <> 'private' and x.hidden_at is null and private.can_see_log(x.user_id, x.visibility))
            -- Quem modera abre a lista denunciada
            or (public.is_admin() and exists (select 1 from public.reports r where r.target_type = 'list' and r.target_id = x.id::text)))
  );
$$;

-- Primeiras capas da lista: [{ id, name, cover }]
create or replace function private.list_covers(p_list uuid, p_max integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.igdb_id, 'name', x.name, 'cover', x.cover_image_id) order by x.position, x.igdb_id), '[]'::jsonb)
    from (select g.igdb_id, g.name, g.cover_image_id, i.position
            from public.list_items i join public.games g on g.igdb_id = i.game_id
           where i.list_id = p_list
           order by i.position, g.igdb_id
           limit p_max) x;
$$;

-- Marca o dia em que a lista apareceu para outras pessoas. Só na primeira vez, e só com algum jogo.
create or replace function private.share_list(p_list uuid)
returns void language sql security definer set search_path = '' as $$
  update public.lists x set shared_at = now()
   where x.id = p_list and x.shared_at is null and x.visibility <> 'private'
     and exists (select 1 from public.list_items i where i.list_id = x.id);
$$;

-- ---------------------------------------------------------------
-- Criar, editar e apagar
-- ---------------------------------------------------------------
-- p_id null = lista nova. p_games na ordem da lista. Limites: 50 listas por pessoa e 100 jogos por lista.
create or replace function public.save_list(p_id uuid, p_name text, p_description text, p_visibility text, p_numbered boolean, p_games integer[])
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := p_id;
  v_nome text := btrim(coalesce(p_name, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  if v_nome = '' or char_length(v_nome) > 60 then raise exception 'nome_da_lista'; end if;
  if (select count(distinct u.id) from unnest(coalesce(p_games, '{}')) as u(id)) > 100 then raise exception 'limite_jogos_lista'; end if;

  if v_id is null then
    -- Dois toques seguidos não passam do limite
    perform pg_advisory_xact_lock(hashtextextended('listas:' || v_uid::text, 0));
    if (select count(*) from public.lists where user_id = v_uid) >= 50 then raise exception 'limite_listas'; end if;
    insert into public.lists (user_id, name, description, visibility, numbered)
    values (v_uid, v_nome, left(v_desc, 300), coalesce(p_visibility, 'friends'), coalesce(p_numbered, false))
    returning id into v_id;
  else
    update public.lists
       set name = v_nome, description = left(v_desc, 300), visibility = coalesce(p_visibility, visibility),
           numbered = coalesce(p_numbered, numbered), updated_at = now()
     where id = v_id and user_id = v_uid;
    if not found then raise exception 'lista_nao_encontrada'; end if;
    delete from public.list_items where list_id = v_id and game_id <> all (coalesce(p_games, '{}'));
  end if;

  insert into public.list_items (list_id, game_id, position)
  select v_id, u.id, min(u.ord)::integer
    from unnest(coalesce(p_games, '{}')) with ordinality as u(id, ord)
    join public.games g on g.igdb_id = u.id
   group by u.id
  on conflict (list_id, game_id) do update set position = excluded.position;

  perform private.share_list(v_id);
  return v_id;
end;
$$;

create or replace function public.delete_list(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.lists where id = p_id and user_id = auth.uid();
  if not found then raise exception 'lista_nao_encontrada'; end if;
end;
$$;

-- ---------------------------------------------------------------
-- Ver
-- ---------------------------------------------------------------
create or replace function public.person_lists(p_user uuid)
returns table (id uuid, name text, visibility text, games integer, likes integer, covers jsonb)
language sql stable security definer set search_path = '' as $$
  select x.id, x.name, x.visibility,
         (select count(*) from public.list_items i where i.list_id = x.id)::integer,
         (select count(*) from public.list_likes k where k.list_id = x.id)::integer,
         private.list_covers(x.id, 5)
    from public.lists x
   where x.user_id = p_user and private.can_see_list(x.id)
   order by x.updated_at desc
   limit 50;
$$;

-- Lista aberta. "played" é de quem está olhando: jogos da lista que a pessoa já registrou, sem contar Quero jogar.
create or replace function public.list_view(p_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'id', x.id, 'name', x.name, 'description', x.description, 'visibility', x.visibility, 'numbered', x.numbered,
           'hidden', x.hidden_at is not null, 'mine', x.user_id = auth.uid(), 'username', p.username,
           'likes', (select count(*) from public.list_likes k where k.list_id = x.id),
           'liked', exists (select 1 from public.list_likes k where k.list_id = x.id and k.user_id = auth.uid()),
           'played', (select count(*) from public.list_items i
                        join public.logs l on l.game_id = i.game_id and l.user_id = auth.uid() and l.status <> 'wishlist'
                       where i.list_id = x.id),
           'items', private.list_covers(x.id, 100))
    from public.lists x
    join public.profiles p on p.id = x.user_id
   where x.id = p_id and private.can_see_list(x.id);
$$;

-- Listas novas dos amigos no Início, entre duas datas (o app encaixa no meio das atividades)
create or replace function public.lists_feed(p_from timestamptz default null, p_until timestamptz default null)
returns table (
  list_id uuid, created_at timestamptz, user_id uuid, username text,
  name text, games integer, covers jsonb, likes integer, liked boolean
)
language sql stable security definer set search_path = '' as $$
  select x.id, x.shared_at, p.id, p.username, x.name,
         (select count(*) from public.list_items i where i.list_id = x.id)::integer,
         private.list_covers(x.id, 5),
         (select count(*) from public.list_likes k where k.list_id = x.id)::integer,
         exists (select 1 from public.list_likes k where k.list_id = x.id and k.user_id = auth.uid())
    from public.lists x
    join public.profiles p on p.id = x.user_id
   where auth.uid() is not null
     and x.shared_at is not null
     and x.visibility <> 'private'
     and x.hidden_at is null
     and (p_from is null or x.shared_at > p_from)
     and (p_until is null or x.shared_at <= p_until)
     and x.user_id in (
       select case when f.requester = auth.uid() then f.addressee else f.requester end
         from public.friendships f
        where f.status = 'accepted' and (f.requester = auth.uid() or f.addressee = auth.uid()))
     and not private.blocked_between(auth.uid(), x.user_id)
     and exists (select 1 from public.list_items i where i.list_id = x.id)
   order by x.shared_at desc
   limit 20;
$$;

-- ---------------------------------------------------------------
-- Página do jogo: minhas listas, com a marca de quais já têm o jogo
-- ---------------------------------------------------------------
create or replace function public.my_lists_for_game(p_game integer)
returns table (id uuid, name text, games integer, has_game boolean)
language sql stable security definer set search_path = '' as $$
  select x.id, x.name,
         (select count(*) from public.list_items i where i.list_id = x.id)::integer,
         exists (select 1 from public.list_items i where i.list_id = x.id and i.game_id = p_game)
    from public.lists x
   where x.user_id = auth.uid()
   order by x.updated_at desc;
$$;

-- Põe (no fim da lista) ou tira o jogo. true = ficou na lista.
create or replace function public.set_list_game(p_list uuid, p_game integer, p_on boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.lists where id = p_list and user_id = auth.uid() for update;
  if not found then raise exception 'lista_nao_encontrada'; end if;

  if not coalesce(p_on, false) then
    delete from public.list_items where list_id = p_list and game_id = p_game;
  elsif not exists (select 1 from public.list_items where list_id = p_list and game_id = p_game) then
    if (select count(*) from public.list_items where list_id = p_list) >= 100 then raise exception 'limite_jogos_lista'; end if;
    insert into public.list_items (list_id, game_id, position)
    values (p_list, p_game, (select coalesce(max(position), 0) + 1 from public.list_items where list_id = p_list));
  end if;

  update public.lists set updated_at = now() where id = p_list;
  perform private.share_list(p_list);
  return coalesce(p_on, false);
end;
$$;

-- ---------------------------------------------------------------
-- Curtir
-- ---------------------------------------------------------------
create or replace function public.toggle_list_like(p_list uuid)
returns boolean -- true = ficou curtida
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  if private.needs_guardian(v_uid) then raise exception 'precisa_responsavel'; end if;
  if not private.can_see_list(p_list) then raise exception 'lista_nao_encontrada'; end if;
  if exists (select 1 from public.lists where id = p_list and user_id = v_uid) then raise exception 'propria_lista'; end if;
  delete from public.list_likes where list_id = p_list and user_id = v_uid;
  if found then return false; end if;
  insert into public.list_likes (list_id, user_id) values (p_list, v_uid) on conflict do nothing;
  return true;
end;
$$;

-- ---------------------------------------------------------------
-- Denúncias: listas entram na mesma fila (funções do 006 e do 010, com o tipo "list")
-- ---------------------------------------------------------------
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('post', 'reply', 'community', 'comment', 'review', 'profile', 'list'));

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
         end,
         case g.target_type
           when 'post' then (select u.username from public.community_posts p join public.profiles u on u.id = p.user_id where p.id = g.target_id::bigint)
           when 'reply' then (select u.username from public.community_replies r join public.profiles u on u.id = r.user_id where r.id = g.target_id::bigint)
           when 'comment' then (select u.username from public.event_comments ec join public.profiles u on u.id = ec.user_id where ec.id = g.target_id::bigint)
           when 'review' then (select u.username from public.profiles u where u.id = split_part(g.target_id, ':', 1)::uuid)
           when 'profile' then (select u.username from public.profiles u where u.id = g.target_id::uuid)
           when 'community' then (select u.username from public.communities x join public.profiles u on u.id = x.owner_id where x.id = g.target_id::uuid)
           when 'list' then (select u.username from public.lists x join public.profiles u on u.id = x.user_id where x.id = g.target_id::uuid)
         end,
         case g.target_type
           when 'post' then g.target_id::bigint
           when 'reply' then (select r.post_id from public.community_replies r where r.id = g.target_id::bigint)
         end,
         case when g.target_type = 'comment' then (select ec.event_id from public.event_comments ec where ec.id = g.target_id::bigint) end,
         case when g.target_type = 'review' then split_part(g.target_id, ':', 2)::integer end,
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
-- "Gerar arquivo": mesma função do 028, com as listas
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
    'preferencias_de_avisos', (select to_jsonb(n) - 'user_id' from public.notification_prefs n where n.user_id = auth.uid())
  )
  where auth.uid() is not null;
$$;

-- ---------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------
revoke all on function
  private.lists_before_save(),
  private.can_see_list(uuid),
  private.list_covers(uuid, integer),
  private.share_list(uuid),
  private.reports_queue_rows(text, boolean),
  private.resolve_report_core(text, text, text, uuid)
from public, anon, authenticated;

revoke all on function
  public.save_list(uuid, text, text, text, boolean, integer[]),
  public.delete_list(uuid),
  public.person_lists(uuid),
  public.list_view(uuid),
  public.lists_feed(timestamptz, timestamptz),
  public.my_lists_for_game(integer),
  public.set_list_game(uuid, integer, boolean),
  public.toggle_list_like(uuid),
  public.report_content(text, text, text, text),
  public.export_my_data()
from public, anon;

grant execute on function
  public.save_list(uuid, text, text, text, boolean, integer[]),
  public.delete_list(uuid),
  public.person_lists(uuid),
  public.list_view(uuid),
  public.lists_feed(timestamptz, timestamptz),
  public.my_lists_for_game(integer),
  public.set_list_game(uuid, integer, boolean),
  public.toggle_list_like(uuid),
  public.report_content(text, text, text, text),
  public.export_my_data()
to authenticated;

-- ---------------------------------------------------------------
-- Conferência: cria uma lista de teste, confere cada função e desfaz tudo no final. Nada fica salvo.
-- ---------------------------------------------------------------
do $$
declare
  v_uid uuid;
  v_jogos integer[];
  v_id uuid;
  v_lista jsonb;
begin
  select p.id into v_uid from public.profiles p
   where p.username is not null and p.suspended_at is null
     and (select count(*) from public.lists x where x.user_id = p.id) < 50
   limit 1;
  select array_agg(x.igdb_id) into v_jogos from (select g.igdb_id from public.games g limit 3) x;
  if v_uid is null or coalesce(cardinality(v_jogos), 0) < 3 then return; end if;

  begin
    perform set_config('request.jwt.claim.sub', v_uid::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

    v_id := public.save_list(null, ' Teste ', '', 'friends', true, array[v_jogos[2], v_jogos[1], v_jogos[2]]);
    v_lista := public.list_view(v_id);
    if v_lista ->> 'name' <> 'Teste' or jsonb_array_length(v_lista -> 'items') <> 2
       or (v_lista -> 'items' -> 0 ->> 'id')::integer <> v_jogos[2] then raise exception 'conferencia 1: %', v_lista; end if;
    if (select shared_at from public.lists where id = v_id) is null then raise exception 'conferencia 2'; end if;

    perform public.save_list(v_id, 'Teste 2', 'Texto', 'private', false, array[v_jogos[1], v_jogos[3]]);
    v_lista := public.list_view(v_id);
    if v_lista ->> 'visibility' <> 'private' or (v_lista -> 'items' -> 1 ->> 'id')::integer <> v_jogos[3]
       or jsonb_array_length(v_lista -> 'items') <> 2 then raise exception 'conferencia 3: %', v_lista; end if;

    perform public.set_list_game(v_id, v_jogos[2], true);
    if not (select m.has_game and m.games = 3 from public.my_lists_for_game(v_jogos[2]) m where m.id = v_id) then raise exception 'conferencia 4'; end if;
    perform public.set_list_game(v_id, v_jogos[2], false);
    if (select l.games from public.person_lists(v_uid) l where l.id = v_id) <> 2 then raise exception 'conferencia 5'; end if;
    perform count(*) from public.lists_feed(null, null);
    if jsonb_array_length(public.export_my_data() -> 'listas') < 1 then raise exception 'conferencia 6'; end if;

    perform public.delete_list(v_id);
    if public.list_view(v_id) is not null then raise exception 'conferencia 7'; end if;
    raise exception 'desfazer_conferencia';
  exception when others then
    if sqlerrm <> 'desfazer_conferencia' then raise; end if;
  end;
end;
$$;

notify pgrst, 'reload schema';

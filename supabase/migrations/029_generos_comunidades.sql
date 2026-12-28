-- Quicksave App · 029_generos_comunidades.sql
-- Comunidades dentro de gêneros: gênero -> comunidade -> tópicos.
--   communities.genre     o gênero (a lista com nomes e ícones fica no app: src/lib/generos.js)
--   communities.game_id   o jogo da comunidade (opcional). Só uma comunidade por jogo em cada gênero.
-- O endereço passa a ser criado aqui, a partir do nome. Endereço em uso = nome indisponível.
-- As comunidades que já existem entram em "Geral" e continuam com o mesmo endereço.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 028. Pode rodar de novo sem problema.

alter table public.communities add column if not exists genre text not null default 'geral';
alter table public.communities drop constraint if exists communities_genre_check;
alter table public.communities add constraint communities_genre_check check (genre in (
  'terror', 'rpg', 'acao', 'aventura', 'tiro', 'luta', 'plataforma', 'corrida', 'esporte', 'estrategia', 'simulacao', 'puzzle',
  'sobrevivencia', 'roguelike', 'metroidvania', 'ritmo', 'coop', 'multiplayer', 'rankeado', 'mmo', 'speedrun', 'conquistas',
  'indie', 'geral'
));
alter table public.communities add column if not exists game_id integer references public.games (igdb_id) on delete set null;
create unique index if not exists communities_game_genre_key on public.communities (game_id, genre) where game_id is not null;
create index if not exists communities_genre_idx on public.communities (genre);

-- O endereço agora acompanha o nome inteiro (até 50 letras)
alter table public.communities drop constraint if exists communities_slug_check;
alter table public.communities add constraint communities_slug_check check (slug ~ '^[a-z0-9]([a-z0-9-]{1,48})[a-z0-9]$');

-- ---------------------------------------------------------------
-- Auxiliares
-- ---------------------------------------------------------------

-- "Jogos de Terror!" -> "jogos-de-terror"
create or replace function private.community_slug(p_name text)
returns text language sql immutable set search_path = '' as $$
  select btrim(left(btrim(
           regexp_replace(
             regexp_replace(lower(normalize(coalesce(p_name, ''), NFD)), '[\u0300-\u036f]', '', 'g'),
             '[^a-z0-9]+', '-', 'g'),
           '-'), 50), '-');
$$;

-- Nome livre: nenhuma outra comunidade usa o endereço nem um nome igual (sem contar acentos e maiúsculas).
-- "nova", "gerenciar", "generos" e "genero" são endereços de telas do app.
create or replace function private.community_name_free(p_name text, p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.community_slug(p_name) not in ('nova', 'gerenciar', 'generos', 'genero')
     and not exists (
       select 1 from public.communities c
        where c.id is distinct from p_id
          and (c.slug = private.community_slug(p_name) or private.community_slug(c.name) = private.community_slug(p_name)));
$$;

revoke all on function private.community_slug(text) from public, anon, authenticated;
revoke all on function private.community_name_free(text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- Criar
-- ---------------------------------------------------------------
create or replace function public.create_community(p_name text, p_description text, p_rules text, p_genre text, p_game integer)
returns text -- endereço
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_slug text := private.community_slug(p_name);
  v_id uuid;
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  if public.is_minor(v_uid) or private.needs_guardian(v_uid) then raise exception 'so_adultos'; end if;
  if (select count(*) from public.communities where owner_id = v_uid) >= 3 then raise exception 'limite_comunidades'; end if;
  if char_length(v_slug) < 3 then raise exception 'endereco_invalido'; end if;
  if not private.community_name_free(p_name, null) then raise exception 'endereco_em_uso'; end if;
  if p_game is not null and exists (select 1 from public.communities c where c.game_id = p_game and c.genre = p_genre) then
    raise exception 'jogo_com_comunidade';
  end if;

  insert into public.communities (slug, name, description, rules, owner_id, genre, game_id)
  values (v_slug, btrim(p_name), nullif(btrim(coalesce(p_description, '')), ''), nullif(btrim(coalesce(p_rules, '')), ''),
          v_uid, coalesce(p_genre, 'geral'), p_game)
  returning id into v_id;
  insert into public.community_members (community_id, user_id, role) values (v_id, v_uid, 'owner');
  return v_slug;
end;
$$;

-- Versões antigas do app: sem gênero, vai para "Geral"
create or replace function public.create_community(p_name text, p_slug text, p_description text, p_rules text)
returns text
language sql security definer set search_path = '' as $$
  select public.create_community(p_name, p_description, p_rules, 'geral'::text, null::integer);
$$;

-- ---------------------------------------------------------------
-- Editar. O endereço não muda, para os links antigos continuarem funcionando.
-- ---------------------------------------------------------------
create or replace function public.update_community(p_id uuid, p_name text, p_description text, p_rules text, p_genre text, p_game integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_atual public.communities;
begin
  if coalesce(private.community_role(p_id, auth.uid()), '') <> 'owner' then raise exception 'sem_acesso'; end if;
  select * into v_atual from public.communities where id = p_id;
  if btrim(p_name) <> v_atual.name then
    if char_length(private.community_slug(p_name)) < 3 then raise exception 'endereco_invalido'; end if;
    if not private.community_name_free(p_name, p_id) then raise exception 'endereco_em_uso'; end if;
  end if;
  if p_game is not null
     and exists (select 1 from public.communities c where c.game_id = p_game and c.genre = p_genre and c.id <> p_id) then
    raise exception 'jogo_com_comunidade';
  end if;
  update public.communities
     set name = btrim(p_name),
         description = nullif(btrim(coalesce(p_description, '')), ''),
         rules = nullif(btrim(coalesce(p_rules, '')), ''),
         genre = p_genre,
         game_id = p_game
   where id = p_id;
end;
$$;

-- Versões antigas do app: o gênero e o jogo ficam como estão
create or replace function public.update_community(p_id uuid, p_name text, p_description text, p_rules text)
returns void
language sql security definer set search_path = '' as $$
  select public.update_community(p_id, p_name, p_description, p_rules,
           (select c.genre from public.communities c where c.id = p_id),
           (select c.game_id from public.communities c where c.id = p_id));
$$;

-- ---------------------------------------------------------------
-- Enquanto a pessoa preenche: o nome está livre? O jogo já tem comunidade neste gênero? Há parecidas?
-- { free, game: comunidade ou null, similar: [até 3] }
-- ---------------------------------------------------------------
create or replace function public.check_community(p_name text, p_genre text, p_game integer)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with alvo as (
    select private.community_slug(p_name) as chave
  ), visiveis as (
    select c.*, private.community_slug(c.name) as chave,
           (select count(*) from public.community_members m where m.community_id = c.id)::integer as members,
           private.community_role(c.id, auth.uid()) is not null as is_member
      from public.communities c
     where c.hidden_at is null
  )
  select jsonb_build_object(
    'free', private.community_name_free(p_name, null),
    'game', (select jsonb_build_object('id', v.id, 'slug', v.slug, 'name', v.name, 'description', v.description, 'members', v.members, 'is_member', v.is_member)
               from visiveis v where p_game is not null and v.game_id = p_game and v.genre = p_genre limit 1),
    'similar', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'slug', x.slug, 'name', x.name, 'description', x.description, 'members', x.members, 'is_member', x.is_member)
                       order by x.members desc, x.name)
        from (select v.id, v.slug, v.name, v.description, v.members, v.is_member
                from visiveis v, alvo a
               where char_length(a.chave) >= 4
                 and (v.chave like '%' || a.chave || '%'
                      or (char_length(v.chave) >= 4 and a.chave like '%' || v.chave || '%')
                      or exists (select 1 from public.games g
                                  where g.igdb_id = v.game_id
                                    and char_length(private.community_slug(g.name)) >= 4
                                    and a.chave like '%' || private.community_slug(g.name) || '%'))
               order by v.members desc, v.name
               limit 3) x), '[]'::jsonb)
  )
  where auth.uid() is not null and not private.needs_guardian(auth.uid());
$$;

-- ---------------------------------------------------------------
-- Gêneros
-- ---------------------------------------------------------------

-- Popularidade: membros das comunidades do gênero + tópicos e respostas dos últimos 30 dias
create or replace function public.popular_genres()
returns table (genre text, score integer)
language sql stable security definer set search_path = '' as $$
  select x.genre, sum(x.pontos)::integer
    from (
      select c.genre,
             (select count(*) from public.community_members m where m.community_id = c.id)
             + (select count(*) from public.community_posts p
                 where p.community_id = c.id and p.created_at > now() - interval '30 days' and p.removed_at is null)
             + (select count(*) from public.community_replies r join public.community_posts p on p.id = r.post_id
                 where p.community_id = c.id and r.created_at > now() - interval '30 days' and r.removed_at is null) as pontos
        from public.communities c
       where c.hidden_at is null
    ) x
   where auth.uid() is not null and not private.needs_guardian(auth.uid())
   group by x.genre
   order by 2 desc, 1;
$$;

-- Comunidades de um gênero, as mais ativas primeiro
create or replace function public.genre_communities(p_genre text)
returns table (id uuid, slug text, name text, description text, members integer, activity integer, is_member boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.description,
         (select count(*) from public.community_members m where m.community_id = c.id)::integer,
         ((select count(*) from public.community_posts p
            where p.community_id = c.id and p.created_at > now() - interval '7 days' and p.removed_at is null)
          + (select count(*) from public.community_replies r join public.community_posts p on p.id = r.post_id
              where p.community_id = c.id and r.created_at > now() - interval '7 days' and r.removed_at is null))::integer,
         private.community_role(c.id, auth.uid()) is not null
    from public.communities c
   where auth.uid() is not null
     and not private.needs_guardian(auth.uid())
     and c.hidden_at is null
     and c.genre = p_genre
   order by 6 desc, 5 desc, c.created_at desc
   limit 100;
$$;

-- ---------------------------------------------------------------
-- Página da comunidade: mesma função do 006, com o gênero e o jogo
-- ---------------------------------------------------------------
drop function if exists public.community_view(text);
create function public.community_view(p_slug text)
returns table (
  id uuid, slug text, name text, description text, rules text, created_at timestamptz,
  owner_username text, members integer, my_role text, banned boolean, can_post boolean, can_moderate boolean,
  open_reports integer, genre text, game jsonb
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.description, c.rules, c.created_at,
         (select p.username from public.profiles p where p.id = c.owner_id),
         (select count(*) from public.community_members m where m.community_id = c.id)::integer,
         private.community_role(c.id, auth.uid()),
         private.is_banned(c.id, auth.uid()),
         private.can_post(c.id),
         private.can_moderate(c.id),
         case when private.can_moderate(c.id) then
           (select count(distinct (r.target_type, r.target_id)) from public.reports r
             where r.community_id = c.id and r.status = 'open')::integer
         else 0 end,
         c.genre,
         (select jsonb_build_object('id', g.igdb_id, 'name', g.name, 'cover', g.cover_image_id)
            from public.games g where g.igdb_id = c.game_id)
    from public.communities c
   where auth.uid() is not null
     and c.slug = lower(btrim(p_slug))
     and not private.needs_guardian(auth.uid())
     and (c.hidden_at is null or public.is_admin());
$$;

-- ---------------------------------------------------------------
-- Busca: mesma função do 006, que agora também encontra pelo jogo da comunidade
-- ---------------------------------------------------------------
create or replace function public.search_communities(p_q text)
returns table (id uuid, slug text, name text, description text, members integer, is_member boolean)
language sql stable security definer set search_path = '' as $$
  with q as (
    select replace(replace(replace(lower(btrim(coalesce(p_q, ''))), '\', '\\'), '%', '\%'), '_', '\_') as t
  )
  select c.id, c.slug, c.name, c.description,
         (select count(*) from public.community_members m where m.community_id = c.id)::integer,
         private.community_role(c.id, auth.uid()) is not null
    from public.communities c, q
   where auth.uid() is not null
     and not private.needs_guardian(auth.uid())
     and c.hidden_at is null
     and char_length(q.t) >= 2
     and (lower(c.name) like '%' || q.t || '%' or c.slug like '%' || q.t || '%' or lower(coalesce(c.description, '')) like '%' || q.t || '%'
          or exists (select 1 from public.games g where g.igdb_id = c.game_id and lower(g.name) like '%' || q.t || '%'))
   order by (lower(c.name) like q.t || '%') desc, 5 desc
   limit 30;
$$;

revoke all on function
  public.create_community(text, text, text, text, integer),
  public.create_community(text, text, text, text),
  public.update_community(uuid, text, text, text, text, integer),
  public.update_community(uuid, text, text, text),
  public.check_community(text, text, integer),
  public.popular_genres(),
  public.genre_communities(text),
  public.community_view(text),
  public.search_communities(text)
from public, anon;
grant execute on function
  public.create_community(text, text, text, text, integer),
  public.create_community(text, text, text, text),
  public.update_community(uuid, text, text, text, text, integer),
  public.update_community(uuid, text, text, text),
  public.check_community(text, text, integer),
  public.popular_genres(),
  public.genre_communities(text),
  public.community_view(text),
  public.search_communities(text)
to authenticated;

-- Conferência: só testa a função do endereço, não toca em nenhuma comunidade
do $$
begin
  if private.community_slug('  Café & Ação: Edição 2!  ') is distinct from 'cafe-acao-edicao-2' then
    raise exception 'conferencia do endereco: %', private.community_slug('  Café & Ação: Edição 2!  ');
  end if;
end;
$$;

notify pgrst, 'reload schema';

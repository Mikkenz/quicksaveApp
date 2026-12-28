-- Quicksave App · 030_genero_nas_listas.sql
-- As listas de comunidades passam a trazer o gênero, para o app mostrar o ícone dele.
-- Mesmas funções do 006 e do 029, com a coluna "genre" no fim.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 029. Pode rodar de novo sem problema.

drop function if exists public.trending_communities(integer);
create function public.trending_communities(p_limit integer default 10)
returns table (id uuid, slug text, name text, description text, members integer, activity integer, is_member boolean, genre text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.description,
         (select count(*) from public.community_members m where m.community_id = c.id)::integer,
         ((select count(*) from public.community_posts p
            where p.community_id = c.id and p.created_at > now() - interval '7 days' and p.removed_at is null)
          + (select count(*) from public.community_replies r join public.community_posts p on p.id = r.post_id
              where p.community_id = c.id and r.created_at > now() - interval '7 days' and r.removed_at is null))::integer,
         private.community_role(c.id, auth.uid()) is not null,
         c.genre
    from public.communities c
   where auth.uid() is not null
     and not private.needs_guardian(auth.uid())
     and c.hidden_at is null
   order by 6 desc, 5 desc, c.created_at desc
   limit least(greatest(coalesce(p_limit, 10), 1), 30);
$$;

drop function if exists public.my_communities();
create function public.my_communities()
returns table (id uuid, slug text, name text, description text, members integer, my_role text, new_posts integer, genre text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.description,
         (select count(*) from public.community_members x where x.community_id = c.id)::integer,
         m.role,
         (select count(*) from public.community_posts p
           where p.community_id = c.id and p.created_at > m.last_seen_at and p.user_id <> auth.uid()
             and p.removed_at is null and p.hidden_at is null)::integer,
         c.genre
    from public.community_members m
    join public.communities c on c.id = m.community_id
   where m.user_id = auth.uid() and c.hidden_at is null
   order by 7 desc, lower(c.name);
$$;

drop function if exists public.search_communities(text);
create function public.search_communities(p_q text)
returns table (id uuid, slug text, name text, description text, members integer, is_member boolean, genre text)
language sql stable security definer set search_path = '' as $$
  with q as (
    select replace(replace(replace(lower(btrim(coalesce(p_q, ''))), '\', '\\'), '%', '\%'), '_', '\_') as t
  )
  select c.id, c.slug, c.name, c.description,
         (select count(*) from public.community_members m where m.community_id = c.id)::integer,
         private.community_role(c.id, auth.uid()) is not null,
         c.genre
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

-- Conferência do nome ao criar: as comunidades sugeridas também trazem o gênero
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
    'game', (select jsonb_build_object('id', v.id, 'slug', v.slug, 'name', v.name, 'description', v.description, 'members', v.members, 'is_member', v.is_member, 'genre', v.genre)
               from visiveis v where p_game is not null and v.game_id = p_game and v.genre = p_genre limit 1),
    'similar', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'slug', x.slug, 'name', x.name, 'description', x.description, 'members', x.members, 'is_member', x.is_member, 'genre', x.genre)
                       order by x.members desc, x.name)
        from (select v.id, v.slug, v.name, v.description, v.members, v.is_member, v.genre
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

revoke all on function
  public.trending_communities(integer),
  public.my_communities(),
  public.search_communities(text)
from public, anon;
grant execute on function
  public.trending_communities(integer),
  public.my_communities(),
  public.search_communities(text)
to authenticated;

notify pgrst, 'reload schema';

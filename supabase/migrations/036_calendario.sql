-- Quicksave App · 036_calendario.sql
-- Calendário de lançamentos (de 1 mês atrás a 6 meses à frente) e aviso no dia para quem marcou "Quero jogar".
--   releases   uma linha por jogo e por dia; a função "push" refaz todo dia com os dados do IGDB
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 035 e ANTES de publicar a função "push".
-- Pode rodar de novo sem problema.

create table if not exists public.releases (
  game_id integer not null,                    -- id do IGDB (o jogo só entra em "games" quando alguém usa)
  day date not null,
  name text not null,
  cover_image_id text,
  first_release date,                          -- primeiro lançamento do jogo, em qualquer plataforma
  platform_ids integer[] not null default '{}', -- em quais plataformas sai neste dia
  tags text[] not null default '{}',           -- gêneros e temas, com os nomes do IGDB
  genres text[] not null default '{}',
  developer text,
  company_ids integer[] not null default '{}', -- desenvolvedoras primeiro, depois publicadoras
  hypes integer not null default 0,            -- quanta gente espera pelo jogo no IGDB
  dlc boolean not null default false,
  adult boolean not null default false,
  synced_at timestamptz not null default now(),
  primary key (game_id, day)
);
create index if not exists releases_day_idx on public.releases (day);
alter table public.releases enable row level security;
revoke all on public.releases from anon, authenticated;
grant select, insert, update, delete on public.releases to service_role;

-- ---------------------------------------------------------------
-- O calendário visto por uma pessoa, já com os filtros. Uso interno.
--   p_show: 'todos', 'quero' (lista Quero jogar) ou 'sigo' (de quem ela segue)
-- ---------------------------------------------------------------
create or replace function private.releases_for(
  p_uid uuid, p_from date, p_to date, p_show text, p_platforms integer[], p_tags text[], p_company integer, p_dlc boolean)
returns table (game_id integer, day date, name text, cover_image_id text, genre text, developer text, platform_ids integer[],
  hypes integer, dlc boolean, status text, follow_name text)
language sql stable security definer set search_path = '' as $$
  select r.game_id, r.day, r.name, r.cover_image_id, r.genres[1], r.developer, r.platform_ids, r.hypes, r.dlc, l.status, s.name
    from public.releases r
    left join public.logs l on l.user_id = p_uid and l.game_id = r.game_id
    left join lateral (
      select c.name
        from public.company_follows f join public.companies c on c.igdb_id = f.company_id
       where f.user_id = p_uid and f.company_id = any (r.company_ids)
       order by array_position(r.company_ids, f.company_id)
       limit 1
    ) s on true
   where p_uid is not null
     and r.day between p_from and least(p_to, p_from + 41)
     and (coalesce(p_dlc, false) or not r.dlc or l.status = 'wishlist')
     and (not r.adult or not (select public.is_minor(p_uid)))
     and (coalesce(cardinality(p_platforms), 0) = 0 or r.platform_ids && p_platforms)
     and (coalesce(cardinality(p_tags), 0) = 0 or r.tags && p_tags)
     and (p_company is null or p_company = any (r.company_ids))
     and (coalesce(p_show, 'todos') = 'todos'
          or (p_show = 'quero' and l.status = 'wishlist')
          or (p_show = 'sigo' and s.name is not null));
$$;

-- Os jogos de cada dia: primeiro os que a pessoa quer, depois os de quem ela segue, depois os mais esperados
create or replace function public.release_list(
  p_from date, p_to date, p_show text default 'todos', p_platforms integer[] default '{}', p_tags text[] default '{}',
  p_company integer default null, p_dlc boolean default false, p_per_day integer default 6)
returns table (game_id integer, day date, name text, cover_image_id text, genre text, developer text, platform_ids integer[],
  dlc boolean, status text, follow_name text, day_total integer)
language sql stable security definer set search_path = '' as $$
  select x.game_id, x.day, x.name, x.cover_image_id, x.genre, x.developer, x.platform_ids, x.dlc, x.status, x.follow_name, x.total::integer
    from (
      select r.*,
             count(*) over (partition by r.day) as total,
             row_number() over (partition by r.day
               order by (r.status is not distinct from 'wishlist') desc, (r.follow_name is not null) desc, r.hypes desc, r.name, r.game_id) as pos
        from private.releases_for(auth.uid(), p_from, p_to, p_show, p_platforms, p_tags, p_company, p_dlc) r
    ) x
   where x.pos <= least(greatest(coalesce(p_per_day, 6), 1), 500)
   order by x.day, x.pos;
$$;

-- Quantos jogos em cada dia, para a visão do mês
create or replace function public.release_days(
  p_from date, p_to date, p_show text default 'todos', p_platforms integer[] default '{}', p_tags text[] default '{}',
  p_company integer default null, p_dlc boolean default false)
returns table (day date, games integer, wanted boolean, followed boolean)
language sql stable security definer set search_path = '' as $$
  select r.day, count(*)::integer, coalesce(bool_or(r.status = 'wishlist'), false), bool_or(r.follow_name is not null)
    from private.releases_for(auth.uid(), p_from, p_to, p_show, p_platforms, p_tags, p_company, p_dlc) r
   group by r.day
   order by r.day;
$$;

-- Próxima data de cada jogo da minha lista Quero jogar
create or replace function public.my_release_dates()
returns table (game_id integer, day date)
language sql stable security definer set search_path = '' as $$
  select r.game_id, min(r.day)
    from public.logs l join public.releases r on r.game_id = l.game_id
   where l.user_id = auth.uid() and l.status = 'wishlist' and r.day >= (now() at time zone 'America/Sao_Paulo')::date
   group by r.game_id;
$$;

-- Antes de marcar "Quero jogar": coloca o jogo do calendário em "games", sem precisar ir ao IGDB.
-- O registro em si o app salva como sempre, com as mesmas regras.
create or replace function public.prepare_release_game(p_game integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  if exists (select 1 from public.games where igdb_id = p_game) then return true; end if;
  insert into public.games (igdb_id, name, cover_image_id, first_release, platforms, platform_ids, genres, developer, adult)
  select r.game_id, r.name, r.cover_image_id, r.first_release,
         coalesce((select array_agg(coalesce(p.abbreviation, p.name) order by p.name)
                     from public.platforms p where p.igdb_id = any (r.platform_ids)), '{}'),
         r.platform_ids, r.genres, r.developer, r.adult
    from public.releases r
   where r.game_id = p_game and not (r.adult and public.is_minor(v_uid))
   order by r.day
   limit 1
  on conflict (igdb_id) do nothing;
  return exists (select 1 from public.games where igdb_id = p_game);
end;
$$;

revoke all on function private.releases_for(uuid, date, date, text, integer[], text[], integer, boolean) from public, anon, authenticated;
revoke all on function public.release_list(date, date, text, integer[], text[], integer, boolean, integer),
  public.release_days(date, date, text, integer[], text[], integer, boolean),
  public.my_release_dates(), public.prepare_release_game(integer) from public, anon;
grant execute on function public.release_list(date, date, text, integer[], text[], integer, boolean, integer),
  public.release_days(date, date, text, integer[], text[], integer, boolean),
  public.my_release_dates(), public.prepare_release_game(integer) to authenticated;

-- ---------------------------------------------------------------
-- Aviso no dia para quem marcou "Quero jogar" (um só por jogo, mesmo seguindo a desenvolvedora)
-- ---------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'friend_request', 'friend_accepted', 'group_invite', 'reaction', 'comment', 'review_like', 'group_activity',
  'post_reply', 'mod_action', 'report', 'rewind', 'play_tag', 'play_tag_accepted', 'reply_reply', 'mention',
  'company_release', 'wishlist_release'
));
create unique index if not exists notifications_saiu_idx on public.notifications (user_id, game_id)
  where type in ('company_release', 'wishlist_release');
drop index if exists public.notifications_lancamento_idx;

-- Só quem marcou antes do dia; relançamento em outra plataforma, mais de 60 dias depois do primeiro, não avisa
create or replace function public.notify_wishlist_releases()
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_total integer;
begin
  insert into public.notifications (user_id, type, game_id)
  select distinct l.user_id, 'wishlist_release', r.game_id
    from public.releases r
    join public.logs l on l.game_id = r.game_id and l.status = 'wishlist'
   where r.day between v_hoje - 1 and v_hoje
     and coalesce(r.first_release, r.day) >= r.day - 60
     and (l.created_at at time zone 'America/Sao_Paulo')::date < r.day
     and not (r.adult and public.is_minor(l.user_id))
  on conflict (user_id, game_id) where type in ('company_release', 'wishlist_release') do nothing;
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;

-- A mesma da 035, com o índice novo
create or replace function public.notify_company_releases(p_items jsonb)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_total integer;
begin
  insert into public.notifications (user_id, type, game_id, company_id)
  select distinct on (f.user_id, i.game_id) f.user_id, 'company_release', i.game_id, i.company_id
    from jsonb_to_recordset(p_items) as i (game_id integer, company_id integer, rank integer, adult boolean)
    join public.company_follows f on f.company_id = i.company_id
   where not (coalesce(i.adult, false) and public.is_minor(f.user_id))
   order by f.user_id, i.game_id, i.rank, i.company_id
  on conflict (user_id, game_id) where type in ('company_release', 'wishlist_release') do nothing;
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;

revoke all on function public.notify_wishlist_releases(), public.notify_company_releases(jsonb) from public, anon, authenticated;
grant execute on function public.notify_wishlist_releases(), public.notify_company_releases(jsonb) to service_role;

-- ---------------------------------------------------------------
-- Todo dia (Brasília): 8h30 atualiza o calendário, 9h manda os avisos
-- ---------------------------------------------------------------
create or replace function private.push_pedir(p_acao text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_segredo text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_project_url';
  select decrypted_secret into v_segredo from vault.decrypted_secrets where name = 'push_secret';
  v_url := substring(btrim(v_url) from '^https://[^/]+');
  if v_url is null or v_segredo is null then
    raise warning '%: faltam os segredos push_project_url e push_secret no Vault', p_acao;
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_segredo),
    body := jsonb_build_object('acao', p_acao),
    timeout_milliseconds := 140000
  );
end;
$$;

create or replace function private.lancamentos_disparar()
returns void
language sql security definer set search_path = '' as $$
  select private.push_pedir('lancamentos');
$$;

create or replace function private.calendario_disparar()
returns void
language sql security definer set search_path = '' as $$
  select private.push_pedir('calendario');
$$;
revoke all on function private.push_pedir(text), private.lancamentos_disparar(), private.calendario_disparar()
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('calendario', 'lancamentos');
    perform cron.schedule('calendario', '30 11 * * *', 'select private.calendario_disparar()');
    perform cron.schedule('lancamentos', '0 12 * * *', 'select private.lancamentos_disparar()');
  else
    raise warning 'calendário: ligue as extensões pg_cron e pg_net e rode este arquivo de novo';
  end if;
end;
$$;

notify pgrst, 'reload schema';

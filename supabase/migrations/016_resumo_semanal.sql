-- Quicksave App · 016_resumo_semanal.sql
-- "Sua semana": de sábado a segunda, a pessoa atualiza as horas totais dos jogos.
-- O app calcula quanto foi jogado na semana, e os amigos veem um resumo só no feed.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 015. Pode rodar de novo sem problema.

-- ---------------------------------------------------------------
-- Horas de cada jogo em cada semana (segunda a domingo).
-- hours_start: total no começo da semana; hours_end: total informado agora.
-- Só a própria pessoa vê; os amigos veem o resumo no feed.
-- ---------------------------------------------------------------
create table if not exists public.weekly_hours (
  user_id uuid not null,
  game_id integer not null,
  week_start date not null check (extract(isodow from week_start) = 1),
  hours_start integer not null check (hours_start between 0 and 9999),
  hours_end integer not null check (hours_end between 0 and 9999),
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id, week_start),
  foreign key (user_id, game_id) references public.logs (user_id, game_id) on delete cascade,
  check (hours_end >= hours_start)
);
create index if not exists weekly_hours_user_week_idx on public.weekly_hours (user_id, week_start);

alter table public.weekly_hours enable row level security;
revoke all on public.weekly_hours from anon, authenticated;
grant select, insert, update, delete on public.weekly_hours to authenticated;
grant select on public.weekly_hours to service_role;
drop policy if exists "horas da semana: ler as minhas" on public.weekly_hours;
create policy "horas da semana: ler as minhas" on public.weekly_hours
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "horas da semana: criar as minhas" on public.weekly_hours;
create policy "horas da semana: criar as minhas" on public.weekly_hours
  for insert to authenticated
  with check (user_id = (select auth.uid()) and week_start between current_date - 14 and current_date);
drop policy if exists "horas da semana: mudar as minhas" on public.weekly_hours;
create policy "horas da semana: mudar as minhas" on public.weekly_hours
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and week_start between current_date - 14 and current_date);
drop policy if exists "horas da semana: apagar as minhas" on public.weekly_hours;
create policy "horas da semana: apagar as minhas" on public.weekly_hours
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------
-- Semana respondida ou dispensada: o card só volta no sábado seguinte
-- ---------------------------------------------------------------
create table if not exists public.weekly_checkins (
  user_id uuid not null references public.profiles (id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  status text not null check (status in ('saved', 'dismissed')),
  created_at timestamptz not null default now(),
  primary key (user_id, week_start)
);

alter table public.weekly_checkins enable row level security;
revoke all on public.weekly_checkins from anon, authenticated;
grant select, insert, update on public.weekly_checkins to authenticated;
drop policy if exists "semana: ler a minha" on public.weekly_checkins;
create policy "semana: ler a minha" on public.weekly_checkins
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "semana: marcar a minha" on public.weekly_checkins;
create policy "semana: marcar a minha" on public.weekly_checkins
  for insert to authenticated
  with check (user_id = (select auth.uid()) and week_start between current_date - 14 and current_date);
drop policy if exists "semana: mudar a minha" on public.weekly_checkins;
create policy "semana: mudar a minha" on public.weekly_checkins
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and week_start between current_date - 14 and current_date);

-- ---------------------------------------------------------------
-- Atividade "week" no feed: o resumo da semana, ligado ao jogo mais jogado.
-- details: { week, hours, games: [{ id, name, hours, status }] }
-- ---------------------------------------------------------------
alter table public.events add column if not exists details jsonb;
alter table public.events drop constraint if exists events_type_check;
alter table public.events add constraint events_type_check
  check (type in ('wishlisted', 'started', 'finished', 'dropped', 'rated', 'reviewed', 'week'));

-- Mesma função do 004, com uma mudança: uma nota ou review dada logo depois de salvar a semana
-- não pode virar o resumo da semana em outra coisa (o resumo fica de fora da junção de 10 minutos).
create or replace function public.logs_after_save()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status_mudou boolean := tg_op = 'INSERT' or new.status is distinct from old.status;
  v_review_nova boolean := new.review is not null and (tg_op = 'INSERT' or old.review is null);
  v_nota_mudou boolean := new.rating is not null and (tg_op = 'INSERT' or new.rating is distinct from old.rating);
  v_tipo text;
  v_ultimo bigint;
begin
  -- Mudou a visibilidade: o histórico daquele jogo acompanha
  if tg_op = 'UPDATE' and new.visibility is distinct from old.visibility then
    update public.events set visibility = new.visibility
     where user_id = new.user_id and game_id = new.game_id;
  end if;

  if not (v_status_mudou or v_review_nova or v_nota_mudou) then
    return null;
  end if;

  v_tipo := case
    when v_status_mudou then case new.status
      when 'wishlist' then 'wishlisted'
      when 'playing' then 'started'
      when 'finished' then 'finished'
      when 'dropped' then 'dropped'
    end
    when v_review_nova then 'reviewed'
    else 'rated'
  end;

  -- Atividade recente do mesmo jogo, ainda sem reações nem comentários: junta nela
  select e.id into v_ultimo
    from public.events e
   where e.user_id = new.user_id and e.game_id = new.game_id
     and e.created_at > now() - interval '10 minutes'
     and e.type <> 'week'
     and not exists (select 1 from public.event_reactions r where r.event_id = e.id)
     and not exists (select 1 from public.event_comments c where c.event_id = e.id)
   order by e.id desc
   limit 1;

  if v_ultimo is not null then
    update public.events set
      type = case
        when v_status_mudou then v_tipo
        when v_tipo = 'reviewed' and type = 'rated' then 'reviewed'
        else type
      end,
      platform = new.platform,
      rating = new.rating,
      with_review = with_review or v_review_nova,
      visibility = new.visibility
     where id = v_ultimo;
  else
    insert into public.events (user_id, game_id, type, platform, rating, visibility, with_review)
    values (new.user_id, new.game_id, v_tipo, new.platform, new.rating, new.visibility, v_review_nova);
  end if;

  return null;
end;
$$;
-- Salva a semana: marca como respondida e cria (ou atualiza) o resumo no feed.
-- As horas já foram gravadas pelo app em weekly_hours.
create or replace function public.publish_week(p_week date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_total integer;
  v_jogos jsonb;
  v_principal integer;
  v_visibilidade text;
  v_existente bigint;
begin
  if v_uid is null then
    raise exception 'Precisa estar logado';
  end if;
  if p_week is null or extract(isodow from p_week) <> 1 or p_week > v_hoje or p_week < v_hoje - 14 then
    raise exception 'semana_invalida';
  end if;

  insert into public.weekly_checkins (user_id, week_start, status)
  values (v_uid, p_week, 'saved')
  on conflict (user_id, week_start) do update set status = 'saved', created_at = now();

  select coalesce(sum(w.hours_end - w.hours_start), 0)::integer,
         jsonb_agg(jsonb_build_object('id', w.game_id, 'name', g.name, 'hours', w.hours_end - w.hours_start, 'status', l.status)
                   order by w.hours_end - w.hours_start desc, g.name)
    into v_total, v_jogos
    from public.weekly_hours w
    join public.games g on g.igdb_id = w.game_id
    join public.logs l on l.user_id = w.user_id and l.game_id = w.game_id
   where w.user_id = v_uid and w.week_start = p_week and w.hours_end > w.hours_start;

  select e.id into v_existente
    from public.events e
   where e.user_id = v_uid and e.type = 'week' and e.details ->> 'week' = p_week::text
   limit 1;

  -- Sem horas na semana: não tem resumo (e some o que existia)
  if v_total <= 0 then
    if v_existente is not null then
      delete from public.events where id = v_existente;
    end if;
    return;
  end if;

  v_principal := (v_jogos -> 0 ->> 'id')::integer;
  select l.visibility into v_visibilidade from public.logs l where l.user_id = v_uid and l.game_id = v_principal;

  if v_existente is not null then
    update public.events
       set game_id = v_principal,
           visibility = v_visibilidade,
           details = jsonb_build_object('week', p_week, 'hours', v_total, 'games', v_jogos)
     where id = v_existente;
  else
    insert into public.events (user_id, game_id, type, visibility, details)
    values (v_uid, v_principal, 'week', v_visibilidade,
            jsonb_build_object('week', p_week, 'hours', v_total, 'games', v_jogos));
  end if;
end;
$$;

revoke all on function public.publish_week(date) from public, anon;
grant execute on function public.publish_week(date) to authenticated;

-- ---------------------------------------------------------------
-- Feed: devolve também os detalhes do resumo da semana (details).
-- Mesma função do 013, com uma coluna a mais no fim.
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
  details jsonb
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
         e.details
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

notify pgrst, 'reload schema';

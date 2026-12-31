-- Quicksave App · 035_desenvolvedoras.sql
-- Página e busca de desenvolvedoras e publicadoras, seguir e avisos de lançamento.
--   companies         o que já buscamos no IGDB (só a função "igdb" escreve)
--   company_follows   quem segue o quê
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 034 e ANTES de publicar as funções "igdb" e "push".
-- Pode rodar de novo sem problema.

-- ---------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------
create table if not exists public.companies (
  igdb_id integer primary key,
  name text not null,
  logo_image_id text,
  description text,
  country integer,                          -- código numérico do país (ISO 3166-1)
  founded_year integer,
  website text,
  parent_id integer,
  parent_name text,
  games jsonb not null default '[]',        -- jogos inteiros, sem DLCs nem pacotes
  developed integer[] not null default '{}',
  published integer[] not null default '{}',
  fetched_at timestamptz not null default now()
);

create table if not exists public.company_follows (
  user_id uuid not null references public.profiles (id) on delete cascade,
  company_id integer not null references public.companies (igdb_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);
create index if not exists company_follows_company_idx on public.company_follows (company_id);

alter table public.companies enable row level security;
alter table public.company_follows enable row level security;
revoke all on public.companies, public.company_follows from anon, authenticated;
grant select, insert, update, delete on public.companies to service_role;
grant select on public.company_follows to service_role;

-- "Quem fez", na página do jogo. Vazio (null) = ainda não buscamos
alter table public.games add column if not exists companies jsonb;

-- ---------------------------------------------------------------
-- Aviso novo: lançamento de quem a pessoa segue
-- ---------------------------------------------------------------
alter table public.notifications add column if not exists company_id integer references public.companies (igdb_id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'friend_request', 'friend_accepted', 'group_invite', 'reaction', 'comment', 'review_like', 'group_activity',
  'post_reply', 'mod_action', 'report', 'rewind', 'play_tag', 'play_tag_accepted', 'reply_reply', 'mention',
  'company_release'
));
-- Um aviso por jogo para cada pessoa, mesmo que ela siga a desenvolvedora e a publicadora
create unique index if not exists notifications_lancamento_idx on public.notifications (user_id, game_id) where type = 'company_release';

alter table public.notification_prefs add column if not exists releases boolean not null default true;

-- ---------------------------------------------------------------
-- Funções do app
-- ---------------------------------------------------------------
-- Seguir ou deixar de seguir. Devolve como ficou.
create or replace function public.follow_company(p_company integer, p_on boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  if not coalesce(p_on, false) then
    delete from public.company_follows where user_id = v_uid and company_id = p_company;
    return false;
  end if;
  if not exists (select 1 from public.companies where igdb_id = p_company) then
    raise exception 'empresa_nao_encontrada';
  end if;
  if (select count(*) from public.company_follows where user_id = v_uid) >= 200 then
    raise exception 'limite_seguindo';
  end if;
  insert into public.company_follows (user_id, company_id) values (v_uid, p_company) on conflict do nothing;
  return true;
end;
$$;

-- As que eu sigo, em ordem alfabética
create or replace function public.my_companies()
returns table (id integer, name text, logo text, country integer, games integer)
language sql stable security definer set search_path = '' as $$
  select c.igdb_id, c.name, c.logo_image_id, c.country, jsonb_array_length(c.games)
    from public.company_follows f join public.companies c on c.igdb_id = f.company_id
   where f.user_id = auth.uid()
   order by lower(c.name);
$$;

drop function if exists public.my_notifications(integer);
create or replace function public.my_notifications(p_limit integer default 50)
returns table (
  id bigint, type text, created_at timestamptz, read boolean,
  actor_username text, actor_avatar_url text,
  event_id bigint, event_type text, group_id uuid, group_name text, game_id integer, game_name text,
  post_id bigint, post_title text, community_slug text, community_name text,
  actor_id uuid, tag_status text, has_log boolean, reply_id bigint,
  company_id integer, company_name text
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
         n.company_id, co.name
    from public.notifications n
    left join public.profiles a on a.id = n.actor_id
    left join public.events e on e.id = n.event_id
    left join public.groups gr on gr.id = n.group_id
    left join public.games g on g.igdb_id = n.game_id
    left join public.community_posts cp on cp.id = n.post_id
    left join public.communities c on c.id = n.community_id
    left join public.companies co on co.igdb_id = n.company_id
   where n.user_id = auth.uid()
     and (n.actor_id is null or not private.blocked_between(auth.uid(), n.actor_id))
   order by n.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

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
    'preferencias_de_avisos', (select to_jsonb(n) - 'user_id' from public.notification_prefs n where n.user_id = auth.uid())
  )
  where auth.uid() is not null;
$$;

revoke all on function public.follow_company(integer, boolean), public.my_companies(), public.my_notifications(integer),
  public.export_my_data() from public, anon;
grant execute on function public.follow_company(integer, boolean), public.my_companies(), public.my_notifications(integer),
  public.export_my_data() to authenticated;

-- ---------------------------------------------------------------
-- Funções do servidor (só as Edge Functions chamam)
-- ---------------------------------------------------------------
-- Média (só notas públicas, como na página do jogo) e quantos a pessoa já jogou
create or replace function public.company_summary(p_company integer, p_user uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'seguindo', exists (select 1 from public.company_follows f where f.user_id = p_user and f.company_id = p_company),
    'dev', (select jsonb_build_object(
              'media', round(avg(l.rating) filter (where l.visibility = 'public'), 1),
              'jogados', count(*) filter (where l.user_id = p_user and l.status <> 'wishlist'))
              from public.logs l where l.game_id = any (c.developed)),
    'pub', (select jsonb_build_object(
              'media', round(avg(l.rating) filter (where l.visibility = 'public'), 1),
              'jogados', count(*) filter (where l.user_id = p_user and l.status <> 'wishlist'))
              from public.logs l where l.game_id = any (c.published))
  )
  from public.companies c where c.igdb_id = p_company;
$$;

create or replace function public.followed_companies()
returns integer[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct company_id), '{}') from public.company_follows;
$$;

-- p_items: [{ game_id, company_id, rank, adult }]. Menores não recebem aviso de jogo adulto. Devolve quantos criou.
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
  on conflict (user_id, game_id) where type = 'company_release' do nothing;
  get diagnostics v_total = row_count;
  return v_total;
end;
$$;

revoke all on function public.company_summary(integer, uuid), public.followed_companies(),
  public.notify_company_releases(jsonb) from public, anon, authenticated;
grant execute on function public.company_summary(integer, uuid), public.followed_companies(),
  public.notify_company_releases(jsonb) to service_role;

-- ---------------------------------------------------------------
-- Todo dia às 9h (Brasília): pede à função "push" para procurar os lançamentos
-- ---------------------------------------------------------------
create or replace function private.lancamentos_disparar()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_segredo text;
begin
  if not exists (select 1 from public.company_follows) then return; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_project_url';
  select decrypted_secret into v_segredo from vault.decrypted_secrets where name = 'push_secret';
  v_url := substring(btrim(v_url) from '^https://[^/]+');
  if v_url is null or v_segredo is null then
    raise warning 'lançamentos: faltam os segredos push_project_url e push_secret no Vault';
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_segredo),
    body := '{"acao":"lancamentos"}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;
revoke all on function private.lancamentos_disparar() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'lancamentos';
    -- 12h UTC = 9h de Brasília
    perform cron.schedule('lancamentos', '0 12 * * *', 'select private.lancamentos_disparar()');
  else
    raise warning 'lançamentos: ligue as extensões pg_cron e pg_net e rode este arquivo de novo';
  end if;
end;
$$;

notify pgrst, 'reload schema';

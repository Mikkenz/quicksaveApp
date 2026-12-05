-- Quicksave App · 019_notificacoes_push.sql
-- Versão 0.3.0: notificações no celular (push), enviadas pela Expo.
--   push_tokens         o endereço de notificação de cada celular (um por aparelho)
--   notification_prefs  o que cada pessoa quer receber
--   push_outbox         fila: cada aviso do sino entra aqui e a função "push" envia
-- Horário de silêncio: das 22h às 8h (Brasília), o que chegar espera até as 8h.
-- Lembrete da semana: sábado às 10h, para quem ainda não atualizou a semana.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 018. Pode rodar de novo sem problema.
-- Antes: ligar a extensão pg_net (Database > Extensions). Depois: criar os dois segredos do
-- Vault (passo a passo no fim deste arquivo).

-- ---------------------------------------------------------------
-- Celulares
-- ---------------------------------------------------------------
create table if not exists public.push_tokens (
  token text primary key check (token ~ '^ExponentPushToken\[[A-Za-z0-9_-]{10,100}\]$'),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null default 'android' check (platform in ('android', 'ios')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;
grant select, insert, update, delete on public.push_tokens to service_role;

-- ---------------------------------------------------------------
-- Preferências (sem linha = tudo no padrão)
-- ---------------------------------------------------------------
create table if not exists public.notification_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  friends boolean not null default true,     -- pedidos e aceites de amizade
  comments boolean not null default true,    -- comentários nas suas atividades
  reactions boolean not null default false,  -- reações e curtidas em reviews
  groups boolean not null default true,      -- grupos, comunidades e moderação
  weekly boolean not null default true,      -- lembrete da semana (sábado, 10h)
  rewind boolean not null default true,      -- Rewind pronto
  prompt_answered_at timestamptz,            -- já respondeu o card "Quer ser avisado?"
  updated_at timestamptz not null default now()
);

alter table public.notification_prefs enable row level security;
revoke all on public.notification_prefs from anon, authenticated;
grant select, insert, update on public.notification_prefs to authenticated;
grant select on public.notification_prefs to service_role;
drop policy if exists "avisos: ler os meus" on public.notification_prefs;
create policy "avisos: ler os meus" on public.notification_prefs
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "avisos: criar os meus" on public.notification_prefs;
create policy "avisos: criar os meus" on public.notification_prefs
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "avisos: mudar os meus" on public.notification_prefs;
create policy "avisos: mudar os meus" on public.notification_prefs
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Celular novo (ou que trocou de conta): o endereço passa a ser desta pessoa
create or replace function public.register_push_token(p_token text, p_platform text default 'android')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Precisa estar logado'; end if;
  insert into public.push_tokens (token, user_id, platform)
  values (p_token, v_uid, coalesce(p_platform, 'android'))
  on conflict (token) do update set user_id = v_uid, platform = excluded.platform, updated_at = now();
end;
$$;

-- Saiu da conta: este celular para de receber os avisos dela
create or replace function public.unregister_push_token(p_token text)
returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.register_push_token(text, text) from public, anon;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

-- ---------------------------------------------------------------
-- Fila de envio
-- ---------------------------------------------------------------
create table if not exists public.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  notification_id bigint references public.notifications (id) on delete cascade,
  kind text not null check (kind in ('notification', 'weekly')),
  send_after timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists push_outbox_pendentes_idx on public.push_outbox (send_after) where sent_at is null;

alter table public.push_outbox enable row level security;
revoke all on public.push_outbox from anon, authenticated;
grant select, insert, update, delete on public.push_outbox to service_role;

-- A função "push" lê os avisos e o que eles citam para montar o texto
grant select on public.notifications, public.events, public.games, public.groups,
  public.community_posts, public.communities, public.weekly_checkins to service_role;

-- Horário de silêncio: das 22h às 8h (Brasília) fica para as 8h
create or replace function private.push_proximo_envio(p_agora timestamptz)
returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  v_local timestamp := p_agora at time zone 'America/Sao_Paulo';
  v_hora integer := extract(hour from v_local)::integer;
begin
  if v_hora >= 22 then
    return ((v_local::date + 1) + time '08:00') at time zone 'America/Sao_Paulo';
  elsif v_hora < 8 then
    return (v_local::date + time '08:00') at time zone 'America/Sao_Paulo';
  end if;
  return p_agora;
end;
$$;

-- Aviso novo no sino: entra na fila (só para quem tem celular cadastrado)
create or replace function public.notifications_para_push()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.push_tokens t where t.user_id = new.user_id) then
    insert into public.push_outbox (user_id, notification_id, kind, send_after)
    values (new.user_id, new.id, 'notification', private.push_proximo_envio(now()));
  end if;
  return null;
end;
$$;
revoke all on function public.notifications_para_push() from public, anon, authenticated;

drop trigger if exists notifications_para_push on public.notifications;
create trigger notifications_para_push after insert on public.notifications
  for each row execute function public.notifications_para_push();

-- Sábado, 10h: lembrete para quem ainda não salvou nem dispensou a semana
create or replace function private.push_lembrete_semana()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_semana date := v_hoje - (extract(isodow from v_hoje)::integer - 1);
begin
  insert into public.push_outbox (user_id, kind)
  select distinct t.user_id, 'weekly'
    from public.push_tokens t
    left join public.notification_prefs p on p.user_id = t.user_id
   where coalesce(p.weekly, true)
     and not exists (select 1 from public.weekly_checkins c where c.user_id = t.user_id and c.week_start = v_semana);
end;
$$;

-- A cada minuto: se há algo para enviar, chama a função "push"
-- (o endereço do projeto e a senha da função ficam no Vault, não neste arquivo)
create or replace function private.push_disparar()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_segredo text;
begin
  delete from public.push_outbox where sent_at < now() - interval '7 days';
  if not exists (select 1 from public.push_outbox where sent_at is null and send_after <= now()) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_project_url';
  select decrypted_secret into v_segredo from vault.decrypted_secrets where name = 'push_secret';
  -- Só o começo do endereço (https://xxxx.supabase.co): se foi salvo com /rest/v1 ou outra coisa
  -- no fim, a chamada iria para a API do banco e voltaria 401 "No API key found"
  v_url := substring(btrim(v_url) from '^https://[^/]+');
  if v_url is null or v_segredo is null then
    raise warning 'push: faltam os segredos push_project_url e push_secret no Vault';
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_segredo),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
end;
$$;

revoke all on function private.push_proximo_envio(timestamptz) from public, anon, authenticated;
revoke all on function private.push_lembrete_semana() from public, anon, authenticated;
revoke all on function private.push_disparar() from public, anon, authenticated;

-- Agendamentos (só se o pg_cron e o pg_net estiverem ligados)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('push-envio', 'push-semana');
    perform cron.schedule('push-envio', '* * * * *', 'select private.push_disparar()');
    -- 13h UTC = 10h de Brasília
    perform cron.schedule('push-semana', '0 13 * * 6', 'select private.push_lembrete_semana()');
  else
    raise warning 'push: ligue as extensões pg_cron e pg_net e rode este arquivo de novo';
  end if;
end;
$$;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------
-- Segredos do Vault (rodar UMA vez, separado, trocando os valores):
--   select vault.create_secret('https://SEU-PROJETO.supabase.co', 'push_project_url');
--   select vault.create_secret('UMA-SENHA-LONGA-E-ALEATORIA', 'push_secret');
-- A mesma senha vai em Edge Functions > Secrets com o nome PUSH_SECRET.
-- ---------------------------------------------------------------

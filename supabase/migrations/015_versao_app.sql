-- Quicksave App · 015_versao_app.sql
-- Versão mais recente do app em cada plataforma. Quando o app vê que está numa versão
-- mais antiga, mostra o card "Nova versão disponível" com o link para baixar.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 014. Pode rodar de novo sem problema.

create table if not exists public.app_versions (
  platform text primary key check (platform in ('android', 'ios')),
  latest text not null check (latest ~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$'),
  url text not null check (url ~ '^https://' and char_length(url) <= 300),
  updated_at timestamptz not null default now()
);

-- Todo mundo lê (até antes do login); só quem tem a chave secreta (ou o SQL Editor) muda
alter table public.app_versions enable row level security;
revoke all on public.app_versions from anon, authenticated;
grant select on public.app_versions to anon, authenticated;
grant select, insert, update, delete on public.app_versions to service_role;
drop policy if exists "versao do app para todos" on public.app_versions;
create policy "versao do app para todos" on public.app_versions for select to anon, authenticated using (true);

-- Versão atual. A cada lançamento, troque o número aqui (ou rode só este update):
--   update public.app_versions set latest = '0.3.0', updated_at = now() where platform = 'android';
insert into public.app_versions (platform, latest, url)
values ('android', '0.2.0', 'https://quicksavegames.com.br/app')
on conflict (platform) do update set latest = excluded.latest, url = excluded.url, updated_at = now();

notify pgrst, 'reload schema';

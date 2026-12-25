-- Quicksave App · 027_cache_precos.sql
-- Aba Loja: guarda só o último preço de cada jogo, por 4 horas, para não consultar o GG.deals a cada visita.
-- Uma linha por jogo: o preço novo substitui o antigo, sem histórico (combinado com o GG.deals).
-- Rodar no SQL Editor do projeto Supabase DO APP, ANTES de publicar a função "igdb". Pode rodar de novo sem problema.

create table if not exists public.store_prices (
  game_id integer primary key references public.games (igdb_id) on delete cascade,
  items jsonb not null,
  fetched_at timestamptz not null default now()
);
create index if not exists store_prices_fetched_idx on public.store_prices (fetched_at);

-- Só a função "igdb" (service_role) lê e grava; nenhum acesso pelo app
alter table public.store_prices enable row level security;
revoke all on public.store_prices from anon, authenticated;
grant select, insert, update, delete on public.store_prices to service_role;

-- A cada 30 minutos, apaga os preços com mais de 4 horas
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'precos-limpeza';
    perform cron.schedule('precos-limpeza', '*/30 * * * *',
      $c$delete from public.store_prices where fetched_at < now() - interval '4 hours'$c$);
  else
    raise warning 'preços: ligue a extensão pg_cron e rode este arquivo de novo';
  end if;
end;
$$;

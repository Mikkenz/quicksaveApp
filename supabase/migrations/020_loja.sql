-- Quicksave App · 020_loja.sql
-- Versão 0.4.0: aba "Loja" na página do jogo, com os preços do GG.deals.
-- Guarda só ONDE o jogo está no GG.deals. Os preços são consultados na hora e não ficam no banco.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 019. Pode rodar de novo sem problema.

-- Número do jogo na Steam (vem do IGDB; nulo = não tem ou ainda não procuramos)
alter table public.games add column if not exists steam_app_id integer;

-- Páginas do jogo no GG.deals: [{ "slug": "elden-ring-ps4-ps5", "rotulo": "PS4 e PS5", "plataformas": [48, 167] }]
alter table public.games add column if not exists store_slugs jsonb not null default '[]'::jsonb;

-- Quando procuramos essas páginas pela última vez
alter table public.games add column if not exists store_checked_at timestamptz;

notify pgrst, 'reload schema';

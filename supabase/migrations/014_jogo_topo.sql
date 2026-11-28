-- Quicksave App · 014_jogo_topo.sql
-- Versão 0.2.0, etapa 5: arte do topo e trailer da página do jogo.
-- Rodar no SQL Editor do projeto Supabase DO APP, depois do 013. Pode rodar de novo sem problema.

-- Arte do topo: id da imagem no IGDB (a maior arte oficial; sem arte, uma captura de tela).
-- Trailer: id do vídeo no YouTube.
-- Vazio ('') quer dizer "já procuramos e o IGDB não tem"; nulo quer dizer "ainda não procuramos".
alter table public.games add column if not exists header_image_id text;
alter table public.games add column if not exists trailer_youtube_id text;

alter table public.games drop constraint if exists games_header_image_id_check;
alter table public.games add constraint games_header_image_id_check
  check (header_image_id is null or header_image_id ~ '^[a-z0-9]{0,40}$');
alter table public.games drop constraint if exists games_trailer_youtube_id_check;
alter table public.games add constraint games_trailer_youtube_id_check
  check (trailer_youtube_id is null or trailer_youtube_id ~ '^[A-Za-z0-9_-]{0,20}$');

notify pgrst, 'reload schema';

-- Quicksave App · 026_precos_xbox.sql
-- Aba Loja: jogos vendidos para Xbox e PC juntos ("Fable Xbox Series & PC") ficavam sem o preço do Xbox.
-- As páginas encontradas ficam guardadas por 30 dias. Isto faz o app procurar de novo, na próxima vez que
-- alguém abrir a Loja, só os jogos de Xbox que ficaram sem a página do Xbox.
-- Rodar no SQL Editor do projeto Supabase DO APP, DEPOIS de publicar a função "igdb". Pode rodar de novo sem problema.

update public.games
   set store_checked_at = null
 where store_checked_at is not null
   and platform_ids && array[49, 169]
   and store_slugs::text not like '%xbox%';

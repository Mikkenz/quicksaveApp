-- Quicksave App · 034_loja_versoes.sql
-- Aba Loja: passa a achar as páginas "-xbox" e "-xbox-360" do GG.deals e a juntar as versões do mesmo jogo
-- que o IGDB separa em várias fichas (Bayonetta: PC, Switch e PS4/Xbox One).
-- As páginas encontradas ficam guardadas por 30 dias. Isto faz o app procurar de novo, na próxima vez que
-- alguém abrir a Loja, só os jogos que podem mudar.
-- Rodar no SQL Editor do projeto Supabase DO APP, DEPOIS de publicar a função "igdb". Pode rodar de novo sem problema.

update public.games g
   set store_checked_at = null
 where g.store_checked_at is not null
   and (
     12 = any (g.platform_ids)
     or (g.platform_ids && array[49, 169] and coalesce(g.store_slugs::text, '') not like '%xbox%')
     or exists (select 1 from public.games o where o.name = g.name and o.igdb_id <> g.igdb_id)
   );

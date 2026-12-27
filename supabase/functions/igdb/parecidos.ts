// Jogos da seção "Parecidos com esse", no fim da aba "Sobre" da página do jogo.
// A lista vem do IGDB (similar_games); aqui só escolhemos quais aparecem e em que ordem.

export type Parecido = {
  igdb_id: number;
  name: string;
  cover_image_id: string | null;
  genres: string[] | null;
  total_rating: number | null;
  adult: boolean;
};

const QUANTOS = 4; // o mesmo número de capas dos favoritos do perfil

/** Primeiro os que têm mais gêneros em comum; no empate, a melhor nota. Menores não veem jogos adultos. */
export function escolherParecidos(generos: string[], lista: Parecido[], menor: boolean) {
  const doJogo = new Set(generos);
  const emComum = (p: Parecido) => (p.genres ?? []).filter((g) => doJogo.has(g)).length;
  return lista
    .filter((p) => p.cover_image_id && !(menor && p.adult))
    .sort((a, b) => emComum(b) - emComum(a) || (b.total_rating ?? 0) - (a.total_rating ?? 0))
    .slice(0, QUANTOS)
    .map((p) => ({ igdb_id: p.igdb_id, name: p.name, cover_image_id: p.cover_image_id }));
}

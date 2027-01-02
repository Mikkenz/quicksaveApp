// O que as Edge Functions "igdb" e "push" usam para falar com o IGDB.
// Segredos (Supabase > Edge Functions > Secrets): TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET.

// Tipos que não são um jogo inteiro (DLC, expansão, pacote, mod, episódio, temporada, pack, update)
export const TIPOS_DLC = new Set([1, 2, 3, 5, 6, 7, 13, 14]);
const TIPO_PACOTE = 3;
export const TEMA_EROTICO = 42;

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- formato dos jogos ----------
const CAMPOS_BASE = `name, slug, first_release_date, game_type, cover.image_id, genres.name, themes.id, total_rating,
  platforms.id, platforms.abbreviation, platforms.name, involved_companies.developer, involved_companies.publisher,
  involved_companies.porting, involved_companies.company.name`;
// Classificação indicativa (para esconder jogos 18+ de menores)
const CAMPOS_IDADE = 'age_ratings.rating_category.rating';
const CLASSIFICACAO_ADULTA = /18|EIGHTEEN|^AO$|^M$|^Z$|MATURE|ADULTS/i;

export function ehAdulto(x: any): boolean {
  return (x.age_ratings ?? []).some((a: any) => CLASSIFICACAO_ADULTA.test(String(a?.rating_category?.rating ?? '')));
}

/** Quem fez e quem publicou. Quem só portou o jogo vai para o fim. */
export function empresasDoJogo(x: any) {
  const porId = new Map<number, { id: number; name: string; dev: boolean; pub: boolean; port: boolean }>();
  for (const c of x.involved_companies ?? []) {
    if (!Number.isInteger(c?.company?.id) || !c.company.name || !(c.developer || c.publisher)) continue;
    const e = porId.get(c.company.id) ?? { id: c.company.id, name: String(c.company.name).slice(0, 120), dev: false, pub: false, port: false };
    porId.set(e.id, { ...e, dev: e.dev || !!c.developer, pub: e.pub || !!c.publisher, port: e.port || !!c.porting });
  }
  return [...porId.values()]
    .sort((a, b) => Number(a.port) - Number(b.port))
    .slice(0, 12)
    .map(({ port: _, ...e }) => e);
}

export function formatar(x: any, detalhado: boolean) {
  const empresas = (x.involved_companies ?? []).filter((c: any) => c?.company?.name);
  const dev = empresas.find((c: any) => c.developer && !c.porting)?.company?.name ?? empresas.find((c: any) => c.developer)?.company?.name ?? empresas[0]?.company?.name ?? null;
  return {
    igdb_id: x.id,
    name: String(x.name).slice(0, 200),
    slug: x.slug ?? null,
    cover_image_id: x.cover?.image_id ?? null,
    first_release: x.first_release_date ? new Date(x.first_release_date * 1000).toISOString().slice(0, 10) : null,
    platforms: [...new Set((x.platforms ?? []).map((p: any) => p.abbreviation || p.name).filter(Boolean))].slice(0, 12),
    platform_ids: [...new Set((x.platforms ?? []).map((p: any) => p.id).filter(Number.isInteger))].slice(0, 40),
    genres: (x.genres ?? []).map((g: any) => g.name).filter(Boolean).slice(0, 6),
    developer: dev ? String(dev).slice(0, 120) : null,
    adult: ehAdulto(x),
    total_rating: typeof x.total_rating === 'number' ? x.total_rating : null,
    ...(detalhado
      ? {
          summary: x.summary ? String(x.summary).slice(0, 3000) : null,
          companies: empresasDoJogo(x),
          similar_ids: (x.similar_games ?? []).filter(Number.isInteger).slice(0, 30),
          detailed: true,
        }
      : {}),
    fetched_at: new Date().toISOString(),
  };
}

export const ehJogoValido = (x: any) =>
  x?.name && !TIPOS_DLC.has(x.game_type) && !(x.themes ?? []).some((t: any) => t.id === TEMA_EROTICO);

/**
 * Resultados da busca: também mostra os pacotes, porque é assim que o IGDB marca as coletâneas
 * (ex.: Ace Attorney Trilogy). Edições especiais de outro jogo vão para o fim.
 */
export function resultadosDaBusca(brutos: any[]): any[] {
  const servem = brutos.filter((x) => ehJogoValido(x?.game_type === TIPO_PACOTE ? { ...x, game_type: 0 } : x));
  return [...servem.filter((x) => !x.version_parent), ...servem.filter((x) => x.version_parent)];
}

/** Acesso ao IGDB, com o token da Twitch guardado no banco (admin = cliente com a chave de serviço). */
export function criarIgdb(admin: any) {
  async function tokenTwitch(forcar = false): Promise<string> {
    if (!forcar) {
      const { data } = await admin.from('igdb_token').select('token, expires_at').eq('id', 1).maybeSingle();
      if (data && new Date(data.expires_at).getTime() > Date.now() + 60_000) return data.token;
    }
    const id = Deno.env.get('TWITCH_CLIENT_ID');
    const segredo = Deno.env.get('TWITCH_CLIENT_SECRET');
    if (!id || !segredo) throw new Error('Faltam os segredos TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET');
    const r = await fetch(
      `https://id.twitch.tv/oauth2/token?client_id=${id}&client_secret=${segredo}&grant_type=client_credentials`,
      { method: 'POST' },
    );
    const json = await r.json();
    if (!json.access_token) throw new Error('A Twitch recusou as chaves');
    const expira = new Date(Date.now() + Math.max(60, (json.expires_in ?? 3600) - 300) * 1000).toISOString();
    await admin.from('igdb_token').upsert({ id: 1, token: json.access_token, expires_at: expira });
    return json.access_token;
  }

  async function igdb(endpoint: string, corpo: string, tentativa = 0): Promise<any[]> {
    const token = await tokenTwitch(tentativa > 0);
    const r = await fetch(`https://api.igdb.com/v4/${endpoint}`, {
      method: 'POST',
      headers: {
        'Client-ID': Deno.env.get('TWITCH_CLIENT_ID')!,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      body: corpo,
    });
    // 429 = passou de 4 pedidos por segundo; 401 = token vencido
    if ((r.status === 429 || r.status === 401) && tentativa < 2) {
      await esperar(400 * (tentativa + 1));
      return igdb(endpoint, corpo, tentativa + 1);
    }
    const dados = await r.json().catch(() => null);
    // Erro do IGDB também vem como lista ([{ title, status }]): confere o status antes
    if (!r.ok || !Array.isArray(dados)) {
      console.error('igdb:', endpoint, r.status, JSON.stringify(dados)?.slice(0, 300));
      throw new Error(`IGDB respondeu ${r.status}`);
    }
    return dados;
  }

  /**
   * Busca jogos com a classificação indicativa. Se o IGDB recusar os campos de classificação
   * (mudança na API deles), busca de novo sem eles para o app não parar.
   */
  async function consultarJogos(extras: string, resto: string): Promise<any[]> {
    try {
      return await igdb('games', `fields ${CAMPOS_BASE}, ${CAMPOS_IDADE}${extras}; ${resto}`);
    } catch (e) {
      if (!String((e as Error).message).includes('400')) throw e;
      console.warn('igdb: classificação indicativa recusada, buscando sem ela');
      return igdb('games', `fields ${CAMPOS_BASE}${extras}; ${resto}`);
    }
  }

  return { igdb, consultarJogos };
}

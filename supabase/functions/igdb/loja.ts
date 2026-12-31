// Preços da aba "Loja", pela API do GG.deals (https://gg.deals/api/prices/).
// - Cada plataforma tem uma página própria lá: o nome do jogo no PC + um final ("-ps4-ps5", "-xbox-series"...).
// - Regras deles: crédito com link em toda tela com preços, e os botões só podem levar às páginas do GG.deals.
// - Guardamos o endereço das páginas (games.store_slugs) e só o último preço, por 4 horas (store_prices). Sem histórico.

export type Pagina = { slug: string; rotulo: string; plataformas: number[] };
export type Item = {
  rotulo: string;
  plataformas: number[];
  url: string;
  preco: number | null;
  menor: number | null;
  moeda: string;
  playAnywhere: boolean; // comprou no Xbox, joga também no PC
};
type Ficha = { title: string; url: string; prices: Record<string, string | null> };
export type Consultar = (busca: 'by-steam-app-id' | 'by-slug', ids: (string | number)[]) => Promise<Record<string, Ficha | null>>;

const PC = 6;
// Finais dos endereços, com os ids das plataformas no IGDB
const FINAIS = [
  { final: 'xbox-one-series', rotulo: 'Xbox One e Series', plataformas: [49, 169] },
  { final: 'xbox-series', rotulo: 'Xbox Series', plataformas: [169] },
  { final: 'xbox-one', rotulo: 'Xbox One', plataformas: [49] },
  { final: 'xbox', rotulo: 'Xbox One e Series', plataformas: [49, 169] },
  { final: 'xbox-360', rotulo: 'Xbox 360', plataformas: [12] },
  // Vendidos para Xbox e PC juntos: o GG.deals às vezes põe o "-pc" no endereço, às vezes só no título
  { final: 'xbox-pc', rotulo: 'Xbox One e Series', plataformas: [49, 169] },
  { final: 'xbox-one-series-pc', rotulo: 'Xbox One e Series', plataformas: [49, 169] },
  { final: 'xbox-series-pc', rotulo: 'Xbox Series', plataformas: [169] },
  { final: 'xbox-one-pc', rotulo: 'Xbox One', plataformas: [49] },
  { final: 'ps4-ps5', rotulo: 'PS4 e PS5', plataformas: [48, 167] },
  { final: 'ps5', rotulo: 'PS5', plataformas: [167] },
  { final: 'ps4', rotulo: 'PS4', plataformas: [48] },
  { final: 'nintendo-switch-2', rotulo: 'Switch 2', plataformas: [508] },
  { final: 'nintendo-switch', rotulo: 'Switch', plataformas: [130] },
];
const FAMILIAS = [[12], [49, 169], [48, 167], [130, 508]];

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Para comparar títulos: "ELDEN RING PS4 & PS5" e "Elden Ring" + "ps4-ps5" viram o mesmo texto. */
const igualar = (s: string) => semAcento(s).replace(/&/g, ' and ').replace(/\band\b/g, ' ').replace(/[^a-z0-9]+/g, '');
const paraSlug = (s: string) =>
  semAcento(s).replace(/['’™®©]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const slugDaUrl = (url: string) => /^https:\/\/gg\.deals\/game\/([a-z0-9-]+)\/?$/.exec(url ?? '')?.[1] ?? null;

/** Números do jogo na Steam, a partir do external_games do IGDB. */
export function idsDaSteam(externos: any[]): number[] {
  const ids = externos.map((e) => {
    const daUrl = /store\.steampowered\.com\/app\/(\d+)/.exec(e?.url ?? '')?.[1];
    const daSteam = (e?.external_game_source ?? e?.category) === 1 && /^\d+$/.test(e?.uid ?? '') ? e.uid : null;
    return Number(daUrl ?? daSteam ?? 0);
  });
  return [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))];
}

export type Versao = {
  id: number;
  name?: string;
  game_type?: number;
  platforms?: number[];
  ports?: number[];
  remasters?: number[];
  parent_game?: number;
  version_parent?: number;
};
const ORIGINAL = 0;
const REMAKE = 8;
const RELANCAMENTOS = [9, 11]; // remasterização e port

/**
 * O IGDB às vezes separa o mesmo jogo em várias fichas (Bayonetta: 2009, Switch e PS4/Xbox One). Recebe as fichas
 * com o mesmo nome e devolve as que são o mesmo jogo da ficha `id`, com ela junto.
 * Um remake nunca entra. Jogos diferentes com o mesmo nome (God of War) só se juntam se o IGDB ligar um ao outro.
 */
export function versoesDoJogo(id: number, fichas: Versao[]): Versao[] {
  const atual = fichas.find((f) => f.id === id);
  if (!atual) return [];
  if (atual.game_type === REMAKE) return [atual];
  const nome = igualar(atual.name ?? '');
  const iguais = fichas.filter((f) => igualar(f.name ?? '') === nome);
  const candidatas = iguais.filter((f) => f.game_type === ORIGINAL || RELANCAMENTOS.includes(f.game_type ?? -1));
  if (!candidatas.includes(atual)) return [atual];

  const aponta = (a: Versao, b: Versao) =>
    [...(a.ports ?? []), ...(a.remasters ?? []), a.parent_game, a.version_parent].includes(b.id);
  // Com um só original e nenhum remake, todo port ou remasterização de mesmo nome é dele
  const semDuvida = iguais.every((f) => f.game_type !== REMAKE) && candidatas.filter((f) => f.game_type === ORIGINAL).length === 1;
  if (semDuvida) return candidatas;

  const juntas = [atual];
  for (const j of juntas) {
    for (const c of candidatas) if (!juntas.includes(c) && (aponta(j, c) || aponta(c, j))) juntas.push(c);
  }
  return juntas;
}

const valor = (s: string | null | undefined) => (s === null || s === undefined || s === '' || Number.isNaN(Number(s)) ? null : Number(s));

/** Só lojas oficiais (Retail); as revendas de chaves (Keyshops) ficam de fora. */
function montarItem(pagina: Pagina, ficha: Ficha): Item | null {
  if (!ficha.url?.startsWith('https://gg.deals/')) return null;
  const preco = valor(ficha.prices?.currentRetail);
  const menor = valor(ficha.prices?.historicalRetail);
  if (preco === null && menor === null) return null;
  // A API não informa o Play Anywhere: o sinal é o título da página do Xbox terminar em "& PC"
  const playAnywhere = pagina.plataformas.some((p) => p === 49 || p === 169) && /&\s*PC\s*$/i.test(ficha.title ?? '');
  return { rotulo: pagina.rotulo, plataformas: pagina.plataformas, url: ficha.url, preco, menor, moeda: ficha.prices?.currency ?? 'BRL', playAnywhere };
}

// Como o título chama o Xbox (já sem espaços nem "&"). Jogos vendidos para Xbox e PC juntos terminam em "& PC".
// O título vale mais que o endereço: "turok-xbox-one" é "Turok Xbox One & Series".
const XBOX_NO_TITULO: Record<string, { rotulo: string; plataformas: number[] }> = {
  xboxoneseries: { rotulo: 'Xbox One e Series', plataformas: [49, 169] },
  xbox: { rotulo: 'Xbox One e Series', plataformas: [49, 169] },
  xboxseries: { rotulo: 'Xbox Series', plataformas: [169] },
  xboxone: { rotulo: 'Xbox One', plataformas: [49] },
  xbox360: { rotulo: 'Xbox 360', plataformas: [12] },
};

/** A plataforma da página, se o título for o nome exato do jogo com aquela plataforma. Senão, null. */
function plataformaDoTitulo(titulo: string, nomes: Set<string>, t: { final: string; rotulo: string; plataformas: number[] }) {
  for (const nome of nomes) {
    if (titulo === nome + igualar(t.final)) return { rotulo: t.rotulo, plataformas: t.plataformas };
    if (t.final.startsWith('xbox') && titulo.startsWith(nome)) {
      const xbox = XBOX_NO_TITULO[titulo.slice(nome.length).replace(/pc$/, '')];
      if (xbox) return xbox;
    }
  }
  return null;
}

/**
 * Acha as páginas do jogo no GG.deals: a do PC pelo número da Steam e as outras pelo nome.
 * Só aceita uma página se o título devolvido for o do jogo com aquela plataforma.
 */
export async function descobrirPaginas(
  jogo: { nome: string; slug: string | null; plataformas: number[]; steam: number[] },
  consultar: Consultar,
): Promise<{ paginas: Pagina[]; itens: Item[]; steam: number | null }> {
  const achadas: { pagina: Pagina; ficha: Ficha }[] = [];
  const nomes = new Set([igualar(jogo.nome)]);
  let bases: string[] = [];
  let steam: number | null = null;

  if (jogo.steam.length) {
    const r = await consultar('by-steam-app-id', jogo.steam.slice(0, 5));
    const fichas = Object.entries(r).filter(([, f]) => f && slugDaUrl(f.url)) as [string, Ficha][];
    // O IGDB pode ligar mais de um número (demo, edição): prefere o que tem o nome do jogo
    const certa = fichas.find(([, f]) => nomes.has(igualar(f.title))) ?? fichas[0];
    if (certa) {
      const [id, ficha] = certa;
      const base = slugDaUrl(ficha.url)!;
      steam = Number(id);
      bases = [base];
      nomes.add(igualar(ficha.title));
      achadas.push({ pagina: { slug: base, rotulo: 'PC', plataformas: [PC] }, ficha });
    }
  }

  // Sem a Steam (exclusivos de console), parte do nome no IGDB
  if (!bases.length) {
    bases = [...new Set([paraSlug(jogo.nome), (jogo.slug ?? '').replace(/--\d+$/, '')])].filter((s) => /^[a-z0-9-]{1,150}$/.test(s));
  }

  // Tenta a família inteira do console: o IGDB às vezes só tem uma das gerações
  const finais = FINAIS.filter((f) => FAMILIAS.some((fam) => fam.includes(f.plataformas[0]) && fam.some((p) => jogo.plataformas.includes(p))));
  const tentativas = bases.flatMap((base) => [
    ...(!steam && jogo.plataformas.includes(PC) ? [{ slug: base, final: '', rotulo: 'PC', plataformas: [PC] }] : []),
    ...finais.map((f) => ({ slug: `${base}-${f.final}`, ...f })),
  ]);
  if (tentativas.length) {
    const r = await consultar('by-slug', tentativas.map((t) => t.slug));
    for (const t of tentativas) {
      const ficha = r[t.slug];
      const plataforma = ficha && plataformaDoTitulo(igualar(ficha.title), nomes, t);
      if (!plataforma || achadas.some((a) => a.pagina.rotulo === plataforma.rotulo)) continue;
      achadas.push({ pagina: { slug: t.slug, ...plataforma }, ficha });
    }
  }

  return {
    paginas: achadas.map((a) => a.pagina),
    itens: achadas.map((a) => montarItem(a.pagina, a.ficha)).filter((i): i is Item => i !== null),
    steam,
  };
}

/** Preços de agora das páginas já conhecidas. */
export async function precosDasPaginas(paginas: Pagina[], consultar: Consultar): Promise<Item[]> {
  if (!paginas.length) return [];
  const r = await consultar('by-slug', paginas.map((p) => p.slug));
  return paginas.map((p) => (r[p.slug] ? montarItem(p, r[p.slug]!) : null)).filter((i): i is Item => i !== null);
}

/** Fala com o GG.deals. A chave vai no endereço, então nenhum erro daqui pode mostrar o endereço. */
export function criarConsulta(chave: string, regiao = 'br'): Consultar {
  return async (busca, ids) => {
    const params = new URLSearchParams({ key: chave, region: regiao, [busca === 'by-slug' ? 'slugs' : 'ids']: ids.join(',') });
    let r: Response;
    try {
      r = await fetch(`https://api.gg.deals/v1/prices/${busca}/?${params}`, { signal: AbortSignal.timeout(10_000) });
    } catch (e) {
      throw new Error(`GG.deals sem resposta (${(e as Error).name})`);
    }
    const json = await r.json().catch(() => null);
    if (r.status === 429) throw new Error('ggdeals_limite');
    if (!r.ok || !json?.success) throw new Error(`GG.deals respondeu ${r.status}: ${String(json?.data?.message ?? '').slice(0, 100)}`);
    return json.data ?? {};
  };
}

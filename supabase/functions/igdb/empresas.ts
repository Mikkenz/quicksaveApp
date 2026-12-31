// Página e busca de desenvolvedoras e publicadoras: monta a ficha, escolhe e ordena os jogos.

export type JogoDaEmpresa = {
  id: number;
  name: string;
  cover: string | null;
  date: string | null;
  prec: 'dia' | 'mes' | 'ano'; // quanto da data o IGDB sabe: "2027" vem como 31/12/2027
  dev: boolean;
  pub: boolean;
  pop: number; // quantas notas o jogo tem no IGDB (ou, antes de sair, quanta gente espera por ele)
  adult: boolean;
};

export const CAMPOS_EMPRESA = 'name, slug, description, country, start_date, logo.image_id, websites.url, websites.type, parent.name';
const JOGOS_POR_PAGINA = 24;
const SITE_OFICIAL = 1;

const idDeImagem = (s: unknown) => (typeof s === 'string' && /^[a-z0-9_]{1,40}$/i.test(s) ? s : null);
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function montarEmpresa(x: any) {
  const site = (x.websites ?? []).find((w: any) => w?.type === SITE_OFICIAL && /^https?:\/\//i.test(w.url ?? ''))?.url ?? null;
  const ano = typeof x.start_date === 'number' ? new Date(x.start_date * 1000).getUTCFullYear() : null;
  return {
    igdb_id: x.id,
    name: String(x.name).slice(0, 200),
    logo_image_id: idDeImagem(x.logo?.image_id),
    description: x.description ? String(x.description).slice(0, 4000) : null,
    country: Number.isInteger(x.country) ? x.country : null,
    founded_year: ano && ano >= 1800 && ano <= 2100 ? ano : null,
    website: site ? String(site).slice(0, 300) : null,
    parent_id: Number.isInteger(x.parent?.id) && x.parent?.name ? x.parent.id : null,
    parent_name: x.parent?.name ? String(x.parent.name).slice(0, 200) : null,
  };
}

const PRECISAO: Record<number, 'dia' | 'mes'> = { 0: 'dia', 1: 'mes' }; // date_format do IGDB; os outros são trimestre ou ano
function precisao(x: any): 'dia' | 'mes' | 'ano' {
  const formatos = (x.release_dates ?? []).filter((d: any) => d?.date === x.first_release_date).map((d: any) => PRECISAO[d.date_format]);
  return formatos.includes('dia') ? 'dia' : formatos.includes('mes') ? 'mes' : 'ano';
}

/** O jogo do ponto de vista desta empresa. Null se ela não desenvolveu nem publicou (só deu apoio, por exemplo). */
export function jogoDaEmpresa(x: any, empresaId: number, adult: boolean): JogoDaEmpresa | null {
  const papeis = (x.involved_companies ?? []).filter((c: any) => (c?.company?.id ?? c?.company) === empresaId);
  const dev = papeis.some((c: any) => c.developer);
  const pub = papeis.some((c: any) => c.publisher);
  if (!dev && !pub) return null;
  return {
    id: x.id,
    name: String(x.name).slice(0, 200),
    cover: idDeImagem(x.cover?.image_id),
    date: x.first_release_date ? new Date(x.first_release_date * 1000).toISOString().slice(0, 10) : null,
    prec: precisao(x),
    dev,
    pub,
    pop: Math.max(x.total_rating_count ?? 0, x.hypes ?? 0),
    adult,
  };
}

/** Uma página de jogos. ordem: 'populares', 'recentes' (já lançados) ou 'em_breve' (com data marcada). */
export function paginaDeJogos(
  jogos: JogoDaEmpresa[],
  { papel, ordem, inicio, semAdultos }: { papel: 'dev' | 'pub'; ordem: string; inicio: number; semAdultos: boolean },
  hoje = new Date().toISOString().slice(0, 10),
) {
  const lista = (jogos ?? []).filter((j) => j[papel] && !(semAdultos && j.adult));
  const emBreve = lista.filter((j) => j.date && j.date > hoje);
  let ordenada: JogoDaEmpresa[];
  if (ordem === 'em_breve') ordenada = [...emBreve].sort((a, b) => a.date!.localeCompare(b.date!) || a.id - b.id);
  else if (ordem === 'recentes') {
    ordenada = lista.filter((j) => j.date && j.date <= hoje).sort((a, b) => b.date!.localeCompare(a.date!) || b.id - a.id);
  } else ordenada = [...lista].sort((a, b) => b.pop - a.pop || a.id - b.id);
  const de = Math.max(0, Math.floor(inicio));
  return {
    total: lista.length,
    em_breve: emBreve.length,
    itens: ordenada.slice(de, de + JOGOS_POR_PAGINA).map(({ id, name, cover, date, prec }) => ({ id, name, cover, date, prec })),
    mais: ordenada.length > de + JOGOS_POR_PAGINA,
  };
}

/** Busca: nome igual, depois os que começam com o texto, depois quem tem mais jogos. Sem jogos, não aparece. */
export function ordenarEmpresas(brutos: any[], q: string) {
  const alvo = semAcento(q);
  const peso = (nome: string) => {
    const n = semAcento(nome);
    return n === alvo ? 3 : n.startsWith(alvo) ? 2 : n.includes(` ${alvo}`) ? 1 : 0;
  };
  return brutos
    .filter((x) => x?.name)
    .map((x) => ({
      id: x.id,
      name: String(x.name).slice(0, 200),
      logo: idDeImagem(x.logo?.image_id),
      country: Number.isInteger(x.country) ? x.country : null,
      games: new Set([...(x.developed ?? []), ...(x.published ?? [])]).size,
    }))
    .filter((x) => x.games > 0)
    .sort((a, b) => peso(b.name) - peso(a.name) || b.games - a.games)
    .slice(0, 20);
}

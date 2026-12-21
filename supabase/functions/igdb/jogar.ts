// "O que jogar": transforma as respostas da pessoa em pontos e escolhe os 5 melhores jogos.
// - Eliminam: plataforma, idade, jogos já registrados (menos "Quero jogar") e jogos passados.
// - Dão ou tiram pontos: clima, gênero, duração, companhia, época e o que a pessoa tem jogado.
// Aqui não há banco nem rede: quem busca os jogos é o index.ts.

export const POR_RODADA = 5;
// Com "Os dois", no máximo 2 jogos da lista por rodada, para sobrar espaço para os novos
const DA_LISTA_POR_RODADA = 2;

// Ids do IGDB
export const GENEROS: Record<string, number[]> = {
  rpg: [12],
  aventura: [31, 2],
  plataforma: [8],
  tiro: [5],
  estrategia: [11, 15, 16, 24],
  corrida: [10],
  esporte: [14],
  luta: [4],
  puzzle: [9],
  simulacao: [13],
};
export const CLIMAS: Record<string, { generos: number[]; temas: number[] }> = {
  relaxar: { generos: [9, 13, 35, 2], temas: [27, 33, 35] },
  acao: { generos: [4, 5, 25, 36], temas: [1] },
  historia: { generos: [2, 12, 34], temas: [31, 43, 44] },
  // O IGDB não tem dificuldade: é uma aproximação pelo tipo de jogo
  desafio: { generos: [4, 11, 16, 24, 25], temas: [21] },
  susto: { generos: [], temas: [19] },
  pensar: { generos: [2, 9, 11, 15, 16, 24, 35], temas: [41, 43] },
};
const TEMAS_TENSOS = [19, 20];
const MODOS: Record<string, number[]> = { so: [1], sofa: [4], online: [2, 3, 5, 6] };
const VISOES: Record<string, number[]> = { primeira: [1], terceira: [2], lado: [3, 4] };
const AJUSTES = ['conhecidos', 'longos', 'antigos', 'genero', 'visual', 'dificeis'];

export type Pedido = {
  recente: 'mais' | 'diferente' | null;
  origem: 'lista' | 'novos' | 'todos';
  clima: string[];
  generos: string[];
  duracao: 'curto' | 'medio' | 'longo' | null;
  companhia: 'so' | 'sofa' | 'online' | null;
  plataformas: number[];
  ajustes: string[];
  visao: string | null;
  parecido: number | null;
  recusados: number[];
  fora: number[];
};

export type Candidato = {
  id: number;
  nome: string;
  generos: number[];
  temas: number[];
  modos: number[];
  visoes: number[];
  plataformas: number[];
  parecidos: number[];
  ano: number | null;
  nota: number | null;
  avaliacoes: number;
  adulto: boolean;
  horas: number | null;
  naLista: boolean;
};

export type Contexto = {
  sementes: Candidato[]; // jogos recentes da pessoa, do mais recente para o mais antigo
  parecido: Candidato | null; // jogo escolhido em "Parecido com"
  recusados: Candidato[]; // os cinco que ela acabou de recusar
  anoAtual: number;
};

export type Motivo =
  | { tipo: 'parecido' | 'recente'; nome: string }
  | { tipo: 'combina'; generos: string[]; climas: string[] }
  | { tipo: 'avaliado' };

const cruza = (a: number[], b: number[]) => a.some((x) => b.includes(x));
const quantos = (a: number[], b: number[]) => a.filter((x) => b.includes(x)).length;

// ---------- respostas ----------
const umDe = <T extends string>(v: unknown, opcoes: readonly T[]): T | null => (opcoes.includes(v as T) ? (v as T) : null);
const varios = (v: unknown, opcoes: string[], max: number): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x) => opcoes.includes(x)))].slice(0, max) : [];
const ids = (v: unknown, max: number): number[] =>
  Array.isArray(v) ? [...new Set(v.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(-max) : [];

/** Só deixa passar respostas conhecidas: elas entram na consulta ao IGDB. */
export function lerPedido(corpo: any): Pedido {
  return {
    recente: umDe(corpo?.recente, ['mais', 'diferente'] as const),
    origem: umDe(corpo?.origem, ['lista', 'novos', 'todos'] as const) ?? 'todos',
    clima: varios(corpo?.clima, Object.keys(CLIMAS), 2),
    generos: varios(corpo?.generos, Object.keys(GENEROS), 3),
    duracao: umDe(corpo?.duracao, ['curto', 'medio', 'longo'] as const),
    companhia: umDe(corpo?.companhia, ['so', 'sofa', 'online'] as const),
    plataformas: ids(corpo?.plataformas, 30),
    ajustes: varios(corpo?.ajustes, AJUSTES, AJUSTES.length),
    visao: umDe(corpo?.visao, Object.keys(VISOES)),
    parecido: ids([corpo?.parecido], 1)[0] ?? null,
    recusados: ids(corpo?.recusados, 20),
    fora: ids(corpo?.fora, 300),
  };
}

/** Filtro do IGDB para os jogos novos. Sem as respostas de gosto, é a busca mais larga. */
export function filtroIgdb(p: Pedido, plataformas: number[], largo = false): string {
  const partes = [`platforms = (${plataformas.join(',')})`, 'total_rating >= 70', 'total_rating_count >= 10'];
  if (!largo) {
    const generos = p.generos.flatMap((g) => GENEROS[g]);
    if (generos.length) partes.push(`genres = (${generos.join(',')})`);
    else if (p.clima.length) {
      const g = p.clima.flatMap((c) => CLIMAS[c].generos);
      const t = p.clima.flatMap((c) => CLIMAS[c].temas);
      partes.push(g.length ? `(genres = (${g.join(',')}) | themes = (${t.join(',')}))` : `themes = (${t.join(',')})`);
    }
    if (p.companhia && p.companhia !== 'so') partes.push(`game_modes = (${MODOS[p.companhia].join(',')})`);
  }
  return partes.join(' & ');
}

/** Tempo do IGDB (segundos) em horas: jogando com alguns extras; senão, só a história; senão, 100%. */
export function horasDoTempo(t: any): number | null {
  const s = [t?.normally, t?.hastily, t?.completely].find((v) => typeof v === 'number' && v > 0);
  return s ? Math.max(0.5, Math.round((s / 3600) * 2) / 2) : null;
}

const faixa = (h: number) => (h <= 10 ? 0 : h <= 30 ? 1 : 2);

// ---------- pontos ----------
/** Pontos do jogo e quantas respostas ele contraria. Dado que o IGDB não tem não conta contra o jogo. */
export function pontuar(j: Candidato, p: Pedido, c: Contexto): { pontos: number; falhas: number; motivo: Motivo } {
  let pontos = 0;
  let falhas = 0;
  const responde = (sabe: boolean, bate: boolean, ganha: number, perde: number) => {
    if (!sabe) return;
    if (bate) pontos += ganha;
    else {
      pontos -= perde;
      falhas++;
    }
  };

  const generosBons = p.generos.filter((g) => cruza(GENEROS[g], j.generos));
  if (p.generos.length) {
    responde(j.generos.length > 0, generosBons.length > 0, 4, 4);
    pontos += Math.max(0, generosBons.length - 1);
  }

  const climasBons = p.clima.filter((k) => cruza(CLIMAS[k].generos, j.generos) || cruza(CLIMAS[k].temas, j.temas));
  if (p.clima.length) {
    responde(j.generos.length + j.temas.length > 0, climasBons.length > 0, 3, 3);
    pontos += 2 * Math.max(0, climasBons.length - 1);
    if (p.clima.includes('relaxar') && !p.clima.includes('susto') && cruza(TEMAS_TENSOS, j.temas)) pontos -= 4;
  }

  if (p.duracao) {
    const distancia = j.horas === null ? null : Math.abs(faixa(j.horas) - ['curto', 'medio', 'longo'].indexOf(p.duracao));
    responde(distancia !== null, distancia === 0, 3, distancia === 2 ? 5 : 2);
  }

  if (p.companhia) responde(j.modos.length > 0, cruza(MODOS[p.companhia], j.modos), p.companhia === 'so' ? 1 : 3, 5);

  // O que a pessoa tem jogado
  const semente = c.sementes.find((s) => s.parecidos.includes(j.id)) ?? null;
  if (p.recente && c.sementes.length) {
    const [s] = c.sementes;
    const iguais = quantos(j.generos, s.generos);
    if (p.recente === 'mais') pontos += (semente ? 4 : 0) + Math.min(2, iguais) + Math.min(1, quantos(j.temas, s.temas));
    else pontos -= (semente ? 5 : 0) + Math.min(3, iguais) * 1.5;
  }

  // Segunda etapa: o que não encaixou nos cinco recusados
  const doParecido = c.parecido?.parecidos.includes(j.id) ?? false;
  if (c.parecido) {
    pontos += doParecido ? 7 : 0;
    pontos += Math.min(3, quantos(j.generos, c.parecido.generos)) + Math.min(2, quantos(j.temas, c.parecido.temas));
  }
  if (p.visao) responde(j.visoes.length > 0, cruza(VISOES[p.visao], j.visoes), 3, 4);
  const pediu = (a: string) => p.ajustes.includes(a);
  if (pediu('longos') && j.horas !== null) pontos += j.horas <= 12 ? 3 : j.horas > 25 ? -5 : 0;
  if (pediu('antigos') && j.ano) pontos += j.ano >= c.anoAtual - 5 ? 3 : j.ano < c.anoAtual - 10 ? -5 : -1;
  if (pediu('conhecidos')) pontos += j.avaliacoes < 150 ? 3 : j.avaliacoes > 600 ? -4 : 0;
  if (pediu('dificeis') && cruza(CLIMAS.desafio.generos.concat(12), j.generos) && !cruza([9, 13], j.generos)) pontos -= 3;
  if (pediu('dificeis') && cruza(CLIMAS.desafio.temas, j.temas)) pontos -= 2;
  if (c.recusados.length) {
    // Tira pontos do que mais se repetiu nos recusados, menos do que a pessoa pediu
    const pedidos = p.generos.flatMap((g) => GENEROS[g]);
    const parte = (lista: number[], de: (r: Candidato) => number[]) =>
      Math.max(0, ...lista.map((x) => c.recusados.filter((r) => de(r).includes(x)).length / c.recusados.length));
    if (pediu('genero')) pontos -= 5 * parte(j.generos.filter((g) => !pedidos.includes(g)), (r) => r.generos);
    if (pediu('visual') && !p.visao) pontos -= 4 * parte(j.visoes, (r) => r.visoes);
  }

  // Nota do IGDB desempata
  if (j.nota !== null) pontos += Math.max(-1, Math.min(2, (j.nota - 75) / 8));

  let motivo: Motivo = { tipo: 'avaliado' };
  if (doParecido) motivo = { tipo: 'parecido', nome: c.parecido!.nome };
  else if (semente && p.recente !== 'diferente') motivo = { tipo: 'recente', nome: semente.nome };
  else if (generosBons.length || climasBons.length) motivo = { tipo: 'combina', generos: generosBons, climas: climasBons };
  return { pontos, falhas, motivo };
}

/** Os 5 da rodada: primeiro os de "Quero jogar" que combinam, depois os de mais pontos. */
export function escolher(
  candidatos: Candidato[],
  p: Pedido,
  c: Contexto,
  sorte: () => number = Math.random,
): { jogo: Candidato; motivo: Motivo }[] {
  const ordem = candidatos
    .map((jogo) => {
      const r = pontuar(jogo, p, c);
      return { jogo, motivo: r.motivo, falhas: r.falhas, pontos: r.pontos + sorte() * 1.5 };
    })
    .sort((a, b) => b.pontos - a.pontos);
  if (p.origem === 'lista') return ordem.slice(0, POR_RODADA);
  const daLista = ordem.filter((x) => x.jogo.naLista && x.falhas === 0).slice(0, DA_LISTA_POR_RODADA);
  const novos = ordem.filter((x) => !x.jogo.naLista);
  const escolhidos = [...daLista, ...novos].slice(0, POR_RODADA);
  // Faltou jogo novo: completa com o resto da lista
  for (const x of ordem) {
    if (escolhidos.length >= POR_RODADA) break;
    if (!escolhidos.includes(x)) escolhidos.push(x);
  }
  return escolhidos;
}

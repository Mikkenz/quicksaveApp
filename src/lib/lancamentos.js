// Calendário de lançamentos (supabase/migrations/036_calendario.sql). As datas são sempre 'AAAA-MM-DD'.
import { supabase } from './supabase';
import { apagarRegistro, meuRegistro, salvarRegistro } from './registros';
import { MESES, MESES_LONGOS, ingles, tr } from './idioma';

// ---------- Datas ----------
const DIAS_ANTES = 31;
const DIAS_DEPOIS = 183;
const dia = (iso) => new Date(`${iso}T00:00:00Z`);
const partes = (iso) => iso.split('-').map(Number);

export function hojeISO(agora = new Date()) {
  const dois = (n) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}
export const somarDias = (iso, n) => new Date(dia(iso).getTime() + n * 86400000).toISOString().slice(0, 10);
/** Quantos dias depois da segunda-feira (0 a 6). */
const desdeSegunda = (iso) => (dia(iso).getUTCDay() + 6) % 7;

/** Semana (de segunda a domingo) ou mês em que o dia está. */
export function periodoDe(visao, iso) {
  if (visao === 'semana') {
    const de = somarDias(iso, -desdeSegunda(iso));
    return { de, ate: somarDias(de, 6) };
  }
  const [a, m] = partes(iso);
  return { de: `${iso.slice(0, 7)}-01`, ate: new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10) };
}
/** O dia que abre o período anterior (-1) ou o próximo (1). */
export const vizinho = (visao, { de, ate }, passo) => periodoDe(visao, passo > 0 ? somarDias(ate, 1) : somarDias(de, -1)).de;
/** O calendário guarda de um mês atrás a seis meses à frente. */
export const temCalendario = ({ de, ate }, hoje) => ate >= somarDias(hoje, -DIAS_ANTES) && de <= somarDias(hoje, DIAS_DEPOIS);

export const DIAS_CURTOS = ingles ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const DIAS_SEMANA = ingles
  ? ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  : ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

/** "Terça, 5 de janeiro" ou "Tuesday, January 5". */
export function nomeDoDia(iso) {
  const [, m, d] = partes(iso);
  const semana = DIAS_SEMANA[desdeSegunda(iso)];
  return ingles ? `${semana}, ${MESES_LONGOS[m - 1]} ${d}` : `${semana[0].toUpperCase()}${semana.slice(1)}, ${d} de ${MESES_LONGOS[m - 1]}`;
}
/** "5 de janeiro" ou "January 5"; de outro ano, com o ano. */
export function diaPorExtenso(iso, hoje = hojeISO()) {
  const [a, m, d] = partes(iso);
  const outroAno = iso.slice(0, 4) !== hoje.slice(0, 4);
  if (ingles) return `${MESES_LONGOS[m - 1]} ${d}${outroAno ? `, ${a}` : ''}`;
  return `${d} de ${MESES_LONGOS[m - 1]}${outroAno ? ` de ${a}` : ''}`;
}
export function nomeDoPeriodo(visao, { de, ate }) {
  const [a, m, d] = partes(de);
  const [, m2, d2] = partes(ate);
  if (visao === 'mes') return ingles ? `${MESES_LONGOS[m - 1]} ${a}` : `${MESES_LONGOS[m - 1][0].toUpperCase()}${MESES_LONGOS[m - 1].slice(1)} de ${a}`;
  if (ingles) return m === m2 ? `${MESES[m - 1]} ${d} – ${d2}` : `${MESES[m - 1]} ${d} – ${MESES[m2 - 1]} ${d2}`;
  return m === m2 ? `${d} a ${d2} de ${MESES_LONGOS[m - 1]}` : `${d} ${MESES[m - 1]} a ${d2} ${MESES[m2 - 1]}`;
}
/** Os quadrados do mês, com null antes do dia 1 (a semana começa na segunda). */
export function casasDoMes({ de, ate }) {
  const casas = Array(desdeSegunda(de)).fill(null);
  for (let d = de; d <= ate; d = somarDias(d, 1)) casas.push(d);
  while (casas.length % 7) casas.push(null);
  return casas;
}

// ---------- Filtros ----------
export const MOSTRAR = [
  { valor: 'todos', rotulo: tr('Todos'), largura: -14 },
  { valor: 'quero', rotulo: tr('Quero jogar'), largura: 4 },
  { valor: 'sigo', rotulo: tr('Quem eu sigo'), largura: 8 },
];
// Ids do IGDB, os mesmos que a função "push" busca
export const FAMILIAS = [
  { valor: 'pc', rotulo: 'PC', ids: [6] },
  { valor: 'ps', rotulo: 'PlayStation', ids: [48, 167] },
  { valor: 'xb', rotulo: 'Xbox', ids: [49, 169] },
  { valor: 'ns', rotulo: 'Nintendo', ids: [130, 508] },
];
const NOMES_PLATAFORMAS = { 6: 'PC', 167: 'PS5', 48: 'PS4', 169: 'Xbox Series', 49: 'Xbox One', 508: 'Switch 2', 130: 'Switch' };
const ORDEM_PLATAFORMAS = [6, 167, 48, 169, 49, 508, 130];
export const plataformasDoLancamento = (ids) => ORDEM_PLATAFORMAS.filter((id) => ids?.includes(id)).map((id) => NOMES_PLATAFORMAS[id]).join(', ');

// nomes: gêneros e temas do IGDB que contam para cada opção
export const GENEROS = [
  { valor: 'rpg', rotulo: tr('RPG'), nomes: ['Role-playing (RPG)'] },
  { valor: 'acao', rotulo: tr('Ação'), nomes: ['Action', "Hack and slash/Beat 'em up"] },
  { valor: 'aventura', rotulo: tr('Aventura'), nomes: ['Adventure', 'Point-and-click'] },
  { valor: 'tiro', rotulo: tr('Tiro'), nomes: ['Shooter'] },
  { valor: 'plataforma', rotulo: tr('Plataforma#genero'), nomes: ['Platform'] },
  { valor: 'terror', rotulo: tr('Terror'), nomes: ['Horror'] },
  { valor: 'sobrevivencia', rotulo: tr('Sobrevivência'), nomes: ['Survival'] },
  { valor: 'luta', rotulo: tr('Luta'), nomes: ['Fighting'] },
  { valor: 'corrida', rotulo: tr('Corrida'), nomes: ['Racing'] },
  { valor: 'esporte', rotulo: tr('Esporte'), nomes: ['Sport'] },
  { valor: 'estrategia', rotulo: tr('Estratégia'), nomes: ['Strategy', 'Real Time Strategy (RTS)', 'Turn-based strategy (TBS)', 'Tactical', 'MOBA'] },
  { valor: 'simulacao', rotulo: tr('Simulação'), nomes: ['Simulator'] },
  { valor: 'puzzle', rotulo: tr('Puzzle'), nomes: ['Puzzle'] },
  { valor: 'indie', rotulo: tr('Indie'), nomes: ['Indie'] },
  { valor: 'arcade', rotulo: tr('Arcade'), nomes: ['Arcade', 'Pinball'] },
  { valor: 'ritmo', rotulo: tr('Ritmo'), nomes: ['Music'] },
  { valor: 'visual', rotulo: tr('Visual novel'), nomes: ['Visual Novel'] },
  { valor: 'cartas', rotulo: tr('Cartas e tabuleiro'), nomes: ['Card & Board Game', 'Quiz/Trivia'] },
];
export const nomeDoGenero = (nome) => GENEROS.find((g) => g.nomes.includes(nome))?.rotulo || nome || null;

// plataformas: 'minhas' ou os valores de FAMILIAS. empresa: { id, name }
export const SEM_FILTROS = { mostrar: 'todos', plataformas: [], generos: [], empresa: null, dlc: false };
export const contarFiltros = (f) => (f.mostrar !== 'todos') + !!f.plataformas.length + f.generos.length + !!f.empresa + !!f.dlc;

/** As plataformas da pessoa que o calendário tem. */
export const minhasNoCalendario = (minhas) => ORDEM_PLATAFORMAS.filter((id) => minhas?.includes(id));

const chave = (userId) => `quicksave-calendario-${userId}`;
/** Plataforma, gênero e DLC ficam guardados no aparelho; "Mostrar" e a empresa valem só enquanto a tela está aberta. */
export function filtrosGuardados(userId) {
  try {
    const f = JSON.parse(globalThis.localStorage?.getItem(chave(userId)) || 'null') || {};
    return {
      ...SEM_FILTROS,
      plataformas: (f.plataformas || []).filter((v) => v === 'minhas' || FAMILIAS.some((x) => x.valor === v)),
      generos: (f.generos || []).filter((v) => GENEROS.some((x) => x.valor === v)),
      dlc: f.dlc === true,
    };
  } catch {
    return SEM_FILTROS;
  }
}
export function guardarFiltros(userId, { plataformas, generos, dlc }) {
  try {
    globalThis.localStorage?.setItem(chave(userId), JSON.stringify({ plataformas, generos, dlc }));
  } catch {
    // Sem espaço ou bloqueado: na próxima vez, abre sem filtros
  }
}

function parametros(f, minhas) {
  const ids = f.plataformas.includes('minhas')
    ? minhasNoCalendario(minhas)
    : FAMILIAS.filter((x) => f.plataformas.includes(x.valor)).flatMap((x) => x.ids);
  return {
    p_show: f.mostrar,
    p_platforms: ids,
    p_tags: GENEROS.filter((g) => f.generos.includes(g.valor)).flatMap((g) => g.nomes),
    p_company: f.empresa?.id ?? null,
    p_dlc: f.dlc,
  };
}

// ---------- Banco ----------
const FALHOU = tr('Não foi possível abrir o calendário agora. Tente de novo.');

/** Jogos de cada dia do período, na ordem: Quero jogar, quem a pessoa segue, mais esperados. */
export async function jogosDoPeriodo({ de, ate }, filtros, minhas, porDia = 6) {
  const { data, error } = await supabase.rpc('release_list', { p_from: de, p_to: ate, p_per_day: porDia, ...parametros(filtros, minhas) });
  if (error) {
    console.warn('release_list:', error.message);
    return { erro: FALHOU, itens: [] };
  }
  return { itens: data || [] };
}

export async function contagemDosDias({ de, ate }, filtros, minhas) {
  const { data, error } = await supabase.rpc('release_days', { p_from: de, p_to: ate, ...parametros(filtros, minhas) });
  if (error) {
    console.warn('release_days:', error.message);
    return { erro: FALHOU, dias: [] };
  }
  return { dias: data || [] };
}

/** Próxima data dos jogos da minha lista Quero jogar: { [id do jogo]: 'AAAA-MM-DD' }. */
export async function datasDaMinhaLista() {
  const { data, error } = await supabase.rpc('my_release_dates');
  if (error) console.warn('my_release_dates:', error.message);
  return Object.fromEntries((data || []).map((x) => [x.game_id, x.day]));
}

/** Marca ou desmarca "Quero jogar". Devolve o status que ficou. */
export async function marcarQuero(userId, gameId, quer) {
  const atual = await meuRegistro(userId, gameId);
  if (quer) {
    if (atual) return { status: atual.status };
    const { data, error } = await supabase.rpc('prepare_release_game', { p_game: gameId });
    if (error || !data) {
      if (error) console.warn('prepare_release_game:', error.message);
      return { erro: tr('Não foi possível salvar agora. Tente de novo.') };
    }
    const r = await salvarRegistro(userId, gameId, { status: 'wishlist' });
    return r.erro ? { erro: r.erro } : { status: 'wishlist' };
  }
  if (!atual) return { status: null };
  if (atual.status !== 'wishlist') return { status: atual.status };
  // Com nota ou review, apagar perderia o que a pessoa escreveu
  if (atual.review || atual.rating != null) return { erro: tr('Este jogo tem nota ou review. Mude pela página do jogo.') };
  const r = await apagarRegistro(userId, gameId);
  return r.erro ? { erro: r.erro } : { status: null };
}

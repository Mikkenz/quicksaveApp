// "O que jogar": perguntas, respostas guardadas no celular e jogos passados.
// Quem escolhe os jogos é a função "igdb" (supabase/functions/igdb/jogar.ts).
import { supabase } from './supabase';
import { chamar } from './igdb';
import { tr } from './idioma';

export const RECENTE = [
  { valor: 'mais', rotulo: tr('Mais jogos assim') },
  { valor: 'diferente', rotulo: tr('Algo bem diferente') },
];
export const ORIGEM = [
  { valor: 'lista', rotulo: tr('Minha lista') },
  { valor: 'novos', rotulo: tr('Jogos novos') },
  { valor: 'todos', rotulo: tr('Os dois') },
];
export const CLIMA = [
  { valor: 'relaxar', rotulo: tr('Relaxar') },
  { valor: 'acao', rotulo: tr('Ação') },
  { valor: 'historia', rotulo: tr('Boa História') },
  { valor: 'desafio', rotulo: tr('Desafio') },
  { valor: 'susto', rotulo: tr('Levar Susto') },
  { valor: 'pensar', rotulo: tr('Pensar') },
];
export const GENEROS = [
  { valor: 'rpg', rotulo: tr('RPG') },
  { valor: 'aventura', rotulo: tr('Aventura') },
  { valor: 'plataforma', rotulo: tr('Plataforma#genero') },
  { valor: 'tiro', rotulo: tr('Tiro') },
  { valor: 'estrategia', rotulo: tr('Estratégia') },
  { valor: 'puzzle', rotulo: tr('Puzzle') },
  { valor: 'corrida', rotulo: tr('Corrida') },
  { valor: 'esporte', rotulo: tr('Esporte') },
  { valor: 'luta', rotulo: tr('Luta') },
  { valor: 'simulacao', rotulo: tr('Simulação') },
];
export const DURACAO = [
  { valor: 'curto', rotulo: tr('Até 10 horas') },
  { valor: 'medio', rotulo: tr('10 a 30 horas') },
  { valor: 'longo', rotulo: tr('Mais de 30 horas') },
];
export const COMPANHIA = [
  { valor: 'so', rotulo: tr('Só eu') },
  { valor: 'sofa', rotulo: tr('No mesmo sofá') },
  { valor: 'online', rotulo: tr('Online') },
];
export const AJUSTES = [
  { valor: 'conhecidos', rotulo: tr('Já joguei') },
  { valor: 'longos', rotulo: tr('Longos demais') },
  { valor: 'antigos', rotulo: tr('Antigos demais') },
  { valor: 'genero', rotulo: tr('Não curto o gênero') },
  { valor: 'visual', rotulo: tr('Não curto o visual') },
  { valor: 'dificeis', rotulo: tr('Difíceis demais') },
];
export const VISAO = [
  { valor: 'primeira', rotulo: tr('Primeira pessoa') },
  { valor: 'terceira', rotulo: tr('Terceira pessoa') },
  { valor: 'lado', rotulo: tr('2D ou de cima') },
];

export const SEM_RESPOSTAS = { recente: null, origem: 'todos', clima: [], generos: [], duracao: null, companhia: null, plataformas: [] };
export const SEM_AJUSTES = { ajustes: [], visao: null, parecido: null };

const chave = (userId) => `quicksave-o-que-jogar-${userId}`;

export function respostasGuardadas(userId) {
  try {
    const r = JSON.parse(globalThis.localStorage?.getItem(chave(userId)) || 'null');
    if (!r || !Array.isArray(r.plataformas) || !r.plataformas.length) return null;
    return { ...SEM_RESPOSTAS, ...r };
  } catch {
    return null;
  }
}

export function guardarRespostas(userId, respostas) {
  try {
    globalThis.localStorage?.setItem(chave(userId), JSON.stringify(respostas));
  } catch {
    // Sem espaço ou bloqueado: na próxima vez, responde de novo
  }
}

/** O jogo que a pessoa está jogando ou, se nenhum, o que zerou no último mês. */
export async function jogoRecente(userId) {
  const { data } = await supabase
    .from('logs')
    .select('status, rating, updated_at, games(igdb_id, name)')
    .eq('user_id', userId)
    .in('status', ['playing', 'finished'])
    .order('updated_at', { ascending: false })
    .limit(200);
  const mes = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const r =
    data?.find((x) => x.status === 'playing') ||
    data?.find((x) => x.status === 'finished' && (x.rating == null || x.rating >= 7) && new Date(x.updated_at).getTime() > mes);
  return r?.games || null;
}

/** Até 5 jogos para as respostas. fora: os que já apareceram; recusados: os cinco da última rodada. */
export async function pedirJogos(respostas, ajuste, { fora = [], recusados = [] } = {}) {
  const r = await chamar({
    acao: 'jogar',
    ...respostas,
    ajustes: ajuste.ajustes,
    visao: ajuste.visao,
    parecido: ajuste.parecido?.id || null,
    fora,
    recusados,
  });
  return r.erro ? { erro: r.erro } : { jogos: r.jogos || [] };
}

/** O jogo passado some por 30 dias. */
export async function passarJogo(userId, gameId) {
  const { error } = await supabase
    .from('suggestion_passes')
    .upsert({ user_id: userId, game_id: gameId, passed_at: new Date().toISOString() }, { onConflict: 'user_id,game_id' });
  if (error) console.warn('passarJogo:', error.message);
}

export async function desfazerPassar(userId, gameId) {
  const { error } = await supabase.from('suggestion_passes').delete().eq('user_id', userId).eq('game_id', gameId);
  if (error) console.warn('desfazerPassar:', error.message);
}

const rotulos = (opcoes, valores) => (valores || []).map((v) => opcoes.find((o) => o.valor === v)?.rotulo).filter(Boolean);

/** Por que o jogo apareceu. */
export function textoMotivo(motivo) {
  if (motivo?.tipo === 'parecido') return tr('Parecido com {0}', motivo.nome);
  if (motivo?.tipo === 'recente') return tr('Porque você jogou {0}', motivo.nome);
  if (motivo?.tipo === 'combina') {
    return tr('Combina com: {0}', [...rotulos(GENEROS, motivo.generos), ...rotulos(CLIMA, motivo.climas)].join(', '));
  }
  return tr('Bem avaliado nas suas plataformas');
}

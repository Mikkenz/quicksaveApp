import { supabase } from './supabase';

export const STATUS = [
  { valor: 'wishlist', rotulo: 'Quero', longo: 'Quero jogar' },
  { valor: 'playing', rotulo: 'Jogando', longo: 'Jogando' },
  { valor: 'finished', rotulo: 'Zerei', longo: 'Zerei' },
  { valor: 'dropped', rotulo: 'Larguei', longo: 'Larguei' },
];

export const VISIBILIDADE = [
  { valor: 'friends', rotulo: 'Amigos' },
  { valor: 'public', rotulo: 'Todos' },
];

export const rotuloStatus = (v) => STATUS.find((s) => s.valor === v)?.longo || v;

/**
 * Nota de 1 a 10 em estrelas, por extenso: "3,5 de 5 estrelas" (ou "3,5 estrelas", com curto).
 * Médias com casas decimais ficam com uma casa: 7,8 vira "3,9".
 */
export function textoEstrelas(valor, curto = false) {
  if (valor === null || valor === undefined) return '';
  const n = Math.round(Number(valor) * 5) / 10;
  const numero = String(n).replace('.', ',');
  if (!curto) return `${numero} de 5 estrelas`;
  if (n === 0.5) return 'meia estrela';
  return `${numero} ${n === 1 ? 'estrela' : 'estrelas'}`;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function dataCurta(iso, comAno = false) {
  if (!iso) return '';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return `${Number(d)} ${MESES[Number(m) - 1]}${comAno ? ` ${a}` : ''}`;
}

const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const NOMES_MESES = MESES;

/** Data respeitando o quanto a pessoa lembra: "12 mar 2019", "março de 2019" ou "2019". */
export function dataComPrecisao(iso, precisao = 'day') {
  if (!iso) return '';
  const [a, m] = String(iso).slice(0, 10).split('-');
  if (precisao === 'year') return a;
  if (precisao === 'month') return `${MESES_LONGOS[Number(m) - 1]} de ${a}`;
  return dataCurta(iso, true);
}

export async function meuRegistro(userId, gameId) {
  const { data } = await supabase.from('logs').select('*').eq('user_id', userId).eq('game_id', gameId).maybeSingle();
  return data;
}

export async function salvarRegistro(userId, gameId, campos) {
  const { data, error } = await supabase
    .from('logs')
    .upsert({ user_id: userId, game_id: gameId, ...campos }, { onConflict: 'user_id,game_id' })
    .select('*')
    .single();
  if (error) {
    console.warn('salvarRegistro:', error.message);
    return { erro: 'Não foi possível salvar agora. Tente de novo.' };
  }
  return { registro: data };
}

export async function apagarRegistro(userId, gameId) {
  const { error } = await supabase.from('logs').delete().eq('user_id', userId).eq('game_id', gameId);
  if (error) return { erro: 'Não foi possível apagar agora. Tente de novo.' };
  return {};
}

const COM_JOGO = '*, games(igdb_id, name, cover_image_id, first_release)';

export async function meusRegistros(userId, { status, comReview, limite = 50 } = {}) {
  let q = supabase.from('logs').select(COM_JOGO).eq('user_id', userId).order('updated_at', { ascending: false }).limit(limite);
  if (status) q = q.eq('status', status);
  if (comReview) q = q.not('review', 'is', null);
  const { data, error } = await q;
  if (error) console.warn('meusRegistros:', error.message);
  return data || [];
}

export async function estatisticasJogo(gameId) {
  const { data } = await supabase.rpc('game_stats', { p_game: gameId });
  return Array.isArray(data) ? data[0] : data;
}

export async function alternarFavorito(gameId) {
  const { data, error } = await supabase.rpc('toggle_favorite', { p_game: gameId });
  if (error) {
    if (error.message?.includes('favoritos_cheios')) return { erro: 'Você já tem 4 favoritos. Tire um no seu perfil para colocar este.' };
    return { erro: 'Não foi possível mudar os favoritos agora.' };
  }
  return { favorito: data };
}

export async function favoritosDe(userId) {
  const { data } = await supabase
    .from('favorites')
    .select('position, game_id, games(igdb_id, name, cover_image_id)')
    .eq('user_id', userId)
    .order('position');
  if (!data?.length) return [];
  // Capa que a pessoa escolheu no registro de cada favorito (se ela escolheu)
  const { data: capas } = await supabase
    .from('logs')
    .select('game_id, custom_cover')
    .eq('user_id', userId)
    .in('game_id', data.map((f) => f.game_id))
    .not('custom_cover', 'is', null);
  const porJogo = new Map((capas || []).map((c) => [c.game_id, c.custom_cover]));
  return data.map((f) => ({ ...f, custom_cover: porJogo.get(f.game_id) || null }));
}

import { supabase } from './supabase';
import { conferirDepois } from './conquistas';
import { MESES_LONGOS, decimal, diaEMes, ingles, tr } from './idioma';

// largura: em inglês, "Beat" cede espaço para "Dropped" caber em uma linha
export const STATUS = [
  { valor: 'wishlist', rotulo: tr('Quero'), longo: tr('Quero jogar') },
  { valor: 'playing', rotulo: tr('Jogando'), longo: tr('Jogando') },
  { valor: 'finished', rotulo: tr('Zerei'), longo: tr('Zerei'), largura: ingles ? -4 : 0 },
  { valor: 'dropped', rotulo: tr('Larguei'), longo: tr('Larguei'), largura: ingles ? 4 : 0 },
];

export const VISIBILIDADE = [
  { valor: 'friends', rotulo: tr('Amigos') },
  { valor: 'public', rotulo: tr('Todos#visibilidade') },
];

export const rotuloStatus = (v) => STATUS.find((s) => s.valor === v)?.longo || v;

/**
 * Nota de 1 a 10 em estrelas, por extenso: "3,5 de 5 estrelas" (ou "3,5 estrelas", com curto).
 * Médias com casas decimais ficam com uma casa: 7,8 vira "3,9".
 */
export function textoEstrelas(valor, curto = false) {
  if (valor === null || valor === undefined) return '';
  const n = Math.round(Number(valor) * 5) / 10;
  const numero = decimal(n);
  if (!curto) return tr('{0} de 5 estrelas', numero);
  if (n === 0.5) return tr('meia estrela');
  return `${numero} ${n === 1 ? tr('estrela') : tr('estrelas')}`;
}

export function dataCurta(iso, comAno = false) {
  if (!iso) return '';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return diaEMes(Number(d), Number(m), comAno ? a : null);
}

/** Data respeitando o quanto a pessoa lembra: "12 mar 2019", "março de 2019" ou "2019". */
export function dataComPrecisao(iso, precisao = 'day') {
  if (!iso) return '';
  const [a, m] = String(iso).slice(0, 10).split('-');
  if (precisao === 'year') return a;
  if (precisao === 'month') return tr('{0} de {1}', MESES_LONGOS[Number(m) - 1], a);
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
    return { erro: tr('Não foi possível salvar agora. Tente de novo.') };
  }
  conferirDepois();
  return { registro: data };
}

export async function apagarRegistro(userId, gameId) {
  const { error } = await supabase.from('logs').delete().eq('user_id', userId).eq('game_id', gameId);
  if (error) return { erro: tr('Não foi possível apagar agora. Tente de novo.') };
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

const PAGINA_TOTAIS = 1000; // o Supabase devolve no máximo 1000 linhas por pedido

/** Totais do perfil: todos os registros que você pode ver, sem limite de quantidade. null se falhar. */
export async function totaisDoPerfil(userId) {
  const reviews = supabase
    .from('logs')
    .select('game_id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .not('review', 'is', null)
    .neq('review', '');
  const contarJogos = async () => {
    const t = { jogos: 0, zerados: 0, horas: 0 };
    for (let de = 0; ; de += PAGINA_TOTAIS) {
      const { data, error } = await supabase
        .from('logs')
        .select('status, hours_played')
        .eq('user_id', userId)
        .neq('status', 'wishlist')
        .order('game_id')
        .range(de, de + PAGINA_TOTAIS - 1);
      if (error) throw error;
      for (const r of data) {
        t.jogos += 1;
        if (r.status === 'finished') t.zerados += 1;
        t.horas += r.hours_played || 0;
      }
      if (data.length < PAGINA_TOTAIS) return t;
    }
  };
  try {
    const [t, r] = await Promise.all([contarJogos(), reviews]);
    if (r.error) throw r.error;
    return { ...t, reviews: r.count ?? 0 };
  } catch (e) {
    console.warn('totaisDoPerfil:', e?.message);
    return null;
  }
}

export async function estatisticasJogo(gameId) {
  const { data } = await supabase.rpc('game_stats', { p_game: gameId });
  return Array.isArray(data) ? data[0] : data;
}

export async function alternarFavorito(gameId) {
  const { data, error } = await supabase.rpc('toggle_favorite', { p_game: gameId });
  if (error) {
    if (error.message?.includes('favoritos_cheios')) return { erro: tr('Você já tem 4 favoritos. Tire um no seu perfil para colocar este.') };
    return { erro: tr('Não foi possível mudar os favoritos agora.') };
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

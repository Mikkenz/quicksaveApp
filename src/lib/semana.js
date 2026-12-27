// "Sua semana": de sábado a segunda, a pessoa atualiza as horas totais dos jogos.
import { supabase } from './supabase';
import { salvarRegistro } from './registros';
import { camposPlataformas, plataformasDoRegistro } from './plataformas';
import { MESES, ingles, tr } from './idioma';

const DIA_MS = 86400000;
const FUSO_BRASIL_MS = 3 * 3600000; // horário de Brasília (sem horário de verão desde 2019)

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * Semana do card, ou null fora de sábado, domingo e segunda.
 * No sábado e no domingo é a semana atual; na segunda, a que acabou no domingo.
 * Devolve a segunda-feira que abre a semana ('AAAA-MM-DD').
 */
export function semanaDoResumo(agora = Date.now()) {
  const d = new Date(agora - FUSO_BRASIL_MS);
  const hoje = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const diaSemana = new Date(hoje).getUTCDay(); // 0 domingo ... 6 sábado
  if (![6, 0, 1].includes(diaSemana)) return null;
  const referencia = diaSemana === 1 ? hoje - DIA_MS : hoje;
  const voltar = (new Date(referencia).getUTCDay() + 6) % 7; // dias desde a segunda
  return iso(referencia - voltar * DIA_MS);
}

/** "23 a 29 nov" ou "30 nov a 6 dez". */
export function rotuloSemana(inicio) {
  const a = new Date(`${inicio}T12:00:00Z`);
  const b = new Date(a.getTime() + 6 * DIA_MS);
  const mesA = MESES[a.getUTCMonth()];
  const mesB = MESES[b.getUTCMonth()];
  if (ingles) return `${mesA} ${a.getUTCDate()}–${mesA === mesB ? '' : `${mesB} `}${b.getUTCDate()}`;
  return mesA === mesB
    ? `${a.getUTCDate()} a ${b.getUTCDate()} ${mesB}`
    : `${a.getUTCDate()} ${mesA} a ${b.getUTCDate()} ${mesB}`;
}

/** O card deve aparecer? (semana do card ainda não respondida nem dispensada) */
export async function semanaPendente(userId) {
  const semana = semanaDoResumo();
  if (!semana || !userId) return null;
  const { data, error } = await supabase
    .from('weekly_checkins')
    .select('status')
    .eq('user_id', userId)
    .eq('week_start', semana)
    .maybeSingle();
  if (error) {
    console.warn('semanaPendente:', error.message);
    return null;
  }
  return data ? null : semana;
}

export async function dispensarSemana(userId, semana) {
  const { error } = await supabase
    .from('weekly_checkins')
    .upsert({ user_id: userId, week_start: semana, status: 'dismissed' }, { onConflict: 'user_id,week_start' });
  if (error) console.warn('dispensarSemana:', error.message);
}

/** Blocos de horas do jogo: um por plataforma, ou um só com o total. */
export function partesDoRegistro(r) {
  const lista = r?.platform_hours?.length ? plataformasDoRegistro(r) : [{ id: null, name: null, hours: r?.hours_played ?? null }];
  return lista.map(({ id, name, hours }) => ({ id, name, salvo: hours, texto: String(hours ?? 0) }));
}

/**
 * Jogos da tela: os que estão como "Jogando" e os que já tiveram horas nesta semana
 * (ex.: zerado na quarta). Cada um com o total do começo da semana.
 */
export async function jogosDaSemana(userId, semana) {
  const [{ data: jogando }, { data: horas }] = await Promise.all([
    supabase
      .from('logs')
      .select('*, games(igdb_id, name, cover_image_id)')
      .eq('user_id', userId)
      .eq('status', 'playing')
      .order('updated_at', { ascending: false })
      .limit(30),
    supabase.from('weekly_hours').select('game_id, hours_start, hours_end').eq('user_id', userId).eq('week_start', semana),
  ]);
  const porJogo = new Map((horas || []).map((h) => [h.game_id, h]));
  const faltando = [...porJogo.keys()].filter((id) => !(jogando || []).some((l) => l.game_id === id));
  let outros = [];
  if (faltando.length) {
    const { data } = await supabase
      .from('logs')
      .select('*, games(igdb_id, name, cover_image_id)')
      .eq('user_id', userId)
      .in('game_id', faltando);
    outros = data || [];
  }
  return [...(jogando || []), ...outros].map((l) => {
    const h = porJogo.get(l.game_id);
    return {
      gameId: l.game_id,
      nome: l.games?.name || tr('Jogo'),
      capa: l.games?.cover_image_id || null,
      novo: false,
      statusInicial: l.status,
      inicio: h ? h.hours_start : l.hours_played ?? 0,
      totalSalvo: l.hours_played ?? 0,
      partes: partesDoRegistro(l),
      rating: l.rating ?? null,
      review: l.review || '',
      spoiler: Boolean(l.has_spoilers),
    };
  });
}

/**
 * Salva a semana: cada registro mexido, as horas da semana e o resumo no feed.
 * itens: [{ gameId, novo, statusInicial, status, inicio, total, partes, rating, review, spoiler, mexido }]
 */
export async function salvarSemana(userId, semana, itens) {
  for (const it of itens) {
    if (!it.mexido) continue;
    const campos = { status: it.status };
    if (it.partes.length > 1) Object.assign(campos, camposPlataformas(it.partes, true));
    else campos.hours_played = it.total;
    if (it.status === 'finished' || it.status === 'dropped') {
      campos.rating = it.rating;
      campos.review = it.review.trim() || null;
      campos.has_spoilers = it.spoiler;
    }
    const r = await salvarRegistro(userId, it.gameId, campos);
    if (r.erro) return { erro: tr('Não foi possível salvar {0}. Tente de novo.', it.nome) };
    if (it.total !== it.inicio || it.novo) {
      const { error } = await supabase.from('weekly_hours').upsert(
        { user_id: userId, game_id: it.gameId, week_start: semana, hours_start: it.inicio, hours_end: it.total, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,game_id,week_start' }
      );
      if (error) {
        console.warn('salvarSemana horas:', error.message);
        return { erro: tr('Não foi possível salvar as horas agora. Tente de novo.') };
      }
    }
  }
  const { error } = await supabase.rpc('publish_week', { p_week: semana });
  if (error) {
    console.warn('publish_week:', error.message);
    return { erro: tr('Não foi possível salvar a semana agora. Tente de novo.') };
  }
  return {};
}

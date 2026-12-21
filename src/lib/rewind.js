// Rewind: leitura para cada pessoa e controle do admin (supabase/migrations/009_rewind.sql).
import { supabase } from './supabase';
import { LOCAL, MESES_LONGOS, ingles, tr } from './idioma';

async function rpc(nome, args) {
  const { data, error } = await supabase.rpc(nome, args);
  if (error) {
    console.warn('rewind:', error.message);
    const msg = error.message || '';
    if (msg.includes('sem_acesso')) return { erro: tr('Só admins podem fazer isso.') };
    if (msg.includes('periodo_nao_encontrado')) return { erro: tr('Período não encontrado.') };
    if (msg.includes('rewind_periods_id_check')) return { erro: tr('Código inválido. Use 2026 (ano) ou 2026-11 (mês).') };
    return { erro: tr('Não foi possível fazer isso agora. Tente de novo.') };
  }
  return { dados: data };
}

export async function meusRewinds() {
  const r = await rpc('my_rewinds');
  return r.dados || [];
}

export async function abrirRewind(periodo) {
  const r = await rpc('rewind_view', { p_period: periodo });
  return (r.dados || [])[0] || null;
}

// ---------- Admin ----------
export async function periodosAdmin() {
  const r = await rpc('admin_rewind_periods');
  return r.dados || [];
}
export const criarPeriodo = (id, tipo, titulo, inicio, fim) =>
  rpc('admin_create_rewind_period', { p_id: id, p_kind: tipo, p_title: titulo, p_start: inicio, p_end: fim });
export const gerarRewind = (id) => rpc('admin_generate_rewind', { p_period: id });
export const publicarRewind = (id, publicar) => rpc('admin_publish_rewind', { p_period: id, p_publish: publicar });
export const apagarPeriodo = (id) => rpc('admin_delete_rewind_period', { p_period: id });

// ---------- Textos ----------
export { MESES_LONGOS as MESES };
export const MESES_CURTOS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

/** "2026" ou "novembro" (para frases como "Seu 2026"). */
export function nomeDoPeriodo(p) {
  if (!p) return '';
  if (p.kind === 'year') return String(p.starts_on).slice(0, 4);
  return MESES_LONGOS[Number(String(p.starts_on).slice(5, 7)) - 1];
}

/** O título vem do banco em português; em inglês, é montado pelo período. */
export function tituloDoPeriodo(p) {
  if (!ingles) return p.title;
  const ano = String(p.starts_on).slice(0, 4);
  return p.kind === 'year' ? `${ano} Rewind` : `${nomeDoPeriodo(p)} ${ano} Rewind`;
}

export const numero = (n) => Number(n || 0).toLocaleString(LOCAL);

/** Selo do perfil de jogador, por regras simples. No mensal, as metas são menores. */
export function perfilDeJogador(d, tipo) {
  const mes = tipo === 'month';
  const m = (anual, mensal) => (mes ? mensal : anual);
  if ((d.zerados || 0) >= m(5, 2) && d.zerados >= (d.jogos || 0) / 2) {
    return { chave: 'zerador', titulo: tr('Zerador'), descricao: tr('Começou, terminou. Você fecha o que abre.') };
  }
  if ((d.reviews || 0) >= m(5, 2)) {
    return { chave: 'critico', titulo: tr('Crítico'), descricao: tr('Sua opinião vem por escrito, e o pessoal lê.') };
  }
  if ((d.horas || 0) >= m(100, 30)) {
    return { chave: 'maratonista', titulo: tr('Maratonista'), descricao: tr('Controle na mão por horas e horas.') };
  }
  if ((d.generos_distintos || 0) >= m(6, 4)) {
    return { chave: 'explorador', titulo: tr('Explorador'), descricao: tr('De terror a corrida: você prova de tudo.') };
  }
  if ((d.quero_jogar || 0) >= m(10, 4)) {
    return { chave: 'colecionador', titulo: tr('Colecionador'), descricao: tr('A lista de "quero jogar" só cresce.') };
  }
  return { chave: 'tranquilo', titulo: tr('Jogador tranquilo'), descricao: tr('No seu ritmo, sem pressa nenhuma.') };
}

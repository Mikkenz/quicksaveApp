// Conversa com a Edge Function "igdb" (o app nunca fala direto com o IGDB).
import { supabase } from './supabase';
import { tr } from './idioma';

export async function chamar(corpo) {
  const { data, error } = await supabase.functions.invoke('igdb', { body: corpo });
  if (error) {
    let detalhe = null;
    try {
      detalhe = await error.context?.json?.();
    } catch {
      // sem corpo
    }
    console.warn('igdb falhou:', error.message, detalhe);
    return { erro: detalhe?.mensagem ? tr(detalhe.mensagem) : tr('Não foi possível buscar os jogos agora. Tente de novo.') };
  }
  if (data?.erro) return { erro: data.mensagem ? tr(data.mensagem) : tr('Não foi possível buscar os jogos agora.') };
  return data;
}

export async function buscarJogos(q) {
  const r = await chamar({ acao: 'buscar', q });
  return r.erro ? { erro: r.erro, itens: [] } : { itens: r.itens || [] };
}

export async function carregarJogo(id) {
  const r = await chamar({ acao: 'jogo', id: Number(id) });
  return r.erro ? { erro: r.erro } : { jogo: r.jogo };
}

/** Até 4 artes oficiais do jogo, para a capa pessoal do registro (só os ids das imagens). */
export async function capasDoJogo(id) {
  const r = await chamar({ acao: 'capas', id: Number(id) });
  return r.erro ? { erro: r.erro, capas: [] } : { capas: r.capas || [] };
}

/** Até 4 jogos parecidos, para o fim da aba "Sobre". Se falhar, a lista vem vazia. */
export async function parecidosDoJogo(id) {
  const r = await chamar({ acao: 'parecidos', id: Number(id) });
  return r.itens || [];
}

/** Menor preço em loja oficial de cada plataforma (GG.deals), para a aba "Loja". */
export async function precosDaLoja(id) {
  const r = await chamar({ acao: 'loja', id: Number(id) });
  return r.erro ? { erro: r.erro } : { itens: r.itens || [], em: r.em || null };
}

/** Atualiza a lista de plataformas no banco (a função só busca no IGDB se ela tiver mais de 30 dias). */
export async function sincronizarPlataformas() {
  return chamar({ acao: 'plataformas' });
}

/** Sugestão do dia. Com trocar, pede outra (até 3 por dia). */
const ESPERA_SUGESTAO_MS = 45000;

export async function sugestaoDoDia(trocar = false) {
  // A primeira sugestão monta a lista de jogos e pode demorar; sem resposta, desiste em vez de girar para sempre
  const limite = new Promise((resolve) =>
    setTimeout(() => resolve({ data: null, error: { message: 'tempo esgotado' } }), ESPERA_SUGESTAO_MS)
  );
  const { data, error } = await Promise.race([
    supabase.functions.invoke('igdb', { body: { acao: 'sugestao', trocar } }),
    limite,
  ]);
  if (error) {
    console.warn('sugestao falhou:', error.message);
    return { erro: tr('Não foi possível buscar a sugestão agora. Tente de novo.') };
  }
  // Com limite_trocas, a resposta traz a sugestão atual e a mensagem
  if (data?.erro) return { ...data, erro: data.mensagem ? tr(data.mensagem) : tr('Não foi possível buscar a sugestão agora.') };
  return data || {};
}

export async function dispensarSugestao() {
  return chamar({ acao: 'dispensar' });
}

/** Endereço da capa no servidor de imagens do IGDB. Tamanhos: t_cover_small, t_cover_big, t_720p */
export function urlCapa(imageId, tamanho = 't_cover_big') {
  return imageId ? `https://images.igdb.com/igdb/image/upload/${tamanho}/${imageId}.jpg` : null;
}

export function anoDe(data) {
  return data ? String(data).slice(0, 4) : null;
}

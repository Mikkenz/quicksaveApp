// Comunidades, tópicos, respostas, moderação e denúncias (supabase/migrations/006_comunidades.sql).
// Conversas ligadas e @ para marcar pessoas: 025_conversas_comunidades.sql.
import { supabase } from './supabase';
import { tr } from './idioma';

const MENSAGENS = {
  so_adultos: tr('No beta, só maiores de 18 anos podem criar comunidades, postar e responder.'),
  precisa_responsavel: tr('Para participar de comunidades, falta a autorização do seu responsável.'),
  limite_comunidades: tr('Você já criou 3 comunidades, que é o máximo.'),
  endereco_invalido: tr('O endereço precisa ter de 3 a 36 letras, números ou hífens.'),
  endereco_em_uso: tr('Esse endereço já está em uso. Escolha outro.'),
  comunidade_nao_encontrada: tr('Comunidade não encontrada.'),
  banido: tr('Você foi banido desta comunidade.'),
  dono_nao_sai: tr('Quem criou a comunidade não pode sair. Você pode apagá-la em Gerenciar.'),
  nao_e_membro: tr('Essa pessoa não participa da comunidade.'),
  limite_moderadores: tr('A comunidade já tem 5 moderadores.'),
  precisa_participar: tr('Toque em Participar para postar nesta comunidade.'),
  limite_topicos: tr('Você criou muitos tópicos na última hora. Tente de novo mais tarde.'),
  limite_respostas: tr('Você respondeu muitas vezes na última hora. Tente de novo mais tarde.'),
  topico_nao_encontrado: tr('Esse tópico não está mais disponível.'),
  resposta_nao_encontrada: tr('Essa resposta não está mais disponível.'),
  topico_trancado: tr('Este tópico foi trancado pela moderação.'),
  limite_denuncias: tr('Você enviou muitas denúncias na última hora. Tente de novo mais tarde.'),
  alvo_nao_encontrado: tr('Esse conteúdo não existe mais.'),
  acao_invalida: tr('Ação inválida.'),
  sem_acesso: tr('Você não tem acesso a isso.'),
  conta_suspensa: tr('Sua conta está suspensa: não é possível fazer isso agora.'),
};

function traduzir(error, padrao = tr('Não foi possível fazer isso agora. Tente de novo.')) {
  const msg = error?.message || '';
  const chave = Object.keys(MENSAGENS).find((k) => msg.includes(k));
  if (!chave) console.warn('comunidades:', msg);
  return chave ? MENSAGENS[chave] : padrao;
}

async function rpc(nome, args) {
  const { data, error } = await supabase.rpc(nome, args);
  if (error) return { erro: traduzir(error) };
  return { dados: data };
}

async function lista(nome, args) {
  const r = await rpc(nome, args);
  return r.erro ? [] : r.dados || [];
}

async function um(nome, args) {
  const r = await rpc(nome, args);
  return r.erro ? null : (r.dados || [])[0] || null;
}

export const TIPOS_TOPICO = [
  { valor: 'discussao', rotulo: tr('Discussão') },
  { valor: 'indicacao', rotulo: tr('Indicação') },
  { valor: 'pergunta', rotulo: tr('Pergunta') },
];
export const rotuloTipo = (v) => TIPOS_TOPICO.find((t) => t.valor === v)?.rotulo || v;

export const MOTIVOS_DENUNCIA = [
  { valor: 'spam', rotulo: tr('Spam ou propaganda') },
  { valor: 'ofensa', rotulo: tr('Ofensa ou assédio') },
  { valor: 'adulto', rotulo: tr('Conteúdo adulto') },
  { valor: 'spoiler', rotulo: tr('Spoiler sem aviso') },
  { valor: 'outro', rotulo: tr('Outro motivo') },
];
export const rotuloMotivo = (v) => MOTIVOS_DENUNCIA.find((m) => m.valor === v)?.rotulo || v;

/** "Jogos de Terror!" -> "jogos-de-terror" */
export function criarEndereco(nome) {
  return String(nome || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36)
    .replace(/-+$/g, '');
}

// ---------- Regras ----------
// Valem em todas as comunidades e ninguém edita. Ficam no app, não no banco.
export const REGRAS_FIXAS = [tr('Marque spoilers.'), tr('Respeite todo mundo.'), tr('Sem ódio nem difamação.')];
export const MAX_REGRAS = 10;
export const TAMANHO_REGRA = 150;

/** Regras do dono, guardadas uma por linha, viram lista (sem "1." ou "-" do começo). */
export function regrasDoTexto(texto) {
  return String(texto || '')
    .split(/\r?\n/)
    .map((s) => s.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim())
    .filter(Boolean);
}

/** Lista de regras do dono → texto para guardar (uma por linha, sem as vazias). */
export function textoDasRegras(lista) {
  return lista
    .map((s) => String(s).replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

// ---------- Comunidades ----------
export const criarComunidade = (nome, endereco, descricao, regras) =>
  rpc('create_community', { p_name: nome, p_slug: endereco, p_description: descricao, p_rules: regras });
export const editarComunidade = (id, nome, descricao, regras) =>
  rpc('update_community', { p_id: id, p_name: nome, p_description: descricao, p_rules: regras });
export const apagarComunidade = (id) => rpc('delete_community', { p_id: id });
export const participar = (id) => rpc('join_community', { p_id: id });
export const sairDaComunidade = (id) => rpc('leave_community', { p_id: id });
export const marcarVista = (id) => rpc('mark_community_seen', { p_id: id });
export const definirModerador = (id, pessoa, ligado) => rpc('set_moderator', { p_id: id, p_user: pessoa, p_on: ligado });
export const banir = (id, pessoa, motivo) => rpc('ban_member', { p_id: id, p_user: pessoa, p_reason: motivo || null });
export const desbanir = (id, pessoa) => rpc('unban_member', { p_id: id, p_user: pessoa });

export const comunidade = (endereco) => um('community_view', { p_slug: endereco });
export const buscarComunidades = (q) => lista('search_communities', { p_q: q });
export const comunidadesEmAlta = () => lista('trending_communities', { p_limit: 10 });
export const minhasComunidades = () => lista('my_communities');
export const membrosDaComunidade = (id) => lista('community_members_list', { p_id: id });
export const banidosDaComunidade = (id) => lista('community_bans_list', { p_id: id });

// ---------- Tópicos e respostas ----------
export const TOPICOS_POR_PAGINA = 20;

export const topicos = (comunidadeId, tipo, offset = 0) =>
  lista('community_posts_list', { p_community: comunidadeId, p_kind: tipo || null, p_offset: offset, p_limit: TOPICOS_POR_PAGINA });
export const topico = (id) => um('post_view', { p_id: id });
export const buscarTopicos = (q, comunidadeId) =>
  lista('search_posts', { p_q: q, p_community: comunidadeId || null, p_limit: 30 });
export const respostas = (id) => lista('post_replies', { p_post: id });

export const criarTopico = (comunidadeId, tipo, titulo, texto, jogos, spoiler = false) =>
  rpc('create_post', { p_community: comunidadeId, p_kind: tipo, p_title: titulo, p_body: texto, p_games: jogos, p_spoiler: spoiler });
export const editarTopico = (id, tipo, titulo, texto, jogos, spoiler = false) =>
  rpc('edit_post', { p_id: id, p_kind: tipo, p_title: titulo, p_body: texto, p_games: jogos, p_spoiler: spoiler });
export const apagarTopico = (id) => rpc('delete_post', { p_id: id });
/** respostaId: a mensagem respondida. Sem ela, começa uma conversa nova. */
export const responder = (topicoId, texto, jogos, spoiler = false, respostaId = null) =>
  rpc('create_reply', { p_post: topicoId, p_body: texto, p_games: jogos, p_spoiler: spoiler, ...(respostaId ? { p_reply_to: respostaId } : null) });
/** Sugestões do @: quem está na conversa, amigos e membros. */
export const pessoasParaMarcar = (comunidadeId, q, topicoId) =>
  lista('mention_people', { p_community: comunidadeId, p_q: q, p_post: topicoId || null });

/**
 * Respostas em ordem → conversas: [{ id, inicio, respostas }].
 * Se quem começou a conversa não aparece para você (bloqueio), a primeira resposta visível fica no lugar.
 */
export function agruparConversas(lista) {
  const conversas = new Map();
  for (const r of lista) {
    const chave = r.parent_id || r.id;
    const c = conversas.get(chave);
    if (c) c.respostas.push(r);
    else conversas.set(chave, { id: chave, inicio: r, respostas: [] });
  }
  return [...conversas.values()];
}
export const editarResposta = (id, texto, jogos, spoiler = false) =>
  rpc('edit_reply', { p_id: id, p_body: texto, p_games: jogos, p_spoiler: spoiler });
export const apagarResposta = (id) => rpc('delete_reply', { p_id: id });
export const curtirTopico = (id) => rpc('toggle_post_like', { p_id: id });
export const curtirResposta = (id) => rpc('toggle_reply_like', { p_id: id });
export const moderarTopico = (id, acao) => rpc('moderate_post', { p_id: id, p_action: acao });
export const moderarResposta = (id, acao) => rpc('moderate_reply', { p_id: id, p_action: acao });

// ---------- Denúncias ----------
export const denunciar = (tipo, alvo, motivo, detalhes) =>
  rpc('report_content', { p_type: tipo, p_target: String(alvo), p_reason: motivo, p_details: detalhes || null });
export const filaDeDenuncias = () => lista('reports_queue', { p_status: 'open' });
export const resolverDenuncia = (tipo, alvo, acao) => rpc('resolve_report', { p_type: tipo, p_target: alvo, p_action: acao });
export const resumoDenuncias = () => um('reports_summary');

// Amizades, grupos, feed, reações, comentários, curtidas e notificações.
// Tudo passa por funções do banco (supabase/migrations/004_social.sql), que checam quem pode o quê.
import { supabase } from './supabase';
import { conferirDepois } from './conquistas';
import { listasDosAmigos } from './listas';
import { diaEMes, tr } from './idioma';

const MENSAGENS = {
  precisa_responsavel: tr('Para fazer amizades e participar de grupos, falta a autorização do seu responsável.'),
  nao_disponivel: tr('Não é possível enviar pedido para essa pessoa agora.'),
  pessoa_nao_encontrada: tr('Pessoa não encontrada.'),
  limite_pedidos_dia: tr('Você já enviou muitos pedidos hoje. Tente de novo amanhã.'),
  limite_pedidos_pendentes: tr('Você tem muitos pedidos esperando resposta. Cancele alguns antes de enviar outros.'),
  pedido_nao_encontrado: tr('Esse pedido não existe mais.'),
  limite_grupos: tr('Você já criou 10 grupos, que é o máximo.'),
  so_amigos: tr('Só dá para convidar amigos para o grupo.'),
  grupo_cheio: tr('O grupo já tem 20 pessoas, contando os convites.'),
  convite_nao_encontrado: tr('Esse convite não existe mais.'),
  limite_comentarios: tr('Calma! Espere um pouco antes de comentar de novo.'),
  propria_review: tr('Você não pode curtir a sua própria review.'),
  sem_acesso: tr('Você não tem acesso a isso.'),
  limite_marcados: tr('Dá para marcar até 8 amigos por jogo.'),
  limite_marcacoes_dia: tr('Você já marcou muita gente hoje. Tente de novo amanhã.'),
  marcacao_nao_encontrada: tr('Essa marcação não existe mais.'),
  sem_registro: tr('Registre o jogo antes de marcar amigos.'),
  limite_indicacoes_vez: tr('Dá para enviar para até 20 de cada vez.'),
  limite_indicacoes_dia: tr('Você já enviou muitos jogos hoje. Tente de novo amanhã.'),
  indicacao_nao_enviada: tr('Você já enviou este jogo hoje para quem escolheu.'),
  conta_suspensa: tr('Sua conta está suspensa: não é possível fazer isso agora.'),
};

function traduzir(error, padrao = tr('Não foi possível fazer isso agora. Tente de novo.')) {
  const msg = error?.message || '';
  const chave = Object.keys(MENSAGENS).find((k) => msg.includes(k));
  if (!chave) console.warn('social:', msg);
  return chave ? MENSAGENS[chave] : padrao;
}

// O que pode liberar uma conquista ou cumprir uma missão da semana
const CONTAM = ['respond_friend_request', 'send_friend_request', 'add_comment'];

async function rpc(nome, args, padraoErro) {
  const { data, error } = await supabase.rpc(nome, args);
  if (error) return { erro: traduzir(error, padraoErro) };
  if (CONTAM.includes(nome)) conferirDepois();
  return { dados: data };
}

async function lista(nome, args) {
  const r = await rpc(nome, args);
  return r.erro ? [] : r.dados || [];
}

// ---------- Pessoas e amizades ----------
export const buscarPessoas = (q) => lista('search_profiles', { p_q: q });

export async function perfilPublico(username) {
  const r = await rpc('profile_view', { p_username: username });
  if (r.erro) return { erro: r.erro };
  return { perfil: (r.dados || [])[0] || null };
}

export const enviarPedido = (id) => rpc('send_friend_request', { p_user: id });
export const responderPedido = (id, aceitar) => rpc('respond_friend_request', { p_user: id, p_accept: aceitar });
export const desfazerAmizade = (id) => rpc('remove_friend', { p_user: id });
export const bloquear = (id) => rpc('block_user', { p_user: id });
export const desbloquear = (id) => rpc('unblock_user', { p_user: id });
export const meusAmigos = () => lista('my_friends');
export const pedidosDeAmizade = () => lista('friend_requests');
export const meusBloqueios = () => lista('my_blocks');

// ---------- Grupos ----------
export const criarGrupo = (nome, descricao) => rpc('create_group', { p_name: nome, p_description: descricao });
export const editarGrupo = (id, nome, descricao) => rpc('update_group', { p_group: id, p_name: nome, p_description: descricao });
export const convidarParaGrupo = (grupo, pessoa) => rpc('invite_to_group', { p_group: grupo, p_user: pessoa });
export const responderConvite = (grupo, aceitar) => rpc('respond_group_invite', { p_group: grupo, p_accept: aceitar });
export const sairDoGrupo = (grupo) => rpc('leave_group', { p_group: grupo });
export const tirarDoGrupo = (grupo, pessoa) => rpc('remove_group_member', { p_group: grupo, p_user: pessoa });
export const apagarGrupo = (grupo) => rpc('delete_group', { p_group: grupo });
export const avisosDoGrupo = (grupo, ligado) => rpc('set_group_notify', { p_group: grupo, p_on: ligado });
export const meusGrupos = () => lista('my_groups');
export const membrosDoGrupo = (grupo) => lista('group_members_list', { p_group: grupo });

// ---------- Feed ----------
export const POR_PAGINA = 20;

/** Atividades dos amigos, com as listas de jogos novas encaixadas pela data. ate: data da última atividade mostrada. */
export async function feedAmigos(antesDe, ate) {
  const [atividades, novas] = await Promise.all([
    lista('activity_feed', { p_scope: 'friends', p_before: antesDe || null, p_limit: POR_PAGINA }),
    listasDosAmigos(ate),
  ]);
  const quando = (i) => new Date(i.created_at).getTime();
  // Página cheia: as listas mais antigas que ela ficam para a próxima
  const limite = atividades.length === POR_PAGINA ? quando(atividades[atividades.length - 1]) : 0;
  const itens = [...atividades];
  for (const l of novas.filter((x) => quando(x) >= limite)) {
    const i = itens.findIndex((x) => quando(x) < quando(l));
    itens.splice(i < 0 ? itens.length : i, 0, l);
  }
  return itens;
}
export function feedGrupo(grupo, antesDe) {
  return lista('activity_feed', { p_scope: 'group', p_group: grupo, p_before: antesDe || null, p_limit: POR_PAGINA });
}
export function feedPessoa(userId, antesDe) {
  return lista('activity_feed', { p_scope: 'user', p_user: userId, p_before: antesDe || null, p_limit: POR_PAGINA });
}
export async function atividade(eventId) {
  const itens = await lista('activity_feed', { p_scope: 'event', p_event: eventId, p_limit: 1 });
  return itens[0] || null;
}

// ---------- Marcar amigos num jogo (024_marcar_amigos.sql) ----------
export const MAX_MARCADOS = 8;
export const companhiaNoJogo = (jogo) => lista('play_companions', { p_game: jogo });
export const amigosJogando = (jogo) => lista('friends_playing', { p_game: jogo });
export const marcarAmigos = (jogo, novos, tirados) => rpc('tag_friends', { p_game: jogo, p_add: novos, p_remove: tirados });
export const responderMarcacao = (jogo, pessoa, aceitar) => rpc('respond_play_tag', { p_game: jogo, p_user: pessoa, p_accept: aceitar });

// ---------- Enviar um jogo para amigos e grupos (037_indicar_jogos.sql) ----------
export const MAX_INDICACOES = 20;
export const indicarJogo = (jogo, amigos, grupos, mensagem) =>
  rpc('share_game', { p_game: jogo, p_friends: amigos, p_groups: grupos, p_message: mensagem });
export const indicacoesDoGrupo = (grupo) => lista('group_shares', { p_group: grupo });
export const apagarIndicacao = (id) => rpc('delete_game_share', { p_id: id });

// ---------- Reações e comentários ----------
export const REACOES = [
  { valor: 'curti', rotulo: tr('Curti') },
  { valor: 'quero', rotulo: tr('Quero jogar') },
  { valor: 'gg', rotulo: 'GG' },
];

export const reagir = (eventId, tipo) => rpc('react_to_event', { p_event: eventId, p_kind: tipo });
export const comentar = (eventId, texto, spoiler = false) =>
  rpc('add_comment', { p_event: eventId, p_body: texto, p_spoiler: spoiler });
export const apagarComentario = (id) => rpc('delete_comment', { p_id: id });
export const comentarios = (eventId) => lista('event_comments_list', { p_event: eventId });

// ---------- Reviews ----------
export const curtirReview = (dono, jogo) => rpc('toggle_review_like', { p_owner: dono, p_game: jogo });
export const reviewsDoJogo = (jogo) => lista('reviews_for_game', { p_game: jogo });
export const reviewsEmAlta = () => lista('trending_reviews', { p_limit: 10 });
export const jogosPopulares = () => lista('popular_games', { p_days: 7, p_limit: 12 });

// ---------- Notificações ----------
export const minhasNotificacoes = () => lista('my_notifications', { p_limit: 60 });
export const marcarNotificacoesLidas = () => rpc('mark_notifications_read');

export async function contagens() {
  const r = await rpc('badge_counts');
  const c = (r.dados || [])[0];
  return { notificacoes: c?.notifications || 0, pedidos: c?.friend_requests || 0, convites: c?.group_invites || 0 };
}

// ---------- Textos ----------
const VERBOS = {
  wishlisted: tr('quer jogar'),
  started: tr('começou'),
  finished: tr('zerou'),
  dropped: tr('largou'),
  rated: tr('avaliou'),
  reviewed: tr('escreveu sobre'),
  week: tr('jogou nesta semana'),
};
export const verboAtividade = (tipo) => VERBOS[tipo] || tr('registrou');

export function textoHoras(horas, tipo) {
  if (horas === null || horas === undefined) return null;
  const h = `${horas} h`;
  return tipo === 'dropped' ? tr('depois de {0}', h) : tr('em {0}', h);
}

/** "agora", "há 5 min", "há 3 h", "há 2 d" ou a data. */
export function tempoRelativo(iso) {
  if (!iso) return '';
  const seg = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seg < 60) return tr('agora');
  if (seg < 3600) return tr('há {0} min', Math.floor(seg / 60));
  if (seg < 86400) return tr('há {0} h', Math.floor(seg / 3600));
  if (seg < 86400 * 7) return tr('há {0} d', Math.floor(seg / 86400));
  const d = new Date(iso);
  const mesmoAno = d.getFullYear() === new Date().getFullYear();
  return diaEMes(d.getDate(), d.getMonth() + 1, mesmoAno ? null : d.getFullYear());
}

export function textoNotificacao(n) {
  const quem = n.actor_username ? `@${n.actor_username}` : tr('Alguém');
  switch (n.type) {
    case 'friend_request':
      return tr('{0} quer ser seu amigo.', quem);
    case 'friend_accepted':
      return tr('{0} aceitou seu pedido de amizade.', quem);
    case 'group_invite':
      return tr('{0} convidou você para o grupo {1}.', quem, n.group_name || '');
    case 'reaction':
      return tr('{0} reagiu à sua atividade{1}.', quem, n.game_name ? tr(' em {0}', n.game_name) : '');
    case 'comment':
      return tr('{0} comentou na sua atividade{1}.', quem, n.game_name ? tr(' em {0}', n.game_name) : '');
    case 'review_like':
      return tr('{0} curtiu sua review{1}.', quem, n.game_name ? tr(' de {0}', n.game_name) : '');
    case 'group_activity':
      return `${quem} ${verboAtividade(n.event_type)} ${n.game_name || tr('um jogo')}${n.group_name ? ` · ${n.group_name}` : ''}.`;
    case 'play_tag':
      return n.tag_status === 'accepted'
        ? tr('Você confirmou a marcação de {0} em {1}.', quem, n.game_name || tr('um jogo'))
        : tr('{0} marcou você em {1}.', quem, n.game_name || tr('um jogo'));
    case 'game_share':
      return `${tr('{0} indicou {1}{2}', quem, n.game_name || tr('um jogo'), n.group_name ? tr(' em {0}', n.group_name) : '')}${n.share_message ? `: "${n.share_message}"` : '.'}`;
    case 'play_tag_accepted':
      return tr('{0} confirmou a sua marcação em {1}.', quem, n.game_name || tr('um jogo'));
    case 'post_reply':
      return tr('{0} respondeu seu tópico{1}{2}.', quem, n.post_title ? ` "${n.post_title}"` : '', n.community_name ? tr(' em {0}', n.community_name) : '');
    case 'reply_reply':
      return tr('{0} respondeu sua mensagem{1}{2}.', quem, n.post_title ? tr(' no tópico "{0}"', n.post_title) : '', n.community_name ? tr(' em {0}', n.community_name) : '');
    case 'mention':
      return tr('{0} marcou você{1}{2}.', quem, n.post_title ? tr(' no tópico "{0}"', n.post_title) : '', n.community_name ? tr(' em {0}', n.community_name) : '');
    case 'mod_action':
      return tr('A moderação{0} removeu um conteúdo seu{1}.', n.community_name ? tr(' de {0}', n.community_name) : '', n.post_title ? tr(' no tópico "{0}"', n.post_title) : '');
    case 'rewind':
      return tr('Seu Rewind chegou! Toque para ver sua retrospectiva.');
    case 'wishlist_release':
      return tr('{0}, da sua lista Quero jogar, já saiu.', n.game_name || tr('Um jogo'));
    case 'company_release':
      return n.company_name
        ? tr('{0}, de {1}, já saiu.', n.game_name || tr('Um jogo'), n.company_name)
        : tr('{0} já saiu.', n.game_name || tr('Um jogo'));
    case 'report':
      return n.community_name ? tr('Nova denúncia para analisar em {0}.', n.community_name) : tr('Nova denúncia para analisar.');
    default:
      return tr('Novidade no Quicksave.');
  }
}

/** Para onde levar quem toca na notificação. */
export function destinoNotificacao(n) {
  if (n.type === 'report') return '/denuncias';
  if (n.type === 'rewind') return '/rewinds';
  if (n.post_id) return `/topico/${n.post_id}${n.reply_id ? `?resposta=${n.reply_id}` : ''}`;
  if (n.event_id) return `/atividade/${n.event_id}`;
  if (['review_like', 'play_tag', 'play_tag_accepted', 'game_share', 'company_release', 'wishlist_release'].includes(n.type) && n.game_id) return `/jogo/${n.game_id}`;
  if (n.type === 'group_invite' && n.group_id) return `/grupo/${n.group_id}`;
  if (n.actor_username) return `/u/${n.actor_username}`;
  return null;
}

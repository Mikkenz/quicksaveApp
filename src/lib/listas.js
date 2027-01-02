// Listas de jogos (supabase/migrations/031_listas.sql). As funções do banco checam quem pode ver e mudar.
import { supabase } from './supabase';
import { conferirDepois } from './conquistas';
import { tr } from './idioma';

export const MAX_JOGOS_LISTA = 100;

/** Página da lista no site. Só abre para listas de "Todos" (supabase/migrations/033_lista_publica.sql). */
export const linkDaLista = (id) => `https://quicksavegames.com.br/lista/${id}`;

const TODOS = { valor: 'public', rotulo: tr('Todos#visibilidade') };
/** Quem pode ver a lista. Menores de 18 não têm "Todos". */
export const visibilidadesDaLista = (menor) => [
  { valor: 'private', rotulo: tr('Só eu') },
  { valor: 'friends', rotulo: tr('Amigos') },
  ...(menor ? [] : [TODOS]),
];

const MENSAGENS = {
  nome_da_lista: tr('Dê um nome para a lista.'),
  limite_listas: tr('Você já criou 50 listas, que é o máximo.'),
  limite_jogos_lista: tr('A lista já tem 100 jogos, que é o máximo.'),
  lista_nao_encontrada: tr('Essa lista não está mais disponível.'),
  propria_lista: tr('Você não pode curtir a sua própria lista.'),
  precisa_responsavel: tr('Para curtir listas, falta a autorização do seu responsável.'),
  conta_suspensa: tr('Sua conta está suspensa: não é possível fazer isso agora.'),
};

async function rpc(nome, args) {
  const { data, error } = await supabase.rpc(nome, args);
  if (!error) {
    if (nome === 'save_list' || nome === 'set_list_game') conferirDepois();
    return { dados: data };
  }
  const msg = error.message || '';
  const chave = Object.keys(MENSAGENS).find((k) => msg.includes(k));
  if (!chave) console.warn('listas:', nome, msg);
  return { erro: chave ? MENSAGENS[chave] : tr('Não foi possível fazer isso agora. Tente de novo.') };
}

/** Cria (sem id) ou salva a lista. jogos: [{ id }] na ordem. Devolve o id em "dados". */
export const salvarLista = (id, { nome, descricao, visibilidade, numerada, jogos }) =>
  rpc('save_list', {
    p_id: id || null,
    p_name: nome,
    p_description: descricao,
    p_visibility: visibilidade,
    p_numbered: numerada,
    p_games: jogos.map((j) => j.id),
  });
export const apagarLista = (id) => rpc('delete_list', { p_id: id });
export const curtirLista = (id) => rpc('toggle_list_like', { p_list: id });
export const listasDaPessoa = (userId) => rpc('person_lists', { p_user: userId });
/** dados null = não existe ou a pessoa não pode ver. */
export const listaAberta = (id) => rpc('list_view', { p_id: id });
export const minhasListasDoJogo = (jogo) => rpc('my_lists_for_game', { p_game: jogo });
export const porNaLista = (lista, jogo, ligado) => rpc('set_list_game', { p_list: lista, p_game: jogo, p_on: ligado });

/** Listas novas dos amigos, da mais recente para a mais antiga, no formato do feed. */
export async function listasDosAmigos(ate) {
  const r = await rpc('lists_feed', { p_from: null, p_until: ate || null });
  return (r.dados || []).map((l) => ({ ...l, type: 'list' }));
}

export const quantosJogos = (n) => `${n} ${n === 1 ? tr('jogo') : tr('jogos')}`;
export const quantasCurtidas = (n) => `${n} ${n === 1 ? tr('curtida') : tr('curtidas')}`;

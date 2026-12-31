// Edge Function "push": envia as notificações da fila (push_outbox) para os celulares, pela Expo.
// Quem chama é o banco (pg_cron, a cada minuto, só quando há algo para enviar), com a senha PUSH_SECRET.
// Uma vez por dia o banco também pede { acao: 'calendario' }, que refaz o calendário (calendario.ts), e
// { acao: 'lancamentos' }, os avisos dos jogos que saíram (lancamentos.ts).
// Publicar sem exigir login (quem chama é o banco):
//   npx.cmd supabase functions deploy push --no-verify-jwt
// Segredos (Supabase > Edge Functions > Secrets):
//   PUSH_SECRET  a mesma senha guardada no Vault como "push_secret"

import { createClient } from 'npm:@supabase/supabase-js@2';
import { atualizarCalendario } from './calendario.ts';
import { avisarLancamentos } from './lancamentos.ts';

function chaveSecreta(): string {
  try {
    const chaves = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    if (chaves.default) return chaves.default;
  } catch {
    /* usa a chave antiga abaixo */
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, chaveSecreta(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';
const POR_VEZ = 300; // itens da fila por chamada
const MAX_POR_PESSOA = 4; // acima disso, vira "Você tem mais N avisos"

// Tipo do aviso → preferência que liga ou desliga
const CATEGORIA: Record<string, string> = {
  friend_request: 'friends',
  friend_accepted: 'friends',
  play_tag: 'friends',
  play_tag_accepted: 'friends',
  game_share: 'friends', // pelo grupo, vale a preferência dos grupos
  comment: 'comments',
  reaction: 'reactions',
  review_like: 'reactions',
  group_invite: 'groups',
  group_activity: 'groups',
  post_reply: 'groups',
  reply_reply: 'groups',
  mention: 'groups',
  mod_action: 'groups',
  report: 'groups',
  rewind: 'rewind',
  weekly: 'weekly',
  company_release: 'releases',
  wishlist_release: 'releases',
};
const PADRAO: Record<string, boolean> = { friends: true, comments: true, reactions: false, groups: true, weekly: true, rewind: true, releases: true };

type Idioma = 'pt' | 'en';

const VERBOS: Record<string, [string, string]> = {
  wishlisted: ['quer jogar', 'wants to play'],
  started: ['começou', 'started'],
  finished: ['zerou', 'beat'],
  dropped: ['largou', 'dropped'],
  rated: ['avaliou', 'rated'],
  reviewed: ['escreveu sobre', 'wrote about'],
  week: ['jogou nesta semana', 'played this week:'],
};

type Mensagem = { titulo: string; texto: string; url: string; categoria: string };

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
}

async function porId<T>(tabela: string, colunas: string, ids: (string | number)[], chave = 'id') {
  const unicos = [...new Set(ids.filter((x) => x !== null && x !== undefined))];
  if (!unicos.length) return new Map<string | number, T>();
  const { data, error } = await admin.from(tabela).select(colunas).in(chave, unicos);
  if (error) console.error(`push: ${tabela}:`, error.message);
  return new Map<string | number, T>((data ?? []).map((x: any) => [x[chave], x as T]));
}

const categoriaDe = (n: any) => (n.type === 'game_share' && n.group_id ? 'groups' : (CATEGORIA[n.type] ?? 'groups'));

/** Mesmos textos do sino do app (src/lib/social.js), com um título curto para a notificação. */
function montar(n: any, x: any, idioma: Idioma): Mensagem {
  const t = (pt: string, en: string) => (idioma === 'en' ? en : pt);
  const quem = x.ator ? `@${x.ator}` : t('Alguém', 'Someone');
  const jogo = x.jogo ? t(` em ${x.jogo}`, ` in ${x.jogo}`) : '';
  const categoria = categoriaDe(n);
  const destino = (url: string | null) => url ?? '/notificacoes';
  switch (n.type) {
    case 'weekly':
      return {
        titulo: t('Sua semana', 'Your week'),
        texto: t('Como foi sua semana de jogos? Atualize suas horas.', 'How was your week of games? Update your hours.'),
        url: '/semana',
        categoria: 'weekly',
      };
    case 'friend_request':
      return { titulo: t('Pedido de amizade', 'Friend request'), texto: t(`${quem} quer ser seu amigo.`, `${quem} wants to be your friend.`), url: '/amigos', categoria };
    case 'friend_accepted':
      return {
        titulo: t('Amizade aceita', 'Friend request accepted'),
        texto: t(`${quem} aceitou seu pedido de amizade.`, `${quem} accepted your friend request.`),
        url: destino(x.ator ? `/u/${x.ator}` : null),
        categoria,
      };
    case 'play_tag': {
      const nome = x.jogo ?? t('um jogo', 'a game');
      return { titulo: t('Marcaram você', 'You were tagged'), texto: t(`${quem} marcou você em ${nome}.`, `${quem} tagged you in ${nome}.`), url: '/notificacoes', categoria };
    }
    case 'play_tag_accepted': {
      const nome = x.jogo ?? t('um jogo', 'a game');
      return {
        titulo: t('Marcação confirmada', 'Tag confirmed'),
        texto: t(`${quem} confirmou a sua marcação em ${nome}.`, `${quem} confirmed your tag in ${nome}.`),
        url: destino(n.game_id ? `/jogo/${n.game_id}` : null),
        categoria,
      };
    }
    case 'game_share': {
      const nome = x.jogo ?? t('um jogo', 'a game');
      const recado = x.recado ? `: "${x.recado}"` : '.';
      return {
        titulo: x.grupo ?? t('Indicaram um jogo', 'Game recommendation'),
        texto: t(`${quem} indicou ${nome}${recado}`, `${quem} recommended ${nome}${recado}`),
        url: destino(n.game_id ? `/jogo/${n.game_id}` : null),
        categoria,
      };
    }
    case 'group_invite':
      return {
        titulo: t('Convite de grupo', 'Group invite'),
        texto: t(`${quem} convidou você para o grupo ${x.grupo ?? ''}.`, `${quem} invited you to the group ${x.grupo ?? ''}.`).replace(' .', '.'),
        url: destino(n.group_id ? `/grupo/${n.group_id}` : null),
        categoria,
      };
    case 'reaction':
      return {
        titulo: t('Nova reação', 'New reaction'),
        texto: t(`${quem} reagiu à sua atividade${jogo}.`, `${quem} reacted to your activity${jogo}.`),
        url: destino(n.event_id ? `/atividade/${n.event_id}` : null),
        categoria,
      };
    case 'comment':
      return {
        titulo: t('Novo comentário', 'New comment'),
        texto: t(`${quem} comentou na sua atividade${jogo}.`, `${quem} commented on your activity${jogo}.`),
        url: destino(n.event_id ? `/atividade/${n.event_id}` : null),
        categoria,
      };
    case 'review_like':
      return {
        titulo: t('Curtiram sua review', 'Your review got a like'),
        texto: t(`${quem} curtiu sua review${x.jogo ? ` de ${x.jogo}` : ''}.`, `${quem} liked your review${x.jogo ? ` of ${x.jogo}` : ''}.`),
        url: destino(n.game_id ? `/jogo/${n.game_id}` : null),
        categoria,
      };
    case 'group_activity': {
      const [pt, en] = VERBOS[x.tipoEvento] ?? ['registrou', 'logged'];
      return {
        titulo: x.grupo ?? t('Atividade no grupo', 'Group activity'),
        texto: `${quem} ${t(pt, en)} ${x.jogo ?? t('um jogo', 'a game')}.`,
        url: destino(n.event_id ? `/atividade/${n.event_id}` : null),
        categoria,
      };
    }
    case 'post_reply':
      return {
        titulo: t('Resposta no seu tópico', 'Reply to your topic'),
        texto: t(
          `${quem} respondeu${x.topico ? ` "${x.topico}"` : ' seu tópico'}${x.comunidade ? ` em ${x.comunidade}` : ''}.`,
          `${quem} replied to ${x.topico ? `"${x.topico}"` : 'your topic'}${x.comunidade ? ` in ${x.comunidade}` : ''}.`,
        ),
        url: destino(n.post_id ? `/topico/${n.post_id}${n.reply_id ? `?resposta=${n.reply_id}` : ''}` : null),
        categoria,
      };
    case 'reply_reply':
      return {
        titulo: t('Responderam você', 'New reply to you'),
        texto: t(
          `${quem} respondeu sua mensagem${x.topico ? ` no tópico "${x.topico}"` : ''}${x.comunidade ? ` em ${x.comunidade}` : ''}.`,
          `${quem} replied to your message${x.topico ? ` in the topic "${x.topico}"` : ''}${x.comunidade ? ` in ${x.comunidade}` : ''}.`,
        ),
        url: destino(n.post_id ? `/topico/${n.post_id}${n.reply_id ? `?resposta=${n.reply_id}` : ''}` : null),
        categoria,
      };
    case 'mention':
      return {
        titulo: t('Marcaram você', 'You were mentioned'),
        texto: t(
          `${quem} marcou você${x.topico ? ` no tópico "${x.topico}"` : ''}${x.comunidade ? ` em ${x.comunidade}` : ''}.`,
          `${quem} mentioned you${x.topico ? ` in the topic "${x.topico}"` : ''}${x.comunidade ? ` in ${x.comunidade}` : ''}.`,
        ),
        url: destino(n.post_id ? `/topico/${n.post_id}${n.reply_id ? `?resposta=${n.reply_id}` : ''}` : null),
        categoria,
      };
    case 'mod_action':
      return {
        titulo: t('Moderação', 'Moderation'),
        texto: t(
          `A moderação${x.comunidade ? ` de ${x.comunidade}` : ''} removeu um conteúdo seu${x.topico ? ` no tópico "${x.topico}"` : ''}.`,
          `The moderators${x.comunidade ? ` of ${x.comunidade}` : ''} removed something you posted${x.topico ? ` in the topic "${x.topico}"` : ''}.`,
        ),
        url: destino(n.post_id ? `/topico/${n.post_id}` : null),
        categoria,
      };
    case 'report':
      return {
        titulo: t('Nova denúncia', 'New report'),
        texto: x.comunidade
          ? t(`Nova denúncia para analisar em ${x.comunidade}.`, `New report to review in ${x.comunidade}.`)
          : t('Nova denúncia para analisar.', 'New report to review.'),
        url: '/denuncias',
        categoria,
      };
    case 'wishlist_release': {
      const nome = x.jogo ?? t('Um jogo', 'A game');
      return {
        titulo: t('Lançamento', 'New release'),
        texto: t(`${nome}, da sua lista Quero jogar, já saiu.`, `${nome}, from your Want to play list, is out now.`),
        url: destino(n.game_id ? `/jogo/${n.game_id}` : null),
        categoria,
      };
    }
    case 'company_release': {
      const nome = x.jogo ?? t('um jogo', 'a game');
      return {
        titulo: t('Lançamento', 'New release'),
        texto: x.empresa ? t(`${nome}, de ${x.empresa}, já saiu.`, `${nome}, from ${x.empresa}, is out now.`) : t(`${nome} já saiu.`, `${nome} is out now.`),
        url: destino(n.game_id ? `/jogo/${n.game_id}` : null),
        categoria,
      };
    }
    case 'rewind':
      return { titulo: t('Seu Rewind chegou', 'Your Rewind is here'), texto: t('Sua retrospectiva está pronta.', 'Your recap is ready.'), url: '/rewinds', categoria };
    default:
      return { titulo: 'Quicksave', texto: t('Novidade no Quicksave.', "There's something new on Quicksave."), url: '/notificacoes', categoria };
  }
}

/** Várias reações e curtidas viram uma só; acima de MAX_POR_PESSOA, um resumo. */
function agrupar(lista: Mensagem[], idioma: Idioma): Mensagem[] {
  const t = (pt: string, en: string) => (idioma === 'en' ? en : pt);
  const reacoes = lista.filter((m) => m.categoria === 'reactions');
  let saida = lista.filter((m) => m.categoria !== 'reactions');
  if (reacoes.length === 1) saida.push(reacoes[0]);
  if (reacoes.length > 1) {
    saida.push({
      titulo: t('Novas reações', 'New reactions'),
      texto: t(`Você recebeu ${reacoes.length} reações e curtidas.`, `You got ${reacoes.length} reactions and likes.`),
      url: '/notificacoes',
      categoria: 'reactions',
    });
  }
  if (saida.length > MAX_POR_PESSOA) {
    const resto = saida.length - (MAX_POR_PESSOA - 1);
    saida = [
      ...saida.slice(0, MAX_POR_PESSOA - 1),
      { titulo: 'Quicksave', texto: t(`Você tem mais ${resto} avisos novos.`, `You have ${resto} more new notifications.`), url: '/notificacoes', categoria: 'groups' },
    ];
  }
  return saida;
}

async function enviarParaExpo(mensagens: any[]) {
  const invalidos: string[] = [];
  for (let i = 0; i < mensagens.length; i += 100) {
    const lote = mensagens.slice(i, i + 100);
    try {
      const r = await fetch(EXPO_PUSH, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(lote),
      });
      const json = await r.json().catch(() => null);
      if (!r.ok) {
        console.error('push: Expo respondeu', r.status, JSON.stringify(json));
        continue;
      }
      (json?.data ?? []).forEach((ticket: any, j: number) => {
        if (ticket?.status === 'error') {
          console.warn('push: erro no envio', ticket?.details?.error, ticket?.message);
          if (ticket?.details?.error === 'DeviceNotRegistered') invalidos.push(lote[j].to);
        }
      });
    } catch (e) {
      console.error('push: falha ao falar com a Expo', (e as Error).message);
    }
  }
  // Celular desinstalou o app ou tirou a permissão: para de tentar
  if (invalidos.length) await admin.from('push_tokens').delete().in('token', invalidos);
  return invalidos.length;
}

Deno.serve(async (req) => {
  const segredo = Deno.env.get('PUSH_SECRET');
  if (!segredo || req.headers.get('x-push-secret') !== segredo) return resposta({ erro: 'sem_acesso' }, 401);

  const corpo = await req.json().catch(() => ({}));
  if (corpo?.acao === 'calendario') {
    try {
      const jogos = await atualizarCalendario(admin);
      console.log(`push: calendário, ${jogos} lançamentos`);
      return resposta({ jogos });
    } catch (e) {
      console.error('push: calendário:', (e as Error).message);
      return resposta({ erro: 'calendario' }, 502);
    }
  }
  if (corpo?.acao === 'lancamentos') {
    try {
      const criados = await avisarLancamentos(admin);
      console.log(`push: lançamentos, ${criados} avisos`);
      return resposta({ criados });
    } catch (e) {
      console.error('push: lançamentos:', (e as Error).message);
      return resposta({ erro: 'lancamentos' }, 502);
    }
  }

  const agora = new Date().toISOString();
  const { data: fila, error } = await admin
    .from('push_outbox')
    .select('id, user_id, notification_id, kind')
    .is('sent_at', null)
    .lte('send_after', agora)
    .order('id')
    .limit(POR_VEZ);
  if (error) {
    console.error('push: fila:', error.message);
    return resposta({ erro: 'fila' }, 500);
  }
  if (!fila?.length) return resposta({ enviados: 0 });

  // Marca antes de enviar: se o banco chamar de novo no meio, ninguém recebe duas vezes
  await admin.from('push_outbox').update({ sent_at: agora }).in('id', fila.map((f) => f.id));

  const pessoas = [...new Set(fila.map((f) => f.user_id))];
  const [{ data: tokens }, { data: prefs }] = await Promise.all([
    // Todas as colunas: o idioma (SQL 021) pode ainda não existir
    admin.from('push_tokens').select('*').in('user_id', pessoas),
    admin.from('notification_prefs').select('*').in('user_id', pessoas),
  ]);
  const prefsDe = new Map((prefs ?? []).map((p: any) => [p.user_id, p]));
  const ligado = (userId: string, categoria: string) => prefsDe.get(userId)?.[categoria] ?? PADRAO[categoria] ?? true;

  // Avisos do sino e o que eles citam
  const avisos = await porId<any>(
    'notifications',
    'id, user_id, type, read_at, actor_id, event_id, group_id, game_id, post_id, community_id, reply_id, company_id, share_id',
    fila.map((f) => f.notification_id),
  );
  const lista = [...avisos.values()];
  const [atores, eventos, grupos, topicos, comunidades, empresas, indicacoes] = await Promise.all([
    porId<any>('profiles', 'id, username', lista.map((n) => n.actor_id)),
    porId<any>('events', 'id, type, game_id', lista.map((n) => n.event_id)),
    porId<any>('groups', 'id, name', lista.map((n) => n.group_id)),
    porId<any>('community_posts', 'id, title', lista.map((n) => n.post_id)),
    porId<any>('communities', 'id, name', lista.map((n) => n.community_id)),
    porId<any>('companies', 'igdb_id, name', lista.map((n) => n.company_id), 'igdb_id'),
    porId<any>('game_shares', 'id, message, hidden_at', lista.map((n) => n.share_id)),
  ]);
  const jogos = await porId<any>('games', 'igdb_id, name', [
    ...lista.map((n) => n.game_id),
    ...[...eventos.values()].map((e) => e.game_id),
  ], 'igdb_id');

  // O texto só é escrito no fim, no idioma de cada celular
  type Aviso = (idioma: Idioma) => Mensagem;
  const porPessoa = new Map<string, Aviso[]>();
  for (const item of fila) {
    let aviso: Aviso;
    let categoria = 'weekly';
    if (item.kind === 'weekly') {
      aviso = (idioma) => montar({ type: 'weekly' }, {}, idioma);
    } else {
      const n = avisos.get(item.notification_id);
      if (!n || n.read_at) continue; // apagado ou já visto no app
      const ev = n.event_id ? eventos.get(n.event_id) : null;
      categoria = categoriaDe(n);
      const indicacao = indicacoes.get(n.share_id);
      const citados = {
        ator: atores.get(n.actor_id)?.username,
        jogo: jogos.get(n.game_id ?? ev?.game_id)?.name,
        tipoEvento: ev?.type,
        grupo: grupos.get(n.group_id)?.name,
        topico: topicos.get(n.post_id)?.title,
        comunidade: comunidades.get(n.community_id)?.name,
        empresa: empresas.get(n.company_id)?.name,
        recado: indicacao?.hidden_at ? null : indicacao?.message,
      };
      aviso = (idioma) => montar(n, citados, idioma);
    }
    if (!ligado(item.user_id, categoria)) continue;
    porPessoa.set(item.user_id, [...(porPessoa.get(item.user_id) ?? []), aviso]);
  }

  const mensagens: any[] = [];
  for (const [userId, lista] of porPessoa) {
    for (const celular of (tokens ?? []).filter((t: any) => t.user_id === userId)) {
      const idioma: Idioma = celular.language === 'en' ? 'en' : 'pt';
      for (const m of agrupar(lista.map((aviso) => aviso(idioma)), idioma)) {
        mensagens.push({ to: celular.token, title: m.titulo, body: m.texto, data: { url: m.url }, sound: 'default', channelId: 'avisos', priority: 'high' });
      }
    }
  }

  const removidos = mensagens.length ? await enviarParaExpo(mensagens) : 0;
  console.log(`push: ${fila.length} na fila, ${mensagens.length} enviadas, ${removidos} celulares removidos`);
  return resposta({ enviados: mensagens.length });
});

// Notificações no celular (push). Só no app Android: na web os avisos ficam no sino.
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { supabase } from './supabase';
import { idioma, tr } from './idioma';

export const PUSH_DISPONIVEL = Platform.OS === 'android' && Device.isDevice;
const CANAL = 'avisos';

// Padrão de quem nunca mexeu nas preferências (igual ao banco)
export const PREFS_PADRAO = { friends: true, comments: true, reactions: false, groups: true, weekly: true, rewind: true, releases: true };
export const TIPOS_AVISO = [
  { chave: 'friends', rotulo: tr('Amizades e marcações') },
  { chave: 'comments', rotulo: tr('Comentários') },
  { chave: 'reactions', rotulo: tr('Reações e curtidas') },
  { chave: 'groups', rotulo: tr('Grupos e comunidades') },
  { chave: 'weekly', rotulo: tr('Lembrete da semana') },
  { chave: 'rewind', rotulo: tr('Rewind pronto') },
  { chave: 'releases', rotulo: tr('Lançamentos de quem você segue') },
];

let tokenDesteCelular = null;

if (PUSH_DISPONIVEL) {
  // Com o app aberto, a notificação também aparece no topo da tela
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** 'granted', 'denied' ou 'undetermined'; podePedir = o Android ainda deixa perguntar. */
export async function statusPermissao() {
  if (!PUSH_DISPONIVEL) return { status: 'indisponivel', podePedir: false };
  const p = await Notifications.getPermissionsAsync();
  return { status: p.status, podePedir: p.canAskAgain !== false };
}

/**
 * Liga as notificações neste celular: pede a permissão (se "pedir") e cadastra o endereço.
 * Sem "pedir", só atualiza o cadastro de quem já tinha deixado.
 */
export async function ativarPush({ pedir = false } = {}) {
  if (!PUSH_DISPONIVEL) return { erro: 'indisponivel' };
  try {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: tr('Avisos'),
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#8d3da4',
    });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && pedir) ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return { erro: 'negado' };

    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: 'android' });
    if (error) {
      console.warn('register_push_token:', error.message);
      return { erro: 'falhou' };
    }
    tokenDesteCelular = token;
    // Os avisos deste celular chegam no idioma em que o app está
    const { error: erroIdioma } = await supabase.rpc('set_push_language', { p_token: token, p_language: idioma });
    if (erroIdioma) console.warn('set_push_language:', erroIdioma.message);
    return { ok: true };
  } catch (e) {
    console.warn('ativarPush:', e?.message || e);
    return { erro: 'falhou' };
  }
}

/** Ao sair da conta: este celular para de receber os avisos dela. */
export async function desativarPushDesteCelular() {
  if (!PUSH_DISPONIVEL) return;
  try {
    let token = tokenDesteCelular;
    if (!token) {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') return;
      token = (await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId })).data;
    }
    await supabase.rpc('unregister_push_token', { p_token: token });
    tokenDesteCelular = null;
  } catch (e) {
    console.warn('desativarPush:', e?.message || e);
  }
}

export async function minhasPrefs(userId) {
  const { data } = await supabase.from('notification_prefs').select('*').eq('user_id', userId).maybeSingle();
  return { ...PREFS_PADRAO, prompt_answered_at: null, ...(data || {}) };
}

export async function salvarPrefs(userId, campos) {
  const { error } = await supabase
    .from('notification_prefs')
    .upsert({ user_id: userId, ...campos, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) {
    console.warn('salvarPrefs:', error.message);
    return { erro: tr('Não foi possível salvar agora. Tente de novo.') };
  }
  return {};
}

/** Tocar numa notificação: abre a tela dela. Devolve a função que desliga o ouvinte. */
export function ouvirToques(abrir) {
  if (!PUSH_DISPONIVEL) return () => {};
  const urlDe = (resposta) => resposta?.notification?.request?.content?.data?.url;
  // App fechado: a notificação que abriu o app
  Notifications.getLastNotificationResponseAsync().then((r) => {
    const url = urlDe(r);
    if (!url) return;
    // Usada uma vez só: sem isso, a mesma tela abriria de novo
    Notifications.clearLastNotificationResponseAsync?.();
    abrir(url);
  });
  const ouvinte = Notifications.addNotificationResponseReceivedListener((r) => {
    const url = urlDe(r);
    if (url) abrir(url);
  });
  return () => ouvinte.remove();
}

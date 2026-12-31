// Idioma do app: português (como os textos estão escritos no código) ou inglês (src/lib/textos-en.js).
// O idioma é decidido uma vez, na abertura. Trocar em Minha conta recarrega o app.
//   tr('Salvar')                      texto simples
//   tr('Amigos ({0})', total)         com valores no meio
//   tr('Todos#visibilidade')          o que vem depois do # separa textos iguais com traduções diferentes
import { I18nManager, Platform } from 'react-native';
import { EN } from './textos-en';

// No Android, o localStorage vem do expo-sqlite (o mesmo do tema e da sessão)
if (Platform.OS !== 'web') {
  require('expo-sqlite/localStorage/install');
}

// Sem escolha salva, o app segue o idioma do celular. Com false, abre em português para todos.
export const SEGUIR_CELULAR = true;

const CHAVE = 'quicksave-idioma';

/** 'pt', 'en' ou null (nada escolhido: igual ao celular). */
function lerEscolha() {
  try {
    const v = globalThis.localStorage?.getItem(CHAVE);
    return v === 'pt' || v === 'en' ? v : null;
  } catch {
    return null;
  }
}

/** Português no celular em português; nos outros idiomas, inglês. */
function doCelular() {
  if (!SEGUIR_CELULAR) return 'pt';
  const codigo = Platform.OS === 'web' ? globalThis.navigator?.language : I18nManager.getConstants().localeIdentifier;
  return !codigo || /^pt\b|^pt_/i.test(codigo) ? 'pt' : 'en';
}

export const escolhaDeIdioma = lerEscolha();
export const idioma = escolhaDeIdioma || doCelular();
export const ingles = idioma === 'en';
export const LOCAL = ingles ? 'en-US' : 'pt-BR';

if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.lang = LOCAL;

export function tr(texto, ...valores) {
  let s = ingles ? EN[texto] : undefined;
  if (s === undefined) s = texto.replace(/#[a-z]+$/, '');
  return valores.length ? s.replace(/\{(\d)\}/g, (_, i) => valores[i] ?? '') : s;
}

/** Guarda a escolha (null = igual ao celular) e recarrega o app no novo idioma. */
export async function mudarIdioma(novo) {
  try {
    if (novo) globalThis.localStorage?.setItem(CHAVE, novo);
    else globalThis.localStorage?.removeItem(CHAVE);
  } catch {
    return;
  }
  if (Platform.OS === 'web') {
    window.location.reload();
    return;
  }
  try {
    await require('expo-updates').reloadAsync();
  } catch {
    // No Expo Go e no modo de desenvolvimento, o expo-updates não recarrega
    require('react-native').DevSettings?.reload?.();
  }
}

// ---------- Datas e números ----------
export const MESES = ingles
  ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  : ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const MESES_LONGOS = ingles
  ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  : ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "12 mar", "12 mar 2019" ou "Mar 12", "Mar 12, 2019" (mes de 1 a 12). */
export function diaEMes(dia, mes, ano) {
  const m = MESES[mes - 1];
  if (ingles) return `${m} ${dia}${ano ? `, ${ano}` : ''}`;
  return `${dia} ${m}${ano ? ` ${ano}` : ''}`;
}

/** "mar 2027" nos dois idiomas. */
export const mesEAno = (mes, ano) => `${MESES[mes - 1]} ${ano}`;

/** 4.5 vira "4,5" em português. */
export const decimal = (n) => (ingles ? String(n) : String(n).replace('.', ','));

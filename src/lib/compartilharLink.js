import { Platform, Share } from 'react-native';
import { copiarTexto } from './copiar';

/** Página pública do jogo no site. */
export const linkDoJogo = (id) => `https://quicksavegames.com.br/jogo/${id}`;

/** Abre o compartilhar do celular com o link. Sem ele (ex.: navegador de computador), copia. Devolve 'copiado', 'falhou' ou null. */
export async function compartilharLink(url, titulo) {
  try {
    if (Platform.OS !== 'web') {
      await Share.share({ message: `${titulo} ${url}` });
      return null;
    }
    if (navigator.share) {
      await navigator.share({ title: titulo, url });
      return null;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return null;
    console.warn('compartilharLink:', e?.message || e);
  }
  return (await copiarTexto(url)) ? 'copiado' : 'falhou';
}

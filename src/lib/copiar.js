import { Clipboard, Platform } from 'react-native';

/**
 * Copia um texto. Devolve true se deu certo.
 * O Clipboard do React Native é antigo e vai sair do pacote um dia: no próximo APK, trocar por expo-clipboard.
 */
export async function copiarTexto(texto) {
  try {
    if (Platform.OS === 'web') await navigator.clipboard.writeText(texto);
    else Clipboard.setString(texto);
    return true;
  } catch (e) {
    console.warn('copiar:', e?.message || e);
    return false;
  }
}

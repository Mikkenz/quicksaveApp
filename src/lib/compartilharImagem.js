import { useRef, useState } from 'react';
import { Platform } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { tr } from './idioma';

async function compartilharNaWeb(dataUri, nomeArquivo, titulo) {
  const blob = await (await fetch(dataUri)).blob();
  const arquivo = typeof File !== 'undefined' ? new File([blob], nomeArquivo, { type: 'image/png' }) : null;
  if (arquivo && navigator.canShare?.({ files: [arquivo] })) {
    await navigator.share({ files: [arquivo], title: titulo });
    return 'compartilhado';
  }
  // Sem compartilhar no navegador: baixa a imagem
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return 'baixado';
}

/**
 * Transforma um cartão (a View que recebe "ref") em imagem de 1080 de largura e abre o compartilhar.
 * semCapa: na web, se a capa do jogo não puder entrar na imagem, o cartão é desenhado de novo sem ela.
 */
export function useCompartilharImagem({ arquivo, altura, titulo, tituloCelular = titulo }) {
  const ref = useRef(null);
  const [semCapa, setSemCapa] = useState(false);
  const [estado, setEstado] = useState({ enviando: false, mensagem: null, erro: null });

  async function capturar() {
    return captureRef(ref, {
      format: 'png',
      quality: 1,
      width: 1080,
      height: altura,
      result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
      ...(Platform.OS === 'web' ? { useCORS: true } : null),
    });
  }

  async function compartilhar() {
    setEstado({ enviando: true, mensagem: null, erro: null });
    try {
      let uri;
      try {
        uri = await capturar();
      } catch (e) {
        if (Platform.OS !== 'web' || semCapa) throw e;
        // Na web, a capa de outro site pode bloquear a imagem: tenta de novo sem ela
        setSemCapa(true);
        await new Promise((r) => setTimeout(r, 150));
        uri = await capturar();
      }
      if (Platform.OS === 'web') {
        const r = await compartilharNaWeb(uri, arquivo, titulo);
        setEstado({ enviando: false, mensagem: r === 'baixado' ? tr('Imagem baixada.') : null, erro: null });
      } else {
        const Sharing = require('expo-sharing');
        if (!(await Sharing.isAvailableAsync())) throw new Error('compartilhar indisponível');
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: tituloCelular });
        setEstado({ enviando: false, mensagem: null, erro: null });
      }
    } catch (e) {
      if (e?.name === 'AbortError') {
        setEstado({ enviando: false, mensagem: null, erro: null });
        return;
      }
      console.warn('Compartilhar imagem:', e?.message || e);
      setEstado({ enviando: false, mensagem: null, erro: tr('Não foi possível gerar a imagem agora. Tente de novo.') });
    }
  }

  return { ref, semCapa, compartilhar, ...estado };
}

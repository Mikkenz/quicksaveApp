import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const carregar = (url) =>
  new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });

/** Encolhe a imagem no formato pedido e a aumenta aos poucos: o resultado é um desfoque suave, em qualquer navegador. */
async function desfocar(url, proporcao) {
  const img = await carregar(url);
  let tela = document.createElement('canvas');
  tela.width = 24;
  tela.height = Math.round(24 * proporcao);
  const escala = Math.max(tela.width / img.width, tela.height / img.height);
  const [w, h] = [img.width * escala, img.height * escala];
  tela.getContext('2d').drawImage(img, (tela.width - w) / 2, (tela.height - h) / 2, w, h);
  while (tela.width < 384) {
    const maior = document.createElement('canvas');
    maior.width = tela.width * 2;
    maior.height = tela.height * 2;
    const c = maior.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(tela, 0, 0, maior.width, maior.height);
    tela = maior;
  }
  return tela.toDataURL('image/jpeg', 0.9);
}

/**
 * Fundo desfocado para as imagens de compartilhar. No celular, o próprio Image desfoca (blurRadius);
 * na web, o desfoque do navegador não entra na imagem gerada, então ele é desenhado antes.
 */
export function useFundoDesfocado(url, proporcao) {
  const [uri, setUri] = useState(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !url) return undefined;
    let vale = true;
    setUri(null);
    desfocar(url, proporcao).then((u) => vale && setUri(u)).catch((e) => console.warn('fundo:', e?.message || e?.type));
    return () => {
      vale = false;
    };
  }, [url, proporcao]);
  return Platform.OS === 'web' ? { uri, blurRadius: 0 } : { uri: url, blurRadius: 14 };
}

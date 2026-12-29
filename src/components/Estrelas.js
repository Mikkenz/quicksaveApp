import { Pressable, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { textoEstrelas } from '../lib/registros';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

// Estrela de 5 pontas num quadrado 24 x 24, e a metade esquerda dela
const PONTOS = '12,1.6 14.9,8.3 22.4,8.9 16.7,13.8 18.5,21.2 12,17.3 5.5,21.2 7.3,13.8 1.6,8.9 9.1,8.3';
const METADE = '12,1.6 12,17.3 5.5,21.2 7.3,13.8 1.6,8.9 9.1,8.3';

/** Uma estrela: cheia (1), meia (0.5) ou vazia (0). */
function Estrela({ tamanho, cheia, cor }) {
  const { cores } = useTheme();
  const traco = tamanho < 18 ? 2.2 : 1.8;
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24">
      <Polygon points={PONTOS} fill={cor ? 'none' : cores.superficie} />
      {cheia > 0 ? <Polygon points={cheia === 1 ? PONTOS : METADE} fill={cor || cores.destaque} /> : null}
      <Polygon points={PONTOS} fill="none" stroke={cor || cores.borda} strokeWidth={traco} strokeLinejoin="round" />
    </Svg>
  );
}

const preenchimento = (valor, k) => (valor >= 2 * k ? 1 : valor === 2 * k - 1 ? 0.5 : 0);

/** Nota de 1 a 10 mostrada em 5 estrelas (meia estrela = 1). Sem nota, não mostra nada.
 * cor: uma cor só, para fundos que não são os do tema (ex.: Rewind). */
export function Estrelas({ valor, tamanho = 14, cor, style }) {
  if (valor === null || valor === undefined) return null;
  // Médias (ex.: 7,8) arredondam para a meia estrela mais próxima
  const v = Math.round(Number(valor));
  return (
    <View accessible role="img" aria-label={textoEstrelas(valor)} style={[{ flexDirection: 'row', gap: Math.max(1, tamanho / 8) }, style]}>
      {[1, 2, 3, 4, 5].map((k) => (
        <Estrela key={k} tamanho={tamanho} cheia={preenchimento(v, k)} cor={cor} />
      ))}
    </View>
  );
}

/**
 * Escolha da nota. Cada toque numa estrela: cheia, meia, vazia.
 * valor e onChange usam a escala de 1 a 10 (null = sem nota).
 */
export function SeletorEstrelas({ valor, onChange, tamanho = 36 }) {
  function tocar(k) {
    if (valor === 2 * k) onChange(2 * k - 1);
    else if (valor === 2 * k - 1) onChange(k === 1 ? null : 2 * k - 2);
    else onChange(2 * k);
  }

  // Leitor de tela: desliza para cima ou para baixo e a nota muda de meia em meia estrela
  function ajustar(evento) {
    const atual = valor || 0;
    if (evento.nativeEvent.actionName === 'increment') onChange(Math.min(10, atual + 1));
    if (evento.nativeEvent.actionName === 'decrement') onChange(atual <= 1 ? null : atual - 1);
  }

  return (
    <View
      accessible
      role="adjustable"
      aria-label={tr('Nota')}
      accessibilityValue={{ text: valor ? textoEstrelas(valor) : tr('Sem nota') }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={ajustar}
      style={{ flexDirection: 'row', gap: 2 }}
    >
      {[1, 2, 3, 4, 5].map((k) => (
        <Pressable
          key={k}
          onPress={() => tocar(k)}
          style={{ minWidth: ALVO_TOQUE, minHeight: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' }}
        >
          <Estrela tamanho={tamanho} cheia={preenchimento(valor || 0, k)} />
        </Pressable>
      ))}
    </View>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EspacoDoTeclado } from './ui';
import { useTheme } from '../theme';
import { tr } from '../lib/idioma';

const ABRIR_MS = 300;
const FECHAR_MS = 220;
const DESFOQUE = 8;

/**
 * Folha que sobe de baixo da tela, com um traço no topo. Tocar fora fecha.
 * O escuro do fundo aparece no lugar, aos poucos, enquanto só a folha se move.
 * rolar: false quando o conteúdo já tem a própria rolagem. aoSumir: depois que ela termina de fechar.
 */
export function Gaveta({ visivel, rotulo, onFechar, aoSumir, rolar = true, children }) {
  const { cores, borda } = useTheme();
  const insets = useSafeAreaInsets();
  const [montada, setMontada] = useState(visivel);
  const [altura, setAltura] = useState(0);
  const passo = useRef(new Animated.Value(0)).current;
  const sumiu = useRef(aoSumir);
  sumiu.current = aoSumir;

  if (visivel && !montada) setMontada(true);

  useEffect(() => {
    // Só começa a subir depois de saber a altura da folha
    if (!montada || (visivel && !altura)) return undefined;
    const animacao = Animated.timing(passo, {
      toValue: visivel ? 1 : 0,
      duration: visivel ? ABRIR_MS : FECHAR_MS,
      easing: visivel ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    });
    animacao.start(({ finished }) => {
      if (!finished || visivel) return;
      setMontada(false);
      setAltura(0);
      sumiu.current?.();
    });
    return () => animacao.stop();
  }, [visivel, montada, altura > 0, passo]);

  const espaco = { padding: 20, paddingTop: 14, paddingBottom: insets.bottom + 16, gap: 14 };
  return (
    <Modal visible={montada} transparent animationType="none" onRequestClose={onFechar} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: cores.fundoMenu, opacity: passo }]} />
      <EspacoDoTeclado style={{ justifyContent: 'flex-end' }}>
        <Pressable role="button" aria-label={tr('Fechar')} onPress={onFechar} style={{ flex: 1 }} />
        <Animated.View
          role="dialog"
          aria-modal
          aria-label={rotulo}
          onLayout={(e) => setAltura(e.nativeEvent.layout.height)}
          style={{
            maxHeight: '88%',
            backgroundColor: cores.fundo,
            borderTopWidth: borda.largura,
            borderColor: cores.borda,
            borderTopLeftRadius: 18,
            borderTopRightRadius: 18,
            opacity: altura ? 1 : 0,
            transform: [{ translateY: passo.interpolate({ inputRange: [0, 1], outputRange: [altura, 0] }) }],
          }}
        >
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginTop: 10, backgroundColor: cores.textoSuave }} />
          {rolar ? (
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={espaco} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          ) : (
            <View style={[espaco, { flexShrink: 1 }]}>{children}</View>
          )}
        </Animated.View>
      </EspacoDoTeclado>
    </Modal>
  );
}

/** Tela que fica atrás de uma gaveta: desfoca aos poucos quando ela abre. No Android, só do 12 em diante; antes, fica só o escuro. */
export function FundoDaGaveta({ desfocado, children }) {
  const [nivel, setNivel] = useState(0);
  const atual = useRef(0);

  useEffect(() => {
    const de = atual.current;
    const ate = desfocado ? DESFOQUE : 0;
    if (de === ate) return undefined;
    const duracao = desfocado ? ABRIR_MS : FECHAR_MS;
    const inicio = Date.now();
    let quadro;
    const andar = () => {
      const p = Math.min(1, (Date.now() - inicio) / duracao);
      atual.current = Math.round(de + (ate - de) * p);
      setNivel(atual.current);
      if (p < 1) quadro = requestAnimationFrame(andar);
    };
    quadro = requestAnimationFrame(andar);
    return () => cancelAnimationFrame(quadro);
  }, [desfocado]);

  return (
    <View collapsable={false} style={[{ flex: 1 }, nivel ? { filter: Platform.OS === 'web' ? `blur(${nivel}px)` : [{ blur: nivel }] } : null]}>
      {children}
    </View>
  );
}

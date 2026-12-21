import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Linking, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconePlay, IconeVoltar } from './icons';
import { urlCapa } from '../lib/igdb';
import { ALVO_TOQUE, palette, useTheme } from '../theme';
import { tr } from '../lib/idioma';

export const ALTURA_TOPO = 230;
const DURACAO_ZOOM_MS = 18000;

/**
 * Topo da página do jogo: a arte oficial do IGDB com um zoom lento (sem zoom para quem
 * pediu menos movimento no celular), o botão de voltar e, se houver, o botão do trailer.
 * Sem arte, fica o bloco de cor de sempre.
 */
export function TopoJogo({ jogo, onVoltar }) {
  const { cores, fonts } = useTheme();
  const escala = useRef(new Animated.Value(1)).current;
  const [semMovimento, setSemMovimento] = useState(true);
  const arte = jogo?.header_image_id ? urlCapa(jogo.header_image_id, 't_720p') : null;
  const trailer = jogo?.trailer_youtube_id || null;

  useEffect(() => {
    let ativo = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => ativo && setSemMovimento(v));
    const ouvinte = AccessibilityInfo.addEventListener('reduceMotionChanged', setSemMovimento);
    return () => {
      ativo = false;
      ouvinte.remove();
    };
  }, []);

  useEffect(() => {
    if (!arte || semMovimento) {
      escala.setValue(1);
      return undefined;
    }
    const zoom = Animated.loop(
      Animated.sequence([
        Animated.timing(escala, { toValue: 1.12, duration: DURACAO_ZOOM_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(escala, { toValue: 1, duration: DURACAO_ZOOM_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    zoom.start();
    return () => zoom.stop();
  }, [arte, semMovimento, escala]);

  return (
    <View style={{ height: ALTURA_TOPO, backgroundColor: '#3a0a18', borderBottomWidth: 3, borderColor: cores.borda, overflow: 'hidden' }}>
      {arte ? (
        <>
          <Animated.Image
            source={{ uri: arte }}
            accessible={false}
            resizeMode="cover"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ scale: escala }] }}
          />
          {/* Escurece um pouco para o botão de voltar e a capa se destacarem */}
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.25)' }} />
        </>
      ) : null}
      <SafeAreaView edges={['top']} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Pressable
          role="button"
          aria-label={tr('Voltar')}
          onPress={onVoltar}
          style={{ margin: 12, width: ALVO_TOQUE, height: ALVO_TOQUE, borderRadius: 22, borderWidth: 3, borderColor: palette.tinta, backgroundColor: palette.creme, alignItems: 'center', justifyContent: 'center' }}
        >
          <IconeVoltar cor={palette.tinta} tamanho={20} />
        </Pressable>
        {trailer ? (
          <Pressable
            role="link"
            aria-label={tr('Ver o trailer de {0} no YouTube', jogo?.name || tr('este jogo'))}
            onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${trailer}`)}
            style={{
              margin: 12,
              minHeight: ALVO_TOQUE,
              paddingHorizontal: 14,
              borderRadius: 22,
              borderWidth: 3,
              borderColor: palette.tinta,
              backgroundColor: palette.vermelho,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <IconePlay cor={palette.creme} tamanho={18} />
            <Text style={{ fontFamily: fonts.display, fontSize: 15, color: palette.creme }}>{tr('Trailer')}</Text>
          </Pressable>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

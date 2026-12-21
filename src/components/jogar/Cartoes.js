import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Platform, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Aviso, Botao, Cartao, LinkTexto, Rotulo } from '../ui';
import { Capa, Chip } from '../jogos';
import { anoDe, urlCapa } from '../../lib/igdb';
import { textoMotivo } from '../../lib/jogar';
import { listarPlataformas, rotuloPlataforma } from '../../lib/plataformas';
import { decimal, tr } from '../../lib/idioma';
import { adiantarJogo } from '../../lib/useJogo';
import { ALVO_TOQUE, useTheme } from '../../theme';

const LIMITE = 90; // quanto arrastar para valer
// Na web, a rolagem continua funcionando na vertical e o texto não é selecionado ao arrastar
const ARRASTAVEL = Platform.OS !== 'web' ? null : { touchAction: 'pan-y', userSelect: 'none', cursor: 'grab' };

/** Aparece no cartão enquanto ele é arrastado. lado: -1 esquerda, 1 direita. */
function Etiqueta({ texto, x, lado }) {
  const { cores, fonts, borda } = useTheme();
  const opacity = x.interpolate({
    inputRange: lado < 0 ? [-LIMITE, -20] : [20, LIMITE],
    outputRange: lado < 0 ? [1, 0] : [0, 1],
    extrapolate: 'clamp',
  });
  return (
    <Animated.View
      aria-hidden
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 16,
        [lado < 0 ? 'right' : 'left']: 16,
        opacity,
        borderWidth: borda.largura,
        borderColor: cores.borda,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: lado < 0 ? cores.superficie : cores.primario,
      }}
    >
      <Text style={{ fontFamily: fonts.display, fontSize: 18, color: lado < 0 ? cores.texto : cores.textoNoPrimario }}>{texto}</Text>
    </Animated.View>
  );
}

/** O cartão de um jogo. borrado: opacidade da capa borrada por cima da nítida; só no cartão de trás. */
function CartaoJogo({ jogo, plataformas, larguraArte, alturaArte, atras, borrado, textoVisivel }) {
  const { cores, fonts } = useTheme();
  const nomes = plataformas.filter((p) => jogo.plataformas?.includes(p.igdb_id)).map(rotuloPlataforma);
  const horas = jogo.horas ? decimal(jogo.horas >= 10 ? Math.round(jogo.horas) : jogo.horas) : null;
  return (
    <Cartao style={{ padding: 0 }}>
      <View style={{ height: alturaArte, alignItems: 'center', backgroundColor: '#3a0a18', borderTopLeftRadius: 11, borderTopRightRadius: 11, overflow: 'hidden' }}>
        <Capa imageId={jogo.cover_image_id} nome={jogo.name} largura={larguraArte} altura={alturaArte} tamanho="t_720p" style={{ borderWidth: 0, borderRadius: 0 }} />
        {borrado && jogo.cover_image_id ? (
          <Animated.Image
            source={{ uri: urlCapa(jogo.cover_image_id) }}
            blurRadius={12}
            fadeDuration={0}
            resizeMode="cover"
            style={{ position: 'absolute', top: 0, alignSelf: 'center', width: larguraArte, height: alturaArte, opacity: borrado }}
          />
        ) : null}
      </View>
      <View accessibilityLiveRegion={atras ? 'none' : 'polite'} style={{ padding: 14, borderTopWidth: 3, borderColor: cores.borda }}>
        <Animated.View style={{ gap: 6, opacity: textoVisivel }}>
          {jogo.na_lista ? <Rotulo>{tr('Na sua lista')}</Rotulo> : null}
          <Text role="heading" numberOfLines={2} style={{ fontFamily: fonts.display, fontSize: 22, lineHeight: 25, color: cores.texto }}>
            {jogo.name}
          </Text>
          <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: cores.textoSuave }}>
            {[anoDe(jogo.first_release), horas ? tr('cerca de {0} h', horas) : null].filter(Boolean).join(' · ')}
          </Text>
          <Text style={{ fontFamily: fonts.corpo, fontSize: 16, lineHeight: 21, color: cores.texto }}>{textoMotivo(jogo.motivo)}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
            {nomes.slice(0, 4).map((n) => (
              <Chip key={n} texto={n} />
            ))}
          </View>
        </Animated.View>
      </View>
    </Cartao>
  );
}

/** Um jogo por vez, com o próximo atrás. Arrastar para a esquerda passa e para a direita abre a página; os botões fazem o mesmo. */
export function Cartoes({ jogo, proximo, posicao, total, erro, ocupado, onPassar, onAbrir, onQuero, onDesfazer }) {
  const { width, height } = useWindowDimensions();
  const [plataformas, setPlataformas] = useState([]);
  const [semMovimento, setSemMovimento] = useState(false);
  const x = useMemo(() => new Animated.Value(0), [jogo.igdb_id]);
  const saindo = useRef(false);

  useEffect(() => {
    let ativo = true;
    listarPlataformas().then((l) => ativo && setPlataformas(l));
    AccessibilityInfo.isReduceMotionEnabled().then((v) => ativo && setSemMovimento(v));
    return () => {
      ativo = false;
    };
  }, []);

  // Ao trocar de jogo ou voltar da página dele, o cartão está no centro
  const espera = useRef(null);
  const centrar = useCallback(() => {
    clearTimeout(espera.current);
    x.setValue(0);
    saindo.current = false;
  }, [x]);
  useFocusEffect(centrar);

  // A página do jogo já abre com nome e capa
  useEffect(() => {
    adiantarJogo(jogo.igdb_id);
  }, [jogo.igdb_id]);

  // Animações sem o driver nativo: com ele, no Android, o cartão seguinte ficava preso fora da tela
  function sair(lado, depois) {
    if (saindo.current || ocupado) return;
    saindo.current = true;
    if (semMovimento) depois();
    else Animated.timing(x, { toValue: lado * (width + 160), duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => depois());
  }
  const passar = () => sair(-1, onPassar);
  const abrir = () =>
    sair(1, () => {
      onAbrir();
      // Volta ao centro já coberto pela página do jogo
      espera.current = setTimeout(centrar, 600);
    });

  // Enquanto o cartão sai da tela, os outros botões esperam
  const parado = (acao) => () => {
    if (!saindo.current) acao();
  };

  // O gesto é criado uma vez por jogo e sempre usa as ações mais novas
  const acoes = useRef({});
  acoes.current = { passar, abrir };
  const gesto = useMemo(() => {
    const voltar = () => Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        if (!saindo.current) x.setValue(g.dx);
      },
      onPanResponderRelease: (_, g) => {
        if (saindo.current) return;
        if (g.dx < -LIMITE) acoes.current.passar();
        else if (g.dx > LIMITE) acoes.current.abrir();
        if (!saindo.current) voltar();
      },
      onPanResponderTerminate: voltar,
    });
  }, [x]);

  // A capa ocupa a largura do cartão; em tela baixa ou larga, encolhe sem cortar
  const larguraCartao = Math.min(width, 720) - 54;
  const alturaArte = Math.round(Math.min(larguraCartao * (4 / 3), Math.max(260, Math.min(520, height - 460))));
  const larguraArte = Math.round(alturaArte * 0.75);
  const giro = x.interpolate({ inputRange: [-300, 300], outputRange: ['-14deg', '14deg'], extrapolate: 'clamp' });

  // O próximo jogo: escondido com o cartão parado. Para a esquerda, cresce e fica nítido; para a direita, só espia e some
  const curso = Math.min(width, 720) * 0.8;
  const deX = (inputRange, outputRange) => x.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
  const fundo = {
    opacity: deX([-40, 0, 40, curso * 0.6, curso], [1, 0, 1, 1, 0]),
    escala: semMovimento ? 1 : deX([-curso, 0, curso], [1, 0.8, 0.86]),
    borrado: deX([-curso, -curso * 0.3], [0, 1]),
    texto: deX([-curso, -curso * 0.5], [1, 0]),
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={{ minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Rotulo>{tr('{0} de {1}#passo', posicao, total)}</Rotulo>
        {onDesfazer ? <LinkTexto titulo={tr('Desfazer')} onPress={parado(onDesfazer)} /> : null}
      </View>
      <View>
        {/* As chaves mantêm o cartão de trás montado quando ele passa para a frente, sem piscar */}
        {proximo && proximo.igdb_id !== jogo.igdb_id ? (
          <Animated.View
            key={proximo.igdb_id}
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, opacity: fundo.opacity, transform: [{ translateX: 0 }, { rotate: '0deg' }, { scale: fundo.escala }] }}
          >
            <CartaoJogo jogo={proximo} plataformas={plataformas} larguraArte={larguraArte} alturaArte={alturaArte} atras borrado={fundo.borrado} textoVisivel={fundo.texto} />
          </Animated.View>
        ) : null}
        <Animated.View
          key={jogo.igdb_id}
          {...gesto.panHandlers}
          pointerEvents="auto"
          importantForAccessibility="auto"
          style={[{ position: 'relative', opacity: 1, transform: [{ translateX: x }, { rotate: giro }, { scale: 1 }] }, ARRASTAVEL]}
        >
          <CartaoJogo jogo={jogo} plataformas={plataformas} larguraArte={larguraArte} alturaArte={alturaArte} textoVisivel={1} />
          <Etiqueta texto={tr('Não')} x={x} lado={-1} />
          <Etiqueta texto={tr('Ver mais')} x={x} lado={1} />
        </Animated.View>
      </View>

      <Aviso>{erro}</Aviso>
      <Botao titulo={jogo.na_lista ? tr('Vou jogar') : tr('Quero jogar')} variante="destaque" onPress={parado(onQuero)} carregando={ocupado} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Botao titulo={tr('Não')} onPress={passar} style={{ flex: 1 }} accessibilityLabel={tr('Não quero {0}', jogo.name)} />
        <Botao titulo={tr('Ver mais')} onPress={abrir} style={{ flex: 1 }} accessibilityLabel={tr('{0}. Abrir a página do jogo', jogo.name)} />
      </View>
    </View>
  );
}

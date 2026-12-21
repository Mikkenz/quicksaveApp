import { useCallback, useRef, useState } from 'react';
import { Animated, PanResponder, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Botao, Titulo } from './ui';
import { SugestaoDoDia } from './SugestaoDoDia';
import { useAuth } from '../lib/auth';
import { dispensarSemana, rotuloSemana, semanaPendente } from '../lib/semana';
import { sombra, useTheme } from '../theme';
import { tr } from '../lib/idioma';

const DISTANCIA_PARA_DISPENSAR = 110;

/** Folha de trás da pilha: só a borda de um card, um pouco torta. */
function Folha({ deslocamento, giro }) {
  const { cores, borda } = useTheme();
  return (
    <View
      accessible={false}
      style={{
        position: 'absolute',
        top: deslocamento,
        left: deslocamento,
        right: 8 - deslocamento,
        bottom: 14 - deslocamento,
        borderWidth: borda.largura,
        borderColor: cores.borda,
        borderRadius: borda.raioCartao,
        backgroundColor: cores.superficie,
        transform: [{ rotate: giro }],
      }}
    />
  );
}

/** Card "Sua semana" no topo da pilha. Arrastar para o lado dispensa, como o "Agora não". */
function CardSemana({ semana, onDispensar }) {
  const { cores, fonts, borda } = useTheme();
  const x = useRef(new Animated.Value(0)).current;
  const saindo = useRef(false);

  function sair(direcao) {
    if (saindo.current) return;
    saindo.current = true;
    Animated.timing(x, { toValue: direcao * 600, duration: 220, useNativeDriver: true }).start(() => onDispensar());
  }

  const arrastar = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => x.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > DISTANCIA_PARA_DISPENSAR || Math.abs(g.vx) > 0.9) sair(g.dx > 0 ? 1 : -1);
        else Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    })
  ).current;

  const giro = x.interpolate({ inputRange: [-300, 0, 300], outputRange: ['-8deg', '0deg', '8deg'] });

  return (
    <Animated.View
      {...arrastar.panHandlers}
      style={[
        {
          backgroundColor: cores.primario,
          borderWidth: borda.largura,
          borderColor: cores.borda,
          borderRadius: borda.raioCartao,
          padding: 16,
          gap: 12,
          transform: [{ translateX: x }, { rotate: giro }],
        },
        sombra(cores, 4),
      ]}
    >
      <View style={{ gap: 2 }}>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, letterSpacing: 1.4, color: cores.textoNoPrimario }}>
          {tr('SUA SEMANA · {0}', rotuloSemana(semana).toUpperCase())}
        </Text>
        <Titulo nivel={2} style={{ color: cores.textoNoPrimario }}>{tr('O que você jogou?')}</Titulo>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Botao titulo={tr('Atualizar')} variante="destaque" onPress={() => router.push(`/semana?inicio=${semana}`)} />
        </View>
        <View style={{ flex: 1 }}>
          <Botao titulo={tr('Agora não')} onPress={() => sair(1)} />
        </View>
      </View>
    </Animated.View>
  );
}

/**
 * Topo da aba Amigos. De sábado a segunda, o card "Sua semana" fica por cima da sugestão do dia,
 * como uma pilha. Respondido ou dispensado, sai e mostra a sugestão.
 */
export function PilhaInicio() {
  const { sessao } = useAuth();
  const userId = sessao?.user?.id;
  const [semana, setSemana] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      semanaPendente(userId).then((s) => ativo && setSemana(s));
      return () => {
        ativo = false;
      };
    }, [userId])
  );

  if (!semana) return <SugestaoDoDia />;

  return (
    <View style={{ paddingBottom: 14, paddingRight: 8 }}>
      <Folha deslocamento={14} giro="2deg" />
      <Folha deslocamento={7} giro="-1deg" />
      <CardSemana
        key={semana}
        semana={semana}
        onDispensar={() => {
          setSemana(null);
          dispensarSemana(userId, semana);
        }}
      />
    </View>
  );
}

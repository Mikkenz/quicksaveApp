import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Cartao, Titulo } from './ui';
import {
  IconeAmigos, IconeAvancar, IconeBandeira, IconeCadeado, IconeCartucho, IconeControle, IconeEditar, IconeFormas, IconeGrupo,
  IconeLista, IconeMoeda, IconePrateleira, IconeRelogio, IconeTrofeu,
} from './icons';
import { conferirDepois, conquistasDaPessoa, destaques, useConquistas } from '../lib/conquistas';
import { LOCAL, tr } from '../lib/idioma';
import { useTheme } from '../theme';

const ICONES = {
  prateleira: IconePrateleira,
  trofeu: IconeTrofeu,
  bandeira: IconeBandeira,
  relogio: IconeRelogio,
  formas: IconeFormas,
  controle: IconeControle,
  cartucho: IconeCartucho,
  editar: IconeEditar,
  amigos: IconeAmigos,
  grupo: IconeGrupo,
  lista: IconeLista,
};

/** Medalha redonda: roxa quando liberada, apagada quando não. */
export function Medalha({ c, tamanho = 48 }) {
  const { cores, borda } = useTheme();
  const liberada = Boolean(c.unlocked_at);
  const Icone = c.icon ? ICONES[c.icon] || IconeTrofeu : IconeCadeado;
  return (
    <View
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
        borderWidth: borda.largura,
        borderColor: liberada ? cores.borda : cores.textoSuave,
        backgroundColor: liberada ? cores.primario : cores.fundo,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icone cor={liberada ? cores.textoNoPrimario : cores.textoSuave} tamanho={Math.round(tamanho * 0.5)} />
    </View>
  );
}

/** Moeda e número. mais: mostra como prêmio ("+20"). */
export function Moedas({ valor, mais, tamanho = 15, cor }) {
  const { cores, fonts } = useTheme();
  const tinta = cor || cores.texto;
  return (
    <View accessible aria-label={tr('{0} moedas', valor.toLocaleString(LOCAL))} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <IconeMoeda cor={tinta} tamanho={Math.round(tamanho * 1.25)} />
      <Text style={{ fontFamily: fonts.monoMedia, fontSize: tamanho, color: tinta }}>{mais ? '+' : ''}{valor.toLocaleString(LOCAL)}</Text>
    </View>
  );
}

function Quadro({ conquistas, total, moedas, onPress }) {
  const { cores, fonts } = useTheme();
  const quantas = conquistas.filter((c) => c.unlocked_at).length;
  const emDestaque = destaques(conquistas);
  return (
    <Pressable role="link" aria-label={tr('Conquistas: {0} de {1}', quantas, total)} onPress={onPress}>
      <Cartao style={{ gap: 12, paddingVertical: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Titulo nivel={3}>{tr('Conquistas')}</Titulo>
          {moedas != null ? <Moedas valor={moedas} /> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {emDestaque.map((c) => <Medalha key={c.id} c={c} />)}
          <Text style={{ flex: 1, textAlign: 'right', fontFamily: fonts.mono, fontSize: 13, color: cores.textoSuave }}>{tr('{0} de {1}#quantidade', quantas, total)}</Text>
          <IconeAvancar cor={cores.textoSuave} tamanho={20} />
        </View>
      </Cartao>
    </Pressable>
  );
}

/** No seu perfil: destaques, quantas liberou e o saldo de moedas. */
export function MinhasConquistas() {
  const dados = useConquistas();
  useFocusEffect(
    useCallback(() => {
      conferirDepois();
    }, [])
  );
  if (!dados) return null;
  return <Quadro conquistas={dados.conquistas} total={dados.conquistas.length} moedas={dados.moedas} onPress={() => router.push('/conquistas')} />;
}

/** No perfil de outra pessoa: some se ela não tem nenhuma ou se você não pode ver. */
export function ConquistasDaPessoa({ userId, nome }) {
  const [dados, setDados] = useState(null);
  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      conquistasDaPessoa(userId).then((d) => ativo && setDados(d));
      return () => {
        ativo = false;
      };
    }, [userId])
  );
  if (!dados?.conquistas.length) return null;
  return (
    <Quadro
      conquistas={dados.conquistas}
      total={Math.max(dados.total, dados.conquistas.length)}
      onPress={() => router.push({ pathname: '/conquistas', params: { pessoa: userId, nome } })}
    />
  );
}

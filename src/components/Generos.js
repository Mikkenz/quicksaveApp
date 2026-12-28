import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Botao, Texto, Titulo } from './ui';
import { CampoBusca } from './busca';
import { filtrarGeneros, generoDe } from '../lib/generos';
import { ALVO_TOQUE, sombra, useTheme } from '../theme';
import { tr } from '../lib/idioma';

export function IconeGenero({ genero, cor, tamanho = 24 }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={genero.tracos} />
    </Svg>
  );
}

// Nomes grandes ficam com a letra menor, para caber no quadro. largura: a parte de dentro das bordas.
const tamanhoDoNome = (nome, largura) => Math.min(12, largura / (nome.length * (nome.length <= 9 ? 0.63 : 0.6)));

/** Quadro com o ícone e o nome. Sem "genero", só o texto (o "Ver todos" da faixa). */
function QuadroGenero({ genero, texto, marcado, onPress, lado }) {
  const { cores, fonts, borda } = useTheme();
  const { width } = useWindowDimensions();
  // Na grade: um quarto da tela, sem as margens (48), o espaço entre os quadros (6) e as bordas
  const largura = lado ? lado - 4 : (Math.min(width, 720) - 42) / 4 - 6 - 2 * borda.largura;
  const nome = texto || genero.rotulo;
  const cheio = marcado || !genero;
  const cor = cheio ? cores.textoNoPrimario : cores.texto;
  return (
    <Pressable
      role="button"
      aria-label={nome}
      aria-pressed={marcado}
      onPress={onPress}
      style={[
        {
          width: lado || '100%',
          aspectRatio: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
          borderWidth: lado ? 2 : borda.largura,
          borderColor: cores.borda,
          borderRadius: 10,
          backgroundColor: cheio ? cores.primario : cores.superficie,
        },
        marcado ? sombra(cores, 3) : null,
      ]}
    >
      {genero ? <IconeGenero genero={genero} cor={cor} tamanho={lado ? 22 : 26} /> : null}
      <Text
        numberOfLines={genero ? 1 : 2}
        adjustsFontSizeToFit
        style={{ alignSelf: 'stretch', textAlign: 'center', fontFamily: fonts.display, fontSize: genero ? tamanhoDoNome(nome, largura) : 12, color: cor }}
      >
        {nome}
      </Text>
    </Pressable>
  );
}

/** Todos os gêneros, em quatro colunas, com a busca em cima. */
export function GradeGeneros({ valor, onEscolher }) {
  const [busca, setBusca] = useState('');
  const itens = filtrarGeneros(busca);
  return (
    <View style={{ gap: 16 }}>
      <CampoBusca valor={busca} onChange={setBusca} placeholder={tr('Buscar gênero')} />
      {itens.length === 0 ? <Texto suave style={{ fontSize: 15 }}>{tr('Nenhum gênero encontrado.')}</Texto> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -3 }}>
        {itens.map((g) => (
          <View key={g.valor} style={{ width: '25%', padding: 3 }}>
            <QuadroGenero genero={g} marcado={g.valor === valor} onPress={() => onEscolher(g.valor)} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Faixa que rola para o lado, até a borda da tela. aoVerTodos: mostra o último quadro. */
export function FaixaGeneros({ generos, onEscolher, aoVerTodos }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -20, flexGrow: 0 }}
      contentContainerStyle={{ gap: 6, paddingHorizontal: 20 }}
    >
      {generos.map((g) => <QuadroGenero key={g.valor} genero={g} lado={66} onPress={() => onEscolher(g.valor)} />)}
      {aoVerTodos ? <QuadroGenero texto={tr('Ver todos')} lado={66} onPress={aoVerTodos} /> : null}
    </ScrollView>
  );
}

/** Etiqueta roxa com o ícone e o nome do gênero. */
export function BotaoGenero({ valor, onPress, rotulo }) {
  const { cores, fonts, borda } = useTheme();
  const genero = generoDe(valor);
  if (!genero) return null;
  return (
    <Pressable
      role="button"
      aria-label={rotulo || genero.rotulo}
      onPress={onPress}
      style={{ alignSelf: 'flex-start', minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 10, backgroundColor: cores.primario }}
    >
      <IconeGenero genero={genero} cor={cores.textoNoPrimario} tamanho={20} />
      <Text style={{ fontFamily: fonts.display, fontSize: 15, color: cores.textoNoPrimario }}>{genero.rotulo}</Text>
    </Pressable>
  );
}

/** Gênero escolhido; tocar abre a grade para trocar, sem perder o que já foi digitado. */
export function CampoGenero({ valor, onChange }) {
  const { cores } = useTheme();
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <BotaoGenero valor={valor} rotulo={tr('Trocar o gênero: {0}', generoDe(valor)?.rotulo)} onPress={() => setAberto(true)} />
      <Modal visible={aberto} animationType="slide" onRequestClose={() => setAberto(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }} edges={['top', 'bottom', 'left', 'right']}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 16, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            <Titulo nivel={2}>{tr('Gênero')}</Titulo>
            <GradeGeneros
              valor={valor}
              onEscolher={(v) => {
                setAberto(false);
                onChange(v);
              }}
            />
            <Botao titulo={tr('Cancelar')} onPress={() => setAberto(false)} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

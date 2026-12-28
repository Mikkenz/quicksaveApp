import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Campo, Rotulo } from './ui';
import { SeletorJogos } from './SeletorJogos';
import { useTheme } from '../theme';
import { tr } from '../lib/idioma';

const ALTURA = 130;

/** Descrição numa caixa que cresce com o texto, para dar para ler tudo. */
export function CampoDescricao({ rotulo, value, onChangeText }) {
  const { borda } = useTheme();
  const [altura, setAltura] = useState(ALTURA);
  // No celular o campo cresce sozinho. No web a medida já conta a altura mínima, sem as bordas.
  const medir = (e) => setAltura(Math.max(ALTURA, Math.ceil(e.nativeEvent.contentSize.height) + 2 * borda.largura));
  return (
    <Campo
      rotulo={rotulo}
      value={value}
      onChangeText={onChangeText}
      maxLength={300}
      multiline
      altura={altura}
      onContentSizeChange={Platform.OS === 'web' ? medir : undefined}
      dica={`${value.length}/300`}
    />
  );
}

/** Jogo da comunidade: um só, opcional. valor: { id, name, cover } ou null. */
export function CampoJogo({ valor, onChange }) {
  const { cores, fonts, borda } = useTheme();
  const [buscando, setBuscando] = useState(false);
  if (valor || buscando) {
    return (
      <SeletorJogos
        valor={valor ? [valor] : []}
        maximo={1}
        rotulo={tr('Jogo (opcional)')}
        placeholder={tr('Buscar jogos')}
        acao={tr('Escolher')}
        autoFocus
        onChange={(l) => {
          setBuscando(false);
          onChange(l[0] || null);
        }}
      />
    );
  }
  return (
    <View style={{ gap: 6 }}>
      <Rotulo>{tr('Jogo (opcional)')}</Rotulo>
      <Pressable
        role="button"
        aria-label={tr('Escolher o jogo')}
        onPress={() => setBuscando(true)}
        style={{ minHeight: 56, borderWidth: borda.largura, borderStyle: 'dashed', borderColor: cores.borda, borderRadius: borda.raio, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: cores.texto }}>+</Text>
      </Pressable>
    </View>
  );
}

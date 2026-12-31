import { Text, View } from 'react-native';
import { Estrelas } from './Estrelas';
import { useTheme } from '../theme';

/** Um número com o nome embaixo, para o cartão de resumo das páginas de jogo e de desenvolvedora. */
export function Estatistica({ valor, rotulo, cor, estrelas }) {
  const { cores, fonts } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 22, color: cor || cores.texto }}>{valor}</Text>
      {estrelas ? <Estrelas valor={estrelas} tamanho={11} /> : null}
      <Text style={{ fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: cores.textoSuave }}>{rotulo}</Text>
    </View>
  );
}

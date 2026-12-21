import { View } from 'react-native';
import { Opcoes } from './jogos';
import { Rotulo } from './ui';
import { SEGUIR_CELULAR, escolhaDeIdioma, idioma, mudarIdioma, tr } from '../lib/idioma';

// Os nomes dos idiomas ficam sempre no próprio idioma, para a pessoa achar o seu
const OPCOES = [
  ...(SEGUIR_CELULAR ? [{ valor: 'celular', rotulo: tr('Igual ao celular') }] : []),
  { valor: 'pt', rotulo: 'Português' },
  { valor: 'en', rotulo: 'English' },
];

/** Idioma do app, em Minha conta. Trocar recarrega o app. */
export function EscolhaIdioma() {
  const atual = SEGUIR_CELULAR ? escolhaDeIdioma || 'celular' : idioma;
  return (
    <View style={{ gap: 8 }}>
      <Rotulo>{tr('Idioma')}</Rotulo>
      <Opcoes
        rotulo={tr('Idioma')}
        opcoes={OPCOES}
        valor={atual}
        onChange={(v) => v && v !== atual && mudarIdioma(v === 'celular' ? null : v)}
        colunas={SEGUIR_CELULAR ? 1 : 2}
      />
    </View>
  );
}

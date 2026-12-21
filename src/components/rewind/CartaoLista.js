import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Etiqueta } from '../comunidades';
import { tituloDoPeriodo } from '../../lib/rewind';
import { ALVO_TOQUE, palette, sombra, useTheme } from '../../theme';
import { tr } from '../../lib/idioma';

/** Cartão de um Rewind (lista e destaque no Início). */
export function CartaoRewindLista({ r, destaque }) {
  const { cores, fonts, borda } = useTheme();
  const corTexto = destaque ? palette.creme : cores.texto;
  const titulo = tituloDoPeriodo(r);
  return (
    <Pressable
      role="link"
      aria-label={`${destaque ? tr('Seu Rewind chegou: ') : ''}${titulo}${r.seen ? '' : tr(', novo')}${r.status === 'draft' ? tr(', rascunho') : ''}`}
      onPress={() => router.push(`/rewind/${r.id}`)}
      style={[
        {
          minHeight: ALVO_TOQUE,
          padding: 16,
          gap: 6,
          borderWidth: borda.largura,
          borderColor: cores.borda,
          borderRadius: borda.raioCartao,
          backgroundColor: destaque ? palette.roxo : cores.superficie,
        },
        sombra(cores, 4),
      ]}
    >
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        <Etiqueta texto={r.kind === 'year' ? tr('Rewind anual') : tr('Rewind mensal')} destaque={!destaque} />
        {r.seen ? null : <Etiqueta texto={tr('Novo')} />}
        {r.status === 'draft' ? <Etiqueta texto={tr('Rascunho (só admin)')} /> : null}
      </View>
      <Text style={{ fontFamily: fonts.display, fontSize: 22, color: corTexto }}>
        {destaque ? tr('{0} chegou', titulo) : titulo}
      </Text>
    </Pressable>
  );
}

import { Pressable, Text, TextInput, View } from 'react-native';
import { BotaoPequeno } from './social';
import { IconeCadeado, IconeFechar } from './icons';
import { MAX_REGRAS, REGRAS_FIXAS, TAMANHO_REGRA } from '../lib/comunidades';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

/** Regra fixa: com cadeado e fundo apagado, sem como editar. */
function RegraFixa({ texto }) {
  const { cores, fonts, borda } = useTheme();
  return (
    <View
      aria-label={tr('{0} Regra fixa, vale em todas as comunidades.', texto)}
      accessible
      style={{
        minHeight: ALVO_TOQUE,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        borderWidth: borda.largura,
        borderColor: cores.borda,
        borderRadius: 10,
        backgroundColor: cores.divisor,
      }}
    >
      <IconeCadeado cor={cores.texto} tamanho={18} />
      <Text style={{ flex: 1, fontFamily: fonts.corpo, fontSize: 16, color: cores.texto }}>{texto}</Text>
    </View>
  );
}

/**
 * Regras da comunidade na criação e em Gerenciar: as fixas, trancadas, e as do dono, uma por campo.
 * valor: lista de textos (só as do dono). onChange recebe a lista nova.
 */
export function EditorRegras({ valor, onChange }) {
  const { cores, fonts, borda } = useTheme();

  const mudar = (i, texto) => onChange(valor.map((r, j) => (j === i ? texto.replace(/\n/g, ' ') : r)));
  const tirar = (i) => onChange(valor.filter((_, j) => j !== i));

  return (
    <View role="group" aria-label={tr('Regras')} style={{ gap: 8 }}>
      {REGRAS_FIXAS.map((r) => <RegraFixa key={r} texto={r} />)}
      {valor.map((r, i) => (
        <View
          key={i}
          style={{
            minHeight: ALVO_TOQUE,
            flexDirection: 'row',
            alignItems: 'center',
            borderWidth: borda.largura,
            borderColor: cores.borda,
            borderRadius: 10,
            backgroundColor: cores.superficie,
          }}
        >
          <TextInput
            aria-label={tr('Regra {0}', REGRAS_FIXAS.length + i + 1)}
            value={r}
            onChangeText={(t) => mudar(i, t)}
            maxLength={Math.max(TAMANHO_REGRA, r.length)}
            placeholder={tr('Escreva uma regra')}
            placeholderTextColor={cores.textoSuave}
            autoFocus={!r && i === valor.length - 1}
            multiline
            style={{ flex: 1, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.corpo, fontSize: 16, color: cores.texto }}
          />
          <Pressable
            role="button"
            aria-label={tr('Tirar a regra {0}', REGRAS_FIXAS.length + i + 1)}
            onPress={() => tirar(i)}
            style={{ width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' }}
          >
            <IconeFechar cor={cores.texto} tamanho={18} />
          </Pressable>
        </View>
      ))}
      {valor.length < MAX_REGRAS ? (
        <View style={{ alignItems: 'flex-start' }}>
          <BotaoPequeno titulo={tr('+ Regra')} variante="primario" onPress={() => onChange([...valor, ''])} />
        </View>
      ) : null}
    </View>
  );
}

/** Regras numeradas na página da comunidade: as fixas primeiro, depois as do dono. */
export function ListaRegras({ regras = [] }) {
  const { cores, fonts } = useTheme();
  const todas = [...REGRAS_FIXAS, ...regras];
  return (
    <View role="list" style={{ gap: 6 }}>
      {todas.map((r, i) => (
        <View key={i} role="listitem" style={{ flexDirection: 'row', gap: 8 }}>
          <Text style={{ width: 22, fontFamily: fonts.monoMedia, fontSize: 15, lineHeight: 22, color: cores.texto }}>{i + 1}.</Text>
          <Text style={{ flex: 1, fontFamily: fonts.corpo, fontSize: 16, lineHeight: 22, color: cores.texto }}>{r}</Text>
        </View>
      ))}
    </View>
  );
}

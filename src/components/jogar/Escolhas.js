import { Pressable, Text, View } from 'react-native';
import { ALVO_TOQUE, sombra, useTheme } from '../../theme';

/** Botões em duas colunas. Com "maximo", dá para marcar vários; sem ele, só um. Tocar de novo desmarca. */
export function Escolhas({ opcoes, valor, onChange, rotulo, maximo }) {
  const { cores, fonts, borda } = useTheme();
  const cheio = maximo ? valor.length >= maximo : false;

  function tocar(v) {
    if (!maximo) onChange(valor === v ? null : v);
    else if (valor.includes(v)) onChange(valor.filter((x) => x !== v));
    else if (!cheio) onChange([...valor, v]);
  }

  return (
    <View role={maximo ? 'group' : 'radiogroup'} aria-label={rotulo} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {opcoes.map((o) => {
        const ativo = maximo ? valor.includes(o.valor) : valor === o.valor;
        return (
          <Pressable
            key={o.valor}
            role={maximo ? 'checkbox' : 'radio'}
            aria-checked={ativo}
            aria-disabled={cheio && !ativo}
            onPress={() => tocar(o.valor)}
            style={[
              {
                flexBasis: '46%',
                flexGrow: 1,
                minHeight: ALVO_TOQUE + 6,
                justifyContent: 'center',
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderWidth: borda.largura,
                borderColor: cores.borda,
                borderRadius: 10,
                backgroundColor: ativo ? cores.primario : cores.superficie,
              },
              ativo ? sombra(cores, 3) : null,
            ]}
          >
            <Text style={{ fontFamily: fonts.display, fontSize: 16, color: ativo ? cores.textoNoPrimario : cores.texto }}>{o.rotulo}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

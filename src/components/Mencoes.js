import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Avatar } from './social';
import { pessoasParaMarcar } from '../lib/comunidades';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

/**
 * Marcar pessoas digitando @. Devolve o que o campo de texto precisa (campo) e a lista de sugestões.
 * Quem pode ser marcado é decidido no banco (supabase/migrations/025_conversas_comunidades.sql).
 */
export function useMencoes({ texto, setTexto, comunidadeId, topicoId }) {
  const ref = useRef(null);
  const saida = useRef(null);
  const [cursor, setCursor] = useState(null);
  const [focado, setFocado] = useState(false);
  const [pessoas, setPessoas] = useState([]);

  const ate = cursor === null ? texto.length : Math.min(cursor, texto.length);
  // Um @ no começo ou depois de espaço ou pontuação; e-mails (nome@site) não abrem a lista
  const achado = focado && comunidadeId ? /(?:^|[^A-Za-z0-9_.@])@([^\s@]{0,20})$/.exec(texto.slice(0, ate)) : null;
  const busca = achado ? achado[1].toLowerCase() : null;

  useEffect(() => {
    if (busca === null) {
      setPessoas([]);
      return undefined;
    }
    let ativo = true;
    const espera = setTimeout(async () => {
      const lista = await pessoasParaMarcar(comunidadeId, busca, topicoId);
      if (ativo) setPessoas(lista);
    }, 150);
    return () => {
      ativo = false;
      clearTimeout(espera);
    };
  }, [busca, comunidadeId, topicoId]);

  useEffect(() => () => clearTimeout(saida.current), []);

  function escolher(pessoa) {
    if (busca === null) return;
    const inicio = ate - busca.length - 1;
    const marca = `@${pessoa.username} `;
    const posicao = inicio + marca.length;
    setTexto(texto.slice(0, inicio) + marca + texto.slice(ate).replace(/^ /, ''));
    setCursor(posicao);
    setPessoas([]);
    // Depois que o texto novo entrar no campo, o cursor vai para logo depois do nome
    setTimeout(() => {
      const campo = ref.current;
      if (!campo) return;
      campo.focus();
      if (campo.setSelection) campo.setSelection(posicao, posicao);
      else campo.setSelectionRange?.(posicao, posicao);
    }, 50);
  }

  return {
    ref,
    campo: {
      ref,
      onSelectionChange: (e) => setCursor(e.nativeEvent.selection.end),
      onFocus: () => {
        clearTimeout(saida.current);
        setFocado(true);
      },
      // Espera um pouco: na web, tocar numa sugestão tira o foco do campo antes do toque valer
      onBlur: () => {
        saida.current = setTimeout(() => setFocado(false), 200);
      },
    },
    pessoas: busca === null ? [] : pessoas,
    escolher,
  };
}

/** Sugestões de quem marcar. Só aparece enquanto a pessoa digita um @. */
export function ListaMencoes({ mencoes, style }) {
  const { cores, fonts, borda } = useTheme();
  if (!mencoes.pessoas.length) return null;
  return (
    <View style={[{ maxHeight: 156, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 12, backgroundColor: cores.superficie, overflow: 'hidden' }, style]}>
      <ScrollView keyboardShouldPersistTaps="handled">
        {mencoes.pessoas.map((p) => (
          <Pressable
            key={p.id}
            role="button"
            aria-label={tr('Marcar @{0}', p.username)}
            onPress={() => mencoes.escolher(p)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: ALVO_TOQUE, paddingHorizontal: 12, backgroundColor: pressed ? cores.divisor : 'transparent' })}
          >
            <Avatar url={p.avatar_url} nome={p.username} tamanho={28} />
            <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 14, color: cores.texto }} numberOfLines={1}>
              @{p.username}
              {p.display_name && p.display_name.toLowerCase() !== p.username ? (
                <Text style={{ fontFamily: fonts.corpo, fontSize: 14, color: cores.textoSuave }}>  {p.display_name}</Text>
              ) : null}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** Texto de um tópico ou resposta, com quem foi marcado levando ao perfil. mencoes: [{ id, username }] */
export function TextoComMencoes({ children, mencoes, style }) {
  const { cores, fonts } = useTheme();
  const nomes = new Set((mencoes || []).map((m) => m.username));
  const texto = children || '';
  if (!nomes.size) return <Text style={style}>{texto}</Text>;
  return (
    <Text style={style}>
      {texto.split(/(@[A-Za-z0-9_]+)/).map((parte, i, partes) => {
        const nome = parte.slice(1).toLowerCase();
        const marcado = i % 2 === 1 && nomes.has(nome) && !/[A-Za-z0-9_.@]$/.test(partes[i - 1]);
        if (!marcado) return parte;
        return (
          <Text key={i} role="link" onPress={() => router.push(`/u/${nome}`)} style={{ fontFamily: fonts.corpoForte, color: cores.link }}>
            {parte}
          </Text>
        );
      })}
    </Text>
  );
}

import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Rotulo, Texto } from './ui';
import { Capa } from './jogos';
import { CampoBusca, useBuscaJogos } from './busca';
import { anoDe } from '../lib/igdb';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

/** Capas dos jogos anexados a um tópico ou resposta. jogos: [{ id, name, cover }] */
export function JogosAnexados({ jogos, largura = 64 }) {
  const { cores, fonts } = useTheme();
  if (!jogos?.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 4 }}>
      {jogos.map((j) => (
        <Pressable key={j.id} role="link" aria-label={tr('Abrir {0}', j.name)} onPress={() => router.push(`/jogo/${j.id}`)} style={{ width: largura, gap: 4 }}>
          <Capa imageId={j.cover} nome={j.name} largura={largura} tamanho="t_cover_small" />
          <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: cores.texto }} numberOfLines={2}>{j.name}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Escolhe até "maximo" jogos pela busca do IGDB. valor: [{ id, name, cover }]. Sem "rotulo", é o de anexar jogos.
 * soBusca: quem chama mostra os escolhidos do seu jeito. */
export function SeletorJogos({ valor, onChange, maximo = 5, rotulo, placeholder = tr('Buscar um jogo para anexar'), acao = tr('Anexar'), autoFocus, soBusca }) {
  const { cores, fonts, borda } = useTheme();
  const [texto, setTexto] = useState('');
  const { itens, carregando } = useBuscaJogos(texto);
  const cheio = valor.length >= maximo;

  function adicionar(j) {
    if (cheio || valor.some((v) => v.id === j.igdb_id)) return;
    onChange([...valor, { id: j.igdb_id, name: j.name, cover: j.cover_image_id }]);
    setTexto('');
  }

  return (
    <View style={{ gap: 8 }}>
      <Rotulo>{rotulo || tr('Jogos anexados ({0}/{1})', valor.length, maximo)}</Rotulo>
      {(soBusca ? [] : valor).map((j) => (
        <View key={j.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 2, borderColor: cores.borda, borderRadius: 10, padding: 6, backgroundColor: cores.superficie }}>
          <Capa imageId={j.cover} nome={j.name} largura={32} tamanho="t_cover_small" />
          <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 14, color: cores.texto }} numberOfLines={1}>{j.name}</Text>
          <Pressable
            role="button"
            aria-label={tr('Tirar {0}', j.name)}
            onPress={() => onChange(valor.filter((v) => v.id !== j.id))}
            style={{ width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ fontFamily: fonts.display, fontSize: 20, color: cores.texto }}>×</Text>
          </Pressable>
        </View>
      ))}
      {cheio && rotulo && !soBusca ? null : cheio ? (
        <Texto suave style={{ fontSize: 14 }}>{tr('Limite de {0} jogos atingido.', maximo)}</Texto>
      ) : (
        <>
          <CampoBusca valor={texto} onChange={setTexto} placeholder={placeholder} autoFocus={autoFocus} />
          {carregando ? <ActivityIndicator color={cores.link} /> : null}
          {texto.trim().length >= 2
            ? itens.slice(0, 6).map((j) => {
              const jaTem = valor.some((v) => v.id === j.igdb_id);
              return (
                <Pressable
                  key={j.igdb_id}
                  role="button"
                  aria-label={`${acao} ${j.name}`}
                  aria-disabled={jaTem}
                  disabled={jaTem}
                  onPress={() => adicionar(j)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: ALVO_TOQUE, paddingVertical: 4, borderBottomWidth: 2, borderColor: cores.divisor }}
                >
                  <Capa imageId={j.cover_image_id} nome={j.name} largura={32} tamanho="t_cover_small" />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 14, color: cores.texto }} numberOfLines={1}>{j.name}</Text>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 11, color: cores.textoSuave }}>{anoDe(j.first_release) || ''}</Text>
                  </View>
                  <View style={{ borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: jaTem ? cores.superficie : cores.primario }}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 13, color: jaTem ? cores.texto : cores.textoNoPrimario }}>{jaTem ? '✓' : acao}</Text>
                  </View>
                </Pressable>
              );
            })
            : null}
        </>
      )}
    </View>
  );
}

import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Aviso, Botao, Texto, Titulo } from './ui';
import { Gaveta } from './Gaveta';
import { minhasListasDoJogo, porNaLista, quantosJogos } from '../lib/listas';
import { useTheme } from '../theme';
import { tr } from '../lib/idioma';

function LinhaLista({ l, onPress }) {
  const { cores, fonts, borda } = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={l.has_game}
      aria-label={`${l.name}, ${quantosJogos(l.games)}`}
      onPress={onPress}
      style={{ minHeight: 56, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 2, borderColor: cores.divisor }}
    >
      <View
        style={{ width: 26, height: 26, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 6, backgroundColor: l.has_game ? cores.primario : cores.superficie, alignItems: 'center', justifyContent: 'center' }}
      >
        {l.has_game ? <Text style={{ fontFamily: fonts.display, fontSize: 14, lineHeight: 18, color: cores.textoNoPrimario }}>✓</Text> : null}
      </View>
      <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 16, color: cores.texto }} numberOfLines={2}>{l.name}</Text>
      <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{quantosJogos(l.games)}</Text>
    </Pressable>
  );
}

/** Suas listas, abertas pelas opções da página do jogo. Tocar em uma põe ou tira o jogo na hora. */
export function AdicionarALista({ jogo, visivel, onFechar }) {
  const { cores } = useTheme();
  const [listas, setListas] = useState(null);
  const [mudando, setMudando] = useState(null);
  const [erro, setErro] = useState(null);

  useEffect(() => {
    if (!visivel) return undefined;
    let vale = true;
    setErro(null);
    setListas(null);
    minhasListasDoJogo(jogo.igdb_id).then((r) => {
      if (!vale) return;
      if (r.erro) setErro(r.erro);
      setListas(r.dados || []);
    });
    return () => {
      vale = false;
    };
  }, [visivel, jogo.igdb_id]);

  async function alternar(l) {
    if (mudando) return;
    setErro(null);
    setMudando(l.id);
    const r = await porNaLista(l.id, jogo.igdb_id, !l.has_game);
    setMudando(null);
    if (r.erro) return setErro(r.erro);
    setListas((todas) => todas.map((x) => (x.id === l.id ? { ...x, has_game: r.dados, games: x.games + (r.dados ? 1 : -1) } : x)));
  }

  function nova() {
    onFechar();
    router.push({ pathname: '/lista/nova', params: { jogo: jogo.igdb_id, nome: jogo.name, capa: jogo.cover_image_id || '' } });
  }

  return (
    <Gaveta visivel={visivel} rotulo={tr('Adicionar a uma lista')} onFechar={onFechar} rolar={false}>
      <Titulo nivel={2}>{tr('Adicionar a uma lista')}</Titulo>
      <Aviso>{erro}</Aviso>
      {listas === null ? <ActivityIndicator color={cores.link} /> : null}
      {listas?.length === 0 && !erro ? <Texto suave>{tr('Nenhuma lista ainda.')}</Texto> : null}
      {listas?.length ? (
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }}>
          {listas.map((l) => <LinhaLista key={l.id} l={l} onPress={() => alternar(l)} />)}
        </ScrollView>
      ) : null}
      <Botao titulo={tr('+ Nova lista')} onPress={nova} />
      <Botao titulo={tr('Pronto')} variante="primario" onPress={onFechar} />
    </Gaveta>
  );
}

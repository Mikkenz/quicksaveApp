import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Aviso, Botao, Texto, Titulo } from './ui';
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

/** Botão da página do jogo que abre as suas listas. Tocar em uma põe ou tira o jogo na hora. */
export function AdicionarALista({ jogo }) {
  const { cores, borda } = useTheme();
  const insets = useSafeAreaInsets();
  const [aberto, setAberto] = useState(false);
  const [listas, setListas] = useState(null);
  const [mudando, setMudando] = useState(null);
  const [erro, setErro] = useState(null);

  async function abrir() {
    setAberto(true);
    setErro(null);
    setListas(null);
    const r = await minhasListasDoJogo(jogo.igdb_id);
    if (r.erro) setErro(r.erro);
    setListas(r.dados || []);
  }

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
    setAberto(false);
    router.push({ pathname: '/lista/nova', params: { jogo: jogo.igdb_id, nome: jogo.name, capa: jogo.cover_image_id || '' } });
  }

  const fechar = () => setAberto(false);

  return (
    <>
      <Botao titulo={tr('Adicionar a uma lista')} onPress={abrir} />
      <Modal visible={aberto} transparent animationType="slide" onRequestClose={fechar} statusBarTranslucent>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: cores.fundoMenu }}>
          <Pressable role="button" aria-label={tr('Fechar')} onPress={fechar} style={{ flex: 1 }} />
          <View
            role="dialog"
            aria-modal
            aria-label={tr('Adicionar a uma lista')}
            style={{ maxHeight: '80%', backgroundColor: cores.fundo, borderTopWidth: borda.largura, borderColor: cores.borda, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, paddingBottom: insets.bottom + 20, gap: 14 }}
          >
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
            <Botao titulo={tr('Pronto')} variante="primario" onPress={fechar} />
          </View>
        </View>
      </Modal>
    </>
  );
}

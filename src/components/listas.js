import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Aviso, Botao, Cartao, Texto } from './ui';
import { Capa } from './jogos';
import { IconeCadeado, IconeCoracao } from './icons';
import { curtirLista, listasDaPessoa, quantasCurtidas, quantosJogos } from '../lib/listas';
import { tempoRelativo } from '../lib/social';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

const CAPAS = 5;

/** As primeiras 5 capas em uma linha. Com menos jogos, os lugares vazios ficam tracejados. */
function CapasDaLista({ capas }) {
  const { cores, borda } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {Array.from({ length: CAPAS }, (_, i) => capas?.[i]).map((j, i) =>
        j ? (
          <View key={j.id} style={{ flex: 1 }}>
            <Capa imageId={j.cover} nome={j.name} largura={56} altura="auto" style={{ width: '100%', aspectRatio: 3 / 4 }} />
          </View>
        ) : (
          <View key={`vaga-${i}`} style={{ flex: 1 }}>
            <View style={{ width: '100%', aspectRatio: 3 / 4, borderWidth: borda.largura, borderStyle: 'dashed', borderColor: cores.textoSuave, borderRadius: 8 }} />
          </View>
        )
      )}
    </View>
  );
}

/** Coração com o número de curtidas. Na própria lista, só mostra o número. */
export function CurtirLista({ id, curtidas, curtida, minha, aoMudar, aoErro }) {
  const { cores, fonts } = useTheme();
  const [enviando, setEnviando] = useState(false);

  async function tocar() {
    if (enviando) return;
    setEnviando(true);
    const r = await curtirLista(id);
    setEnviando(false);
    if (r.erro) return aoErro?.(r.erro);
    aoMudar({ liked: r.dados, likes: Math.max(0, curtidas + (r.dados === curtida ? 0 : r.dados ? 1 : -1)) });
  }

  const cor = curtida ? cores.textoNoDestaque : cores.texto;
  const estilo = { minHeight: ALVO_TOQUE, minWidth: 56, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 };
  const conteudo = (
    <>
      <IconeCoracao cor={cor} tamanho={18} />
      <Text style={{ fontFamily: fonts.monoMedia, fontSize: 13, color: cor }}>{curtidas}</Text>
    </>
  );
  if (minha) {
    return <View accessible accessibilityLabel={quantasCurtidas(curtidas)} style={[estilo, { minWidth: 0, paddingLeft: 0 }]}>{conteudo}</View>;
  }
  return (
    <Pressable
      role="button"
      aria-pressed={!!curtida}
      aria-label={`${tr('Curtir lista')}, ${quantasCurtidas(curtidas)}`}
      onPress={tocar}
      style={[estilo, { borderWidth: 2, borderColor: cores.borda, borderRadius: 22, backgroundColor: curtida ? cores.destaque : cores.superficie }]}
    >
      {conteudo}
    </Pressable>
  );
}

function CartaoLista({ l }) {
  const { cores, fonts } = useTheme();
  const sozinho = l.visibility === 'private';
  const meta = [quantosJogos(l.games), sozinho ? tr('só eu') : quantasCurtidas(l.likes)];
  return (
    <Pressable role="link" aria-label={`${l.name}, ${meta.join(', ')}`} onPress={() => router.push(`/lista/${l.id}`)}>
      <Cartao style={{ gap: 10, padding: 12 }}>
        <CapasDaLista capas={l.covers} />
        <View style={{ gap: 2 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 18, lineHeight: 23, color: cores.texto }} numberOfLines={2}>{l.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{meta[0]} ·</Text>
            {sozinho ? <IconeCadeado cor={cores.textoSuave} tamanho={14} /> : null}
            <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{meta[1]}</Text>
          </View>
        </View>
      </Cartao>
    </Pressable>
  );
}

/** Aba Listas do perfil. O banco só devolve as que você pode ver. */
export function ListasPessoa({ userId, meu }) {
  const { cores } = useTheme();
  const [listas, setListas] = useState(null);
  const [erro, setErro] = useState(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      let vale = true;
      listasDaPessoa(userId).then((r) => {
        if (!vale) return;
        setErro(r.erro || null);
        setListas((antes) => r.dados || antes || []);
      });
      return () => {
        vale = false;
      };
    }, [userId])
  );

  return (
    <View style={{ gap: 14 }}>
      {meu ? <Botao titulo={tr('+ Nova lista')} variante="destaque" onPress={() => router.push('/lista/nova')} /> : null}
      <Aviso>{erro}</Aviso>
      {listas === null ? <ActivityIndicator color={cores.link} /> : null}
      {listas?.length === 0 && !erro ? <Texto suave style={{ paddingVertical: 8 }}>{meu ? tr('Nenhuma lista ainda.') : tr('Nenhuma lista que você possa ver.')}</Texto> : null}
      {(listas || []).map((l) => <CartaoLista key={l.id} l={l} />)}
    </View>
  );
}

/** No Início: "@ana criou a lista X", com as primeiras capas. */
export function CartaoListaNova({ item, aoMudar }) {
  const { cores, fonts } = useTheme();
  const abrir = () => router.push(`/lista/${item.list_id}`);
  return (
    <Cartao style={{ gap: 10, padding: 14 }}>
      <Text style={{ fontFamily: fonts.corpo, fontSize: 16, lineHeight: 22, color: cores.texto }}>
        <Text role="link" onPress={() => router.push(`/u/${item.username}`)} style={{ fontFamily: fonts.display, color: cores.link }}>
          @{item.username}
        </Text>
        {tr(' criou a lista ')}
        <Text role="link" onPress={abrir} style={{ fontFamily: fonts.display }}>{item.name}</Text>
      </Text>
      <Pressable role="link" aria-label={tr('Abrir {0}', item.name)} onPress={abrir}>
        <CapasDaLista capas={item.covers} />
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <CurtirLista
          id={item.list_id}
          curtidas={item.likes}
          curtida={item.liked}
          aoMudar={(novo) => aoMudar({ ...item, ...novo })}
          aoErro={(e) => aoMudar(item, e)}
        />
        <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{quantosJogos(item.games)} · {tempoRelativo(item.created_at)}</Text>
      </View>
    </Cartao>
  );
}

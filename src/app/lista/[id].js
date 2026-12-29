import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Aviso, Tela, Texto } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { Capa } from '../../components/jogos';
import { Denunciar } from '../../components/Denunciar';
import { CurtirLista } from '../../components/listas';
import { BotaoPequeno } from '../../components/social';
import { copiarTexto } from '../../lib/copiar';
import { linkDaLista, listaAberta, quantosJogos } from '../../lib/listas';
import { useTheme } from '../../theme';
import { tr } from '../../lib/idioma';

/** Copia o endereço da lista no site e confirma no próprio botão. */
function CopiarLink({ id, aoErro }) {
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) return undefined;
    const t = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(t);
  }, [copiado]);

  async function copiar() {
    const ok = await copiarTexto(linkDaLista(id));
    setCopiado(ok);
    aoErro(ok ? null : tr('Não foi possível copiar o link. Tente de novo.'));
  }

  return (
    <View accessibilityLiveRegion="polite">
      <BotaoPequeno titulo={copiado ? tr('Link copiado') : tr('Copiar link')} onPress={copiar} />
    </View>
  );
}

export default function Lista() {
  const { id } = useLocalSearchParams();
  const { cores, fonts } = useTheme();
  const [lista, setLista] = useState(undefined);
  const [erro, setErro] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let vale = true;
      listaAberta(String(id)).then((r) => {
        if (!vale) return;
        setErro(r.erro || null);
        setLista((antes) => (r.erro ? antes || null : r.dados));
      });
      return () => {
        vale = false;
      };
    }, [id])
  );

  if (!lista) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Lista')} />
        {lista === undefined ? <ActivityIndicator color={cores.link} /> : null}
        <Aviso>{erro}</Aviso>
        {lista === null && !erro ? <Texto suave>{tr('Essa lista não está mais disponível.')}</Texto> : null}
      </Tela>
    );
  }

  const total = lista.items.length;
  return (
    <Tela>
      <Cabecalho titulo={lista.name} />
      {lista.hidden ? <Aviso tipo="info">{tr('Esta lista foi escondida pela moderação. Só você pode ver.')}</Aviso> : null}
      {lista.description ? <Texto>{lista.description}</Texto> : null}
      <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: cores.textoSuave }}>
        <Text role="link" onPress={() => router.push(`/u/${lista.username}`)} style={{ fontFamily: fonts.display, fontSize: 15, color: cores.link }}>
          @{lista.username}
        </Text>
        {` · ${quantosJogos(total)}`}
      </Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <CurtirLista
          id={lista.id}
          curtidas={lista.likes}
          curtida={lista.liked}
          minha={lista.mine}
          aoMudar={(novo) => setLista({ ...lista, ...novo })}
          aoErro={setErro}
        />
        {/* A lista de outra pessoa só vira imagem se ela deixou todos verem */}
        {total && (lista.mine || lista.visibility === 'public') ? (
          <BotaoPequeno titulo={tr('Compartilhar')} variante="primario" onPress={() => router.push(`/lista/imagem/${lista.id}`)} />
        ) : null}
        {/* A página no site só abre listas de Todos */}
        {total && lista.visibility === 'public' && !lista.hidden ? <CopiarLink id={lista.id} aoErro={setErro} /> : null}
        {lista.mine ? <BotaoPequeno titulo={tr('Editar')} onPress={() => router.push(`/lista/editar/${lista.id}`)} /> : null}
        {lista.mine ? null : <Denunciar tipo="list" alvo={lista.id} descricao={tr('a lista de @{0}', lista.username)} compacto />}
      </View>
      <Aviso>{erro}</Aviso>

      {total ? <Text style={{ fontFamily: fonts.display, fontSize: 16, color: cores.texto }}>{tr('Você jogou {0} de {1}', lista.played, total)}</Text> : null}
      {total ? null : <Texto suave>{tr('Nenhum jogo na lista.')}</Texto>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 }}>
        {lista.items.map((j, i) => {
          const nome = lista.numbered ? `${i + 1}. ${j.name}` : j.name;
          return (
            <Pressable
              key={j.id}
              role="link"
              aria-label={tr('Abrir {0}', nome)}
              onPress={() => router.push(`/jogo/${j.id}`)}
              style={{ width: '33.33%', paddingHorizontal: 5, paddingBottom: 14, gap: 5 }}
            >
              <Capa imageId={j.cover} nome={j.name} largura={96} altura="auto" style={{ width: '100%', aspectRatio: 3 / 4 }} />
              <Text style={{ fontFamily: fonts.display, fontSize: 13, lineHeight: 17, color: cores.texto }} numberOfLines={2}>{nome}</Text>
            </Pressable>
          );
        })}
      </View>
    </Tela>
  );
}

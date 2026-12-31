import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Aviso, Tela, Texto } from '../components/ui';
import { Cabecalho } from '../components/Cabecalho';
import { BotoesMarcacao } from '../components/CompanhiaJogo';
import { Denunciar } from '../components/Denunciar';
import { Avatar, BotaoPequeno } from '../components/social';
import { atualizarContagens } from '../lib/contagens';
import { destinoNotificacao, marcarNotificacoesLidas, minhasNotificacoes, tempoRelativo, textoNotificacao } from '../lib/social';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

export default function Notificacoes() {
  const { cores, fonts } = useTheme();
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      minhasNotificacoes().then(async (lista) => {
        if (!ativo) return;
        setItens(lista);
        if (lista.some((n) => !n.read)) {
          await marcarNotificacoesLidas();
          atualizarContagens();
        }
      });
      return () => {
        ativo = false;
      };
    }, [])
  );

  function respondida(n, aceitou, msg) {
    setErro(msg || null);
    if (msg) minhasNotificacoes().then(setItens);
    else setItens((l) => (aceitou ? l.map((x) => (x.id === n.id ? { ...x, tag_status: 'accepted' } : x)) : l.filter((x) => x.id !== n.id)));
  }

  return (
    <Tela>
      <Cabecalho titulo={tr('Notificações')} />
      {itens === null ? <ActivityIndicator color={cores.link} /> : null}
      {itens && itens.length === 0 ? (
        <Texto suave>{tr('Nada por aqui ainda.')}</Texto>
      ) : null}
      <Aviso>{erro}</Aviso>
      <View>
        {(itens || []).map((n) => {
          const destino = destinoNotificacao(n);
          const texto = textoNotificacao(n);
          return (
            <View key={n.id} style={{ borderBottomWidth: 2, borderColor: cores.divisor }}>
              <Pressable
                role={destino ? 'link' : undefined}
                aria-label={`${n.read ? '' : tr('Nova: ')}${texto}`}
                disabled={!destino}
                onPress={() => destino && router.push(destino)}
                style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, minHeight: ALVO_TOQUE }}
              >
                <Avatar url={n.actor_avatar_url} nome={n.actor_username || n.company_name || n.game_name} tamanho={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: n.read ? fonts.corpo : fonts.corpoForte, fontSize: 16, lineHeight: 22, color: cores.texto }}>{texto}</Text>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{tempoRelativo(n.created_at)}</Text>
                </View>
                {n.read ? null : (
                  <View accessibilityElementsHidden style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: cores.destaque, borderWidth: 2, borderColor: cores.borda }} />
                )}
              </Pressable>
              {n.type === 'game_share' && n.share_message ? (
                <View style={{ paddingLeft: 42, marginTop: -6, alignItems: 'flex-start' }}>
                  <Denunciar tipo="share" alvo={String(n.share_id)} descricao={tr('esta mensagem')} />
                </View>
              ) : null}
              {n.type === 'play_tag' && n.tag_status === 'pending' ? (
                <View style={{ paddingLeft: 52, paddingBottom: 12 }}>
                  <BotoesMarcacao jogoId={n.game_id} pessoaId={n.actor_id} username={n.actor_username} aoResponder={(aceitou, msg) => respondida(n, aceitou, msg)} />
                </View>
              ) : null}
              {n.type === 'play_tag' && n.tag_status === 'accepted' && !n.has_log ? (
                <View style={{ paddingLeft: 52, paddingBottom: 12, alignItems: 'flex-start' }}>
                  <BotaoPequeno titulo={tr('Registrar o jogo')} onPress={() => router.push(`/registro/${n.game_id}?jogando=1`)} />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </Tela>
  );
}

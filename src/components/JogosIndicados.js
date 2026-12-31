import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Rotulo } from './ui';
import { Capa } from './jogos';
import { Denunciar } from './Denunciar';
import { BotaoPequeno } from './social';
import { tempoRelativo } from '../lib/social';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

const PRIMEIROS = 3;

/** Página do grupo: jogos que as pessoas enviaram para ele. aoTirar(id). */
export function JogosIndicados({ itens, aoTirar }) {
  const { cores, fonts } = useTheme();
  const [todos, setTodos] = useState(false);
  const [confirmar, setConfirmar] = useState(null);
  if (!itens.length) return null;
  return (
    <View style={{ gap: 4 }}>
      <Rotulo>{tr('Jogos indicados')}</Rotulo>
      {(todos ? itens : itens.slice(0, PRIMEIROS)).map((i) => (
        <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 2, borderColor: cores.divisor }}>
          <Pressable
            role="link"
            aria-label={tr('Abrir {0}', i.game_name)}
            onPress={() => router.push(`/jogo/${i.game_id}`)}
            style={{ flex: 1, minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <Capa imageId={i.cover_image_id} nome={i.game_name} largura={48} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 16, lineHeight: 19, color: cores.texto }} numberOfLines={2}>{i.game_name}</Text>
              <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }} numberOfLines={1}>@{i.username} · {tempoRelativo(i.created_at)}</Text>
              {i.message ? <Text style={{ fontFamily: fonts.corpoItalico, fontSize: 15, lineHeight: 20, color: cores.texto }}>“{i.message}”</Text> : null}
            </View>
          </Pressable>
          {i.message && !i.mine ? <Denunciar tipo="share" alvo={String(i.id)} descricao={tr('esta mensagem')} compacto /> : null}
          {i.can_delete ? (
            <BotaoPequeno
              titulo={confirmar === i.id ? tr('Confirmar') : tr('Tirar')}
              accessibilityLabel={tr('Tirar {0}', i.game_name)}
              onPress={() => (confirmar === i.id ? aoTirar(i.id) : setConfirmar(i.id))}
            />
          ) : null}
        </View>
      ))}
      {!todos && itens.length > PRIMEIROS ? (
        <View style={{ alignSelf: 'flex-start', marginTop: 8 }}>
          <BotaoPequeno titulo={tr('Ver todos ({0})', itens.length)} onPress={() => setTodos(true)} />
        </View>
      ) : null}
    </View>
  );
}

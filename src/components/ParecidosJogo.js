import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Rotulo } from './ui';
import { Capa } from './jogos';
import { tr } from '../lib/idioma';

/** "Parecidos com esse": até 4 capas, do tamanho dos favoritos do perfil. Sem jogos, não aparece. */
export function ParecidosJogo({ itens }) {
  if (!itens.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Rotulo>{tr('Parecidos com esse')}</Rotulo>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[0, 1, 2, 3].map((i) => {
          const j = itens[i];
          // O espaço vazio mantém o tamanho das capas quando há menos de 4 jogos
          if (!j) return <View key={i} style={{ flex: 1 }} />;
          return (
            <Pressable key={j.igdb_id} role="link" aria-label={j.name} onPress={() => router.push(`/jogo/${j.igdb_id}`)} style={{ flex: 1 }}>
              <Capa imageId={j.cover_image_id} nome={j.name} largura={76} altura="auto" style={{ width: '100%', aspectRatio: 3 / 4 }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

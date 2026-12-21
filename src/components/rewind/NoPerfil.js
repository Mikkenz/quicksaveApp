import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { LinkTexto, Rotulo } from '../ui';
import { CartaoRewindLista } from './CartaoLista';
import { meusRewinds } from '../../lib/rewind';
import { tr } from '../../lib/idioma';

/**
 * "Seus Rewinds" no seu perfil: o mais recente e o link para todos.
 * Quem ainda não tem nenhum Rewind (com jogos) não vê nada.
 */
export function RewindsNoPerfil() {
  const [lista, setLista] = useState([]);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      meusRewinds().then((l) => ativo && setLista(l));
      return () => {
        ativo = false;
      };
    }, [])
  );

  if (!lista.length) return null;

  return (
    <View style={{ gap: 8 }}>
      <Rotulo>{tr('Seus Rewinds')}</Rotulo>
      <CartaoRewindLista r={lista[0]} />
      {lista.length > 1 ? (
        <View style={{ alignItems: 'flex-start' }}>
          <LinkTexto titulo={tr('Ver todos ({0})', lista.length)} onPress={() => router.push('/rewinds')} />
        </View>
      ) : null}
    </View>
  );
}

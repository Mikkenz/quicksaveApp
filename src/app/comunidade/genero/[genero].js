import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Tela, Texto } from '../../../components/ui';
import { Cabecalho } from '../../../components/Cabecalho';
import { BotaoPequeno } from '../../../components/social';
import { LinhaComunidade, detalheComunidade } from '../../../components/comunidades';
import { useAuth } from '../../../lib/auth';
import { comunidadesDoGenero } from '../../../lib/comunidades';
import { generoDe } from '../../../lib/generos';
import { useTheme } from '../../../theme';
import { tr } from '../../../lib/idioma';

export default function ComunidadesDoGenero() {
  const { genero: valor } = useLocalSearchParams();
  const genero = generoDe(valor);
  const { menorDeIdade, precisaAutorizacao } = useAuth();
  const { cores } = useTheme();
  const [lista, setLista] = useState(null);

  useFocusEffect(
    useCallback(() => {
      if (genero) comunidadesDoGenero(genero.valor).then(setLista);
    }, [genero])
  );

  if (!genero) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Gêneros')} />
        <Texto suave>{tr('Nenhum gênero encontrado.')}</Texto>
      </Tela>
    );
  }

  return (
    <Tela>
      <Cabecalho titulo={genero.rotulo} />
      {menorDeIdade || precisaAutorizacao ? null : (
        <BotaoPequeno titulo={tr('Criar comunidade')} variante="primario" onPress={() => router.push(`/comunidade/nova?genero=${genero.valor}`)} />
      )}
      {lista === null ? <ActivityIndicator color={cores.link} /> : null}
      {lista?.length === 0 ? <Texto suave>{tr('Ainda não há comunidades.')}</Texto> : null}
      <View>{lista?.map((c) => <LinhaComunidade key={c.id} c={c} detalhe={detalheComunidade(c)} />)}</View>
    </Tela>
  );
}

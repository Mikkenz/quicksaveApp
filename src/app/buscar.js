import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Aviso, Tela, Texto } from '../components/ui';
import { Cabecalho } from '../components/Cabecalho';
import { CampoBusca, LinhaJogo, useBuscaJogos } from '../components/busca';
import { CreditoIGDB } from '../components/jogos';
import { useTheme } from '../theme';
import { tr } from '../lib/idioma';

// Busca de jogos: aberta pela lupa no topo do Início
export default function Buscar() {
  const { cores } = useTheme();
  const [texto, setTexto] = useState('');
  const { itens, carregando, erro } = useBuscaJogos(texto);
  const q = texto.trim();

  return (
    <Tela>
      <Cabecalho titulo={tr('Buscar jogos')} />
      <CampoBusca valor={texto} onChange={setTexto} autoFocus />
      {carregando ? <ActivityIndicator color={cores.link} style={{ marginTop: 12 }} accessibilityLabel={tr('Buscando')} /> : null}
      <Aviso>{erro}</Aviso>
      {!carregando && !erro && q.length >= 2 && itens.length === 0 ? (
        <Texto suave>{tr('Nenhum jogo encontrado para “{0}”.', q)}</Texto>
      ) : null}
      <View>
        {itens.map((j) => (
          <LinhaJogo key={j.igdb_id} jogo={j} />
        ))}
      </View>
      <CreditoIGDB />
    </Tela>
  );
}

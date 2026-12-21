import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Tela, Texto } from '../components/ui';
import { Cabecalho } from '../components/Cabecalho';
import { Opcoes } from '../components/jogos';
import { CartaoRewindLista } from '../components/rewind/CartaoLista';
import { meusRewinds } from '../lib/rewind';
import { useTheme } from '../theme';
import { tr } from '../lib/idioma';

const TIPOS = [
  { valor: 'todos', rotulo: tr('Todos') },
  { valor: 'month', rotulo: tr('Mensais') },
  { valor: 'year', rotulo: tr('Anuais') },
];

const anoDoRewind = (r) => String(r.starts_on).slice(0, 4);

export default function Rewinds() {
  const { cores } = useTheme();
  const [itens, setItens] = useState(null);
  const [tipo, setTipo] = useState('todos');
  const [ano, setAno] = useState('todos');

  useFocusEffect(
    useCallback(() => {
      meusRewinds().then(setItens);
    }, [])
  );

  // Filtros só aparecem quando há mais de uma opção de verdade
  const anos = useMemo(() => [...new Set((itens || []).map(anoDoRewind))], [itens]);
  const temAnuais = (itens || []).some((r) => r.kind === 'year');
  const temMensais = (itens || []).some((r) => r.kind === 'month');

  const filtrados = (itens || []).filter(
    (r) => (tipo === 'todos' || r.kind === tipo) && (ano === 'todos' || anoDoRewind(r) === ano)
  );

  return (
    <Tela>
      <Cabecalho titulo={tr('Rewinds')} />
      {itens === null ? <ActivityIndicator color={cores.link} /> : null}
      {itens && itens.length === 0 ? <Texto suave>{tr('Nenhum Rewind ainda.')}</Texto> : null}

      {temAnuais && temMensais ? (
        <Opcoes rotulo={tr('Tipo de Rewind')} opcoes={TIPOS} valor={tipo} onChange={(v) => v && setTipo(v)} colunas={3} />
      ) : null}
      {anos.length > 1 ? (
        <Opcoes
          rotulo={tr('Ano')}
          opcoes={[{ valor: 'todos', rotulo: tr('Todos') }, ...anos.map((a) => ({ valor: a, rotulo: a, mono: true }))]}
          valor={ano}
          onChange={(v) => v && setAno(v)}
        />
      ) : null}

      <View style={{ gap: 14 }}>
        {filtrados.map((r) => <CartaoRewindLista key={r.id} r={r} />)}
      </View>
    </Tela>
  );
}

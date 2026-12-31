import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Aviso, Tela, Texto } from '../components/ui';
import { Cabecalho } from '../components/Cabecalho';
import { CampoBusca, LinhaJogo, useBuscaJogos } from '../components/busca';
import { BuscaEmpresas } from '../components/empresas';
import { CreditoIGDB, Opcoes } from '../components/jogos';
import { useTheme } from '../theme';
import { tr } from '../lib/idioma';

const TIPOS = [
  { valor: 'jogos', rotulo: tr('Jogos') },
  { valor: 'empresas', rotulo: tr('Desenvolvedoras') },
];

// Busca de jogos e desenvolvedoras: aberta pela lupa no topo do Início
export default function Buscar() {
  const { cores } = useTheme();
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState('jogos');
  const deJogos = tipo === 'jogos';
  const { itens, carregando, erro } = useBuscaJogos(deJogos ? texto : '');
  const q = texto.trim();

  return (
    <Tela>
      <Cabecalho titulo={tr('Buscar')} />
      <CampoBusca valor={texto} onChange={setTexto} autoFocus placeholder={deJogos ? tr('Buscar jogos') : tr('Buscar desenvolvedoras')} />
      <Opcoes rotulo={tr('O que buscar')} colunas={2} opcoes={TIPOS} valor={tipo} onChange={setTipo} />
      {deJogos ? null : <BuscaEmpresas texto={texto} />}
      {carregando ? <ActivityIndicator color={cores.link} style={{ marginTop: 12 }} accessibilityLabel={tr('Buscando')} /> : null}
      <Aviso>{erro}</Aviso>
      {deJogos && !carregando && !erro && q.length >= 2 && itens.length === 0 ? (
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

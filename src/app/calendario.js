import { useLocalSearchParams } from 'expo-router';
import { Tela } from '../components/ui';
import { Cabecalho } from '../components/Cabecalho';
import { Calendario } from '../components/Calendario';
import { tr } from '../lib/idioma';

/** O calendário em tela própria, aberto pelo atalho em "Quero jogar" no perfil. */
export default function PaginaCalendario() {
  const { mostrar } = useLocalSearchParams();
  return (
    <Tela rodape>
      <Cabecalho titulo={tr('Lançamentos')} />
      <Calendario mostrar={['quero', 'sigo'].includes(mostrar) ? mostrar : undefined} />
    </Tela>
  );
}

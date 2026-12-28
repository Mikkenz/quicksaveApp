import { router, useLocalSearchParams } from 'expo-router';
import { Aviso, Tela } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { GradeGeneros } from '../../components/Generos';
import { useAuth } from '../../lib/auth';
import { tr } from '../../lib/idioma';

/** Todos os gêneros: para ver as comunidades de um deles ou, com ?criar=1, o primeiro passo de uma nova. */
export default function Generos() {
  const { criar } = useLocalSearchParams();
  const { menorDeIdade } = useAuth();

  if (criar && menorDeIdade) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Nova comunidade')} />
        <Aviso tipo="info">{tr('No beta, só maiores de 18 anos podem criar comunidades.')}</Aviso>
      </Tela>
    );
  }

  return (
    <Tela>
      <Cabecalho titulo={criar ? tr('Sobre o que é?') : tr('Gêneros')} />
      <GradeGeneros onEscolher={(g) => router.push(criar ? `/comunidade/nova?genero=${g}` : `/comunidade/genero/${g}`)} />
    </Tela>
  );
}

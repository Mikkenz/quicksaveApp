import { useEffect, useState } from 'react';
import { BackHandler, Platform, View } from 'react-native';
import { Aviso, Botao, Rotulo, Titulo } from '../ui';
import { SeletorPlataformas } from '../SeletorPlataformas';
import { CLIMA, COMPANHIA, DURACAO, GENEROS, ORIGEM, RECENTE } from '../../lib/jogar';
import { useTheme } from '../../theme';
import { tr } from '../../lib/idioma';
import { Escolhas } from './Escolhas';

/** As perguntas da primeira rodada, uma por vez. Todas podem ser puladas, menos a das plataformas. */
export function Perguntas({ inicial, recente, onConcluir }) {
  const { cores } = useTheme();
  const [respostas, setRespostas] = useState(inicial);
  const [passo, setPasso] = useState(0);
  const [erro, setErro] = useState(null);

  const perguntas = [
    ...(recente ? [{ campo: 'recente', titulo: tr('Você tem jogado {0}. E agora?', recente.name), opcoes: RECENTE }] : []),
    { campo: 'origem', titulo: tr('Você quer os jogos da...'), opcoes: ORIGEM },
    { campo: 'clima', titulo: tr('Você quer jogo de...'), opcoes: CLIMA, maximo: 2 },
    { campo: 'generos', titulo: tr('Qual gênero?'), opcoes: GENEROS, maximo: 3 },
    { campo: 'duracao', titulo: tr('Quanto tempo o jogo deve durar?'), opcoes: DURACAO },
    { campo: 'companhia', titulo: tr('Com quem você vai jogar?'), opcoes: COMPANHIA },
    { campo: 'plataformas', titulo: tr('Onde você vai jogar?') },
  ];
  const p = perguntas[passo];
  const ultima = passo === perguntas.length - 1;
  const valor = respostas[p.campo];
  const vazia = Array.isArray(valor) ? !valor.length : !valor;

  // O botão de voltar do Android volta uma pergunta, em vez de sair
  useEffect(() => {
    if (Platform.OS === 'web' || passo === 0) return undefined;
    const ouvinte = BackHandler.addEventListener('hardwareBackPress', () => {
      setPasso((n) => Math.max(0, n - 1));
      return true;
    });
    return () => ouvinte.remove();
  }, [passo]);

  const mudar = (v) => {
    setErro(null);
    setRespostas({ ...respostas, [p.campo]: v });
  };

  function avancar() {
    if (!ultima) {
      setPasso(passo + 1);
      return;
    }
    if (!respostas.plataformas.length) {
      setErro(tr('Escolha pelo menos uma plataforma.'));
      return;
    }
    onConcluir({ ...respostas, origem: respostas.origem || 'todos', recente: recente ? respostas.recente : null });
  }

  return (
    <View style={{ flex: 1, gap: 16 }}>
      <View aria-hidden style={{ flexDirection: 'row', gap: 4 }}>
        {perguntas.map((x, i) => (
          <View key={x.campo} style={{ flex: 1, height: 10, borderWidth: 2, borderColor: cores.borda, borderRadius: 5, backgroundColor: i <= passo ? cores.primario : cores.superficie }} />
        ))}
      </View>
      <Rotulo>
        {tr('{0} de {1}#passo', passo + 1, perguntas.length)}
        {p.maximo ? ` · ${tr('até {0}', p.maximo)}` : ''}
      </Rotulo>
      <View accessibilityLiveRegion="polite">
        <Titulo nivel={2}>{p.titulo}</Titulo>
      </View>
      {p.campo === 'plataformas' ? (
        <SeletorPlataformas valor={respostas.plataformas} onChange={mudar} rotulo={p.titulo} />
      ) : (
        <Escolhas key={p.campo} opcoes={p.opcoes} valor={valor} onChange={mudar} rotulo={p.titulo} maximo={p.maximo} />
      )}
      <Aviso>{erro}</Aviso>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 'auto', paddingTop: 8 }}>
        {passo > 0 ? <Botao titulo={tr('Voltar')} onPress={() => setPasso(passo - 1)} style={{ flex: 1 }} /> : null}
        <Botao
          titulo={ultima ? tr('Ver 5 jogos') : vazia ? tr('Pular') : tr('Próxima')}
          variante="destaque"
          onPress={avancar}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

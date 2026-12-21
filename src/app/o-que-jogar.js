import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import { Aviso, Botao, LinkTexto, Tela, Texto, Titulo } from '../components/ui';
import { Cabecalho } from '../components/Cabecalho';
import { CreditoIGDB } from '../components/jogos';
import { Ajuste } from '../components/jogar/Ajuste';
import { Cartoes } from '../components/jogar/Cartoes';
import { Perguntas } from '../components/jogar/Perguntas';
import { useAuth } from '../lib/auth';
import {
  SEM_AJUSTES,
  SEM_RESPOSTAS,
  desfazerPassar,
  guardarRespostas,
  jogoRecente,
  passarJogo,
  pedirJogos,
  respostasGuardadas,
} from '../lib/jogar';
import { minhasPlataformas } from '../lib/plataformas';
import { apagarRegistro, meuRegistro, salvarRegistro } from '../lib/registros';
import { useTheme } from '../theme';
import { tr } from '../lib/idioma';

/** "O que jogar": perguntas, cinco cartões por rodada e, se todos forem recusados, mais perguntas. */
export default function OQueJogar() {
  const { sessao } = useAuth();
  const userId = sessao?.user?.id;
  const { cores } = useTheme();
  // carregando | entrada | perguntas | buscando | falhou | rodada
  const [fase, setFase] = useState('carregando');
  const [recente, setRecente] = useState(null);
  const [respostas, setRespostas] = useState(SEM_RESPOSTAS);
  const [ajuste, setAjuste] = useState(SEM_AJUSTES);
  const [jogos, setJogos] = useState([]);
  // O que a pessoa fez com cada cartão, em ordem: { jogo, passou, criou, pronto }
  const [acoes, setAcoes] = useState([]);
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const vistos = useRef([]);
  const ultimoPedido = useRef(null);

  useEffect(() => {
    if (!userId) return undefined;
    let ativo = true;
    const guardadas = respostasGuardadas(userId);
    Promise.all([jogoRecente(userId), minhasPlataformas(userId)]).then(([r, minhas]) => {
      if (!ativo) return;
      setRecente(r);
      setRespostas(guardadas || { ...SEM_RESPOSTAS, plataformas: minhas });
      setFase(guardadas ? 'entrada' : 'perguntas');
    });
    return () => {
      ativo = false;
    };
  }, [userId]);

  async function buscar(resp, aj, recusados = []) {
    ultimoPedido.current = [resp, aj, recusados];
    setErro(null);
    setFase('buscando');
    const r = await pedirJogos(resp, aj, { fora: vistos.current, recusados });
    if (r.erro) {
      setErro(r.erro);
      setFase('falhou');
      return;
    }
    vistos.current = [...vistos.current, ...r.jogos.map((j) => j.igdb_id)];
    setJogos(r.jogos);
    setAcoes([]);
    setFase('rodada');
  }

  function responder(resp) {
    guardarRespostas(userId, resp);
    setRespostas(resp);
    setAjuste(SEM_AJUSTES);
    vistos.current = [];
    buscar(resp, SEM_AJUSTES);
  }

  function ajustar(aj) {
    setAjuste(aj);
    buscar(respostas, aj, acoes.map((a) => a.jogo.igdb_id));
  }

  const jogo = jogos[acoes.length];

  function passar() {
    setErro(null);
    // Os de "Quero jogar" só saem desta vez; os outros somem por 30 dias
    const pronto = jogo.na_lista ? null : passarJogo(userId, jogo.igdb_id);
    setAcoes([...acoes, { jogo, passou: true, pronto }]);
  }

  async function quero() {
    setErro(null);
    if (jogo.na_lista) {
      setAcoes([...acoes, { jogo }]);
      router.push(`/registro/${jogo.igdb_id}`);
      return;
    }
    setOcupado(true);
    // A pessoa pode ter registrado pela página do jogo: não mexe no que já existe
    const existe = await meuRegistro(userId, jogo.igdb_id);
    const r = existe ? {} : await salvarRegistro(userId, jogo.igdb_id, { status: 'wishlist' });
    setOcupado(false);
    if (r.erro) setErro(r.erro);
    else setAcoes([...acoes, { jogo, criou: !existe }]);
  }

  async function desfazer() {
    if (ocupado) return;
    const ultima = acoes[acoes.length - 1];
    setErro(null);
    setOcupado(true);
    if (ultima.pronto) {
      await ultima.pronto;
      await desfazerPassar(userId, ultima.jogo.igdb_id);
    }
    if (ultima.criou) {
      // Só tira da lista se a pessoa não registrou mais nada nesse jogo
      const r = await meuRegistro(userId, ultima.jogo.igdb_id);
      if (r?.status === 'wishlist' && !r.review && r.rating == null) await apagarRegistro(userId, ultima.jogo.igdb_id);
    }
    setOcupado(false);
    setAcoes(acoes.slice(0, -1));
  }

  const mudarRespostas = () => setFase('perguntas');

  function conteudo() {
    if (fase === 'entrada') {
      return (
        <View style={{ gap: 14 }}>
          <Botao titulo={tr('Usar as mesmas respostas')} variante="destaque" onPress={() => responder(respostas)} />
          <Botao titulo={tr('Responder de novo')} onPress={mudarRespostas} />
        </View>
      );
    }
    if (fase === 'perguntas') return <Perguntas inicial={respostas} recente={recente} onConcluir={responder} />;
    if (fase === 'falhou') {
      return (
        <View style={{ gap: 14 }}>
          <Aviso>{erro}</Aviso>
          <Botao titulo={tr('Tentar de novo')} variante="destaque" onPress={() => buscar(...ultimoPedido.current)} />
          <Botao titulo={tr('Mudar respostas')} onPress={mudarRespostas} />
        </View>
      );
    }
    if (fase !== 'rodada') return <ActivityIndicator color={cores.link} style={{ marginTop: 48 }} />;
    if (!jogos.length) {
      return (
        <View style={{ gap: 14 }}>
          <Texto>{tr('Nenhum jogo com essas respostas.')}</Texto>
          <Botao titulo={tr('Mudar respostas')} variante="destaque" onPress={mudarRespostas} />
        </View>
      );
    }
    if (jogo) {
      return (
        <>
          <Cartoes
            jogo={jogo}
            proximo={jogos[acoes.length + 1]}
            posicao={acoes.length + 1}
            total={jogos.length}
            erro={erro}
            ocupado={ocupado}
            onPassar={passar}
            onAbrir={() => router.push(`/jogo/${jogo.igdb_id}?de=jogar`)}
            onQuero={quero}
            onDesfazer={acoes.length ? desfazer : null}
          />
          <CreditoIGDB />
        </>
      );
    }
    if (acoes.every((a) => a.passou)) {
      return <Ajuste inicial={ajuste} onConcluir={ajustar} onMudar={mudarRespostas} onDesfazer={desfazer} />;
    }
    return (
      <View style={{ gap: 14 }}>
        <Titulo nivel={2}>{tr('Quer ver mais?')}</Titulo>
        <Botao titulo={tr('Ver mais 5')} variante="destaque" onPress={() => buscar(respostas, ajuste)} />
        <Botao titulo={tr('Mudar respostas')} onPress={mudarRespostas} />
        <View style={{ alignItems: 'flex-start' }}>
          <LinkTexto titulo={tr('Desfazer')} onPress={desfazer} />
        </View>
      </View>
    );
  }

  return (
    <Tela rodape>
      <Cabecalho titulo={tr('O que jogar')} />
      {conteudo()}
    </Tela>
  );
}

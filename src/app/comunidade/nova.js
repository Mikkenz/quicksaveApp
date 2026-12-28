import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Campo, Rotulo, Tela } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { CampoDescricao, CampoJogo } from '../../components/CamposComunidade';
import { CampoGenero } from '../../components/Generos';
import { EditorRegras } from '../../components/Regras';
import { LinhaComunidade } from '../../components/comunidades';
import { useAuth } from '../../lib/auth';
import { conferirComunidade, criarComunidade, textoDasRegras } from '../../lib/comunidades';
import { generoDe } from '../../lib/generos';
import { tr } from '../../lib/idioma';

/** Segundo passo de uma comunidade nova. O primeiro, o gênero, é /comunidade/generos?criar=1. */
export default function NovaComunidade() {
  const { genero: escolhido } = useLocalSearchParams();
  const { menorDeIdade } = useAuth();
  const [genero, setGenero] = useState(generoDe(escolhido)?.valor || null);
  const [jogo, setJogo] = useState(null);
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [regras, setRegras] = useState([]);
  const [conferido, setConferido] = useState(null);
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const ultima = useRef(0);

  // Confere o nome e o jogo enquanto a pessoa preenche
  useEffect(() => {
    const meu = ++ultima.current;
    const texto = nome.trim();
    if (!genero || (texto.length < 3 && !jogo)) {
      setConferido(null);
      return;
    }
    const t = setTimeout(async () => {
      const r = await conferirComunidade(texto, genero, jogo?.id);
      if (meu === ultima.current) setConferido(r);
    }, 400);
    return () => clearTimeout(t);
  }, [nome, genero, jogo]);

  const doJogo = jogo ? conferido?.game : null;
  const nomeOcupado = nome.trim().length >= 3 && conferido?.free === false;
  const parecidas = nome.trim().length >= 3 ? conferido?.similar || [] : [];

  async function criar() {
    setErro(null);
    if (nome.trim().length < 3) return setErro(tr('O nome precisa ter pelo menos 3 letras.'));
    if (nomeOcupado) return setErro(tr('Nome indisponível'));
    setSalvando(true);
    const r = await criarComunidade(nome.trim(), descricao.trim(), textoDasRegras(regras), genero, jogo?.id);
    setSalvando(false);
    if (r.erro) return setErro(r.erro);
    // Voltar da comunidade nova leva para a aba, não para os passos da criação
    router.dismissTo('/comunidades');
    router.push(`/comunidade/${r.dados}`);
  }

  if (menorDeIdade) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Nova comunidade')} />
        <Aviso tipo="info">{tr('No beta, só maiores de 18 anos podem criar comunidades.')}</Aviso>
      </Tela>
    );
  }
  if (!genero) return <Redirect href="/comunidade/generos?criar=1" />;

  return (
    <Tela>
      <Cabecalho titulo={tr('Nova comunidade')} />
      <CampoGenero valor={genero} onChange={setGenero} />
      <CampoJogo valor={jogo} onChange={setJogo} />
      {doJogo ? (
        <View style={{ gap: 2 }}>
          <Rotulo>{tr('Já existe em {0}', generoDe(genero).rotulo)}</Rotulo>
          <LinhaComunidade c={doJogo} detalhe={doJogo.is_member ? tr('você participa') : null} />
          {doJogo.is_member ? null : (
            <View style={{ marginTop: 12 }}>
              <Botao titulo={tr('Participar')} variante="destaque" onPress={() => router.push(`/comunidade/${doJogo.slug}?participar=1`)} />
            </View>
          )}
        </View>
      ) : (
        <>
          <Campo
            rotulo={tr('Nome')}
            value={nome}
            onChangeText={setNome}
            maxLength={50}
            placeholder={tr('Ex.: Jogos de terror')}
            erro={nomeOcupado ? tr('Nome indisponível') : null}
            dica={`${nome.length}/50`}
          />
          {parecidas.length ? (
            <View style={{ gap: 2 }}>
              <Rotulo>{tr('Comunidades parecidas')}</Rotulo>
              {parecidas.map((c) => <LinhaComunidade key={c.id} c={c} detalhe={c.is_member ? tr('você participa') : null} />)}
            </View>
          ) : null}
          <CampoDescricao rotulo={tr('Descrição (opcional)')} value={descricao} onChangeText={setDescricao} />
          <View style={{ gap: 8 }}>
            <Rotulo>{tr('Regras')}</Rotulo>
            <EditorRegras valor={regras} onChange={setRegras} />
          </View>
          <Aviso>{erro}</Aviso>
          <View style={{ flex: 1 }} />
          <Botao titulo={tr('Criar comunidade')} variante="destaque" onPress={criar} carregando={salvando} />
        </>
      )}
    </Tela>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Aviso, Rotulo, Tela, Texto } from '../../components/ui';
import { CabecalhoAba } from '../../components/Cabecalho';
import { CampoBusca } from '../../components/busca';
import { BotaoPequeno } from '../../components/social';
import { CartaoTopico, LinhaComunidade, detalheComunidade } from '../../components/comunidades';
import { FaixaGeneros } from '../../components/Generos';
import { useAuth } from '../../lib/auth';
import { AvisoResponsavel } from '../../components/AvisoConta';
import { buscarComunidades, buscarTopicos, comunidadesEmAlta, generosPopulares, minhasComunidades } from '../../lib/comunidades';
import { filtrarGeneros } from '../../lib/generos';
import { useTheme } from '../../theme';
import { tr } from '../../lib/idioma';

const abrirGenero = (g) => router.push(`/comunidade/genero/${g}`);

// Busca comunidades e tópicos ao mesmo tempo, e gêneros pelo nome
function Busca({ texto }) {
  const { cores } = useTheme();
  const [comunidades, setComunidades] = useState([]);
  const [posts, setPosts] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const ultima = useRef(0);

  useEffect(() => {
    const q = texto.trim();
    if (q.length < 2) {
      setComunidades([]);
      setPosts([]);
      return;
    }
    setBuscando(true);
    const meu = ++ultima.current;
    const t = setTimeout(async () => {
      const [c, p] = await Promise.all([buscarComunidades(q), buscarTopicos(q)]);
      if (meu !== ultima.current) return;
      setComunidades(c);
      setPosts(p);
      setBuscando(false);
    }, 350);
    return () => clearTimeout(t);
  }, [texto]);

  const generos = filtrarGeneros(texto);

  return (
    <View style={{ gap: 16 }}>
      {generos.length ? <FaixaGeneros generos={generos} onEscolher={abrirGenero} /> : null}
      {buscando ? <ActivityIndicator color={cores.link} /> : null}
      <View style={{ gap: 2 }}>
        <Rotulo>{tr('Comunidades')}</Rotulo>
        {!buscando && comunidades.length === 0 ? <Texto suave style={{ fontSize: 15 }}>{tr('Nenhuma comunidade encontrada.')}</Texto> : null}
        {comunidades.map((c) => <LinhaComunidade key={c.id} c={c} detalhe={c.is_member ? tr('você participa') : null} />)}
      </View>
      <View style={{ gap: 12 }}>
        <Rotulo>{tr('Tópicos')}</Rotulo>
        {!buscando && posts.length === 0 ? <Texto suave style={{ fontSize: 15 }}>{tr('Nenhum tópico encontrado.')}</Texto> : null}
        {posts.map((p) => <CartaoTopico key={p.id} t={p} />)}
      </View>
    </View>
  );
}

export default function Comunidades() {
  const { menorDeIdade, precisaAutorizacao } = useAuth();
  const [busca, setBusca] = useState('');
  const [minhas, setMinhas] = useState([]);
  const [alta, setAlta] = useState([]);
  const [generos, setGeneros] = useState([]);
  const [carregou, setCarregou] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (precisaAutorizacao) return;
      generosPopulares().then(setGeneros);
      Promise.all([minhasComunidades(), comunidadesEmAlta()]).then(([m, a]) => {
        setMinhas(m);
        setAlta(a);
        setCarregou(true);
      });
    }, [precisaAutorizacao])
  );

  if (precisaAutorizacao) {
    return (
      <Tela>
        <CabecalhoAba titulo={tr('Comunidades')} />
        <AvisoResponsavel texto={tr('Para ver as comunidades, seu responsável precisa autorizar. Enquanto isso, você pode usar o seu diário normalmente.')} />
      </Tela>
    );
  }

  return (
    <Tela>
      <CabecalhoAba
        titulo={tr('Comunidades')}
        direita={menorDeIdade ? null : <BotaoPequeno titulo={tr('Criar')} variante="primario" accessibilityLabel={tr('Criar comunidade')} onPress={() => router.push('/comunidade/generos?criar=1')} />}
      >
        <CampoBusca valor={busca} onChange={setBusca} placeholder={tr('Buscar comunidades e tópicos')} />
      </CabecalhoAba>

      {menorDeIdade ? (
        <Aviso tipo="info">{tr('Você pode ler e participar das comunidades. Postar e responder fica liberado a partir dos 18 anos.')}</Aviso>
      ) : null}

      {busca.trim().length >= 2 ? (
        <Busca texto={busca} />
      ) : (
        <>
          {generos.length ? <FaixaGeneros generos={generos} onEscolher={abrirGenero} aoVerTodos={() => router.push('/comunidade/generos')} /> : null}

          <View style={{ gap: 2 }}>
            <Rotulo>{tr('Suas comunidades')}</Rotulo>
            {carregou && minhas.length === 0 ? (
              <Texto suave style={{ fontSize: 15 }}>{tr('Você ainda não participa de nenhuma.')}</Texto>
            ) : null}
            {minhas.map((c) => (
              <LinhaComunidade key={c.id} c={c} detalhe={c.my_role === 'owner' ? tr('você criou') : c.my_role === 'mod' ? tr('você modera') : null} />
            ))}
          </View>

          <View style={{ gap: 2 }}>
            <Rotulo>{tr('Em alta')}</Rotulo>
            {carregou && alta.length === 0 ? <Texto suave style={{ fontSize: 15 }}>{tr('Ainda não há comunidades.')}</Texto> : null}
            {alta.map((c) => (
              <LinhaComunidade
                key={c.id}
                c={c}
                detalhe={detalheComunidade(c)}
              />
            ))}
          </View>
        </>
      )}
    </Tela>
  );
}

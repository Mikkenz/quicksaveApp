import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Aviso, Botao, Campo, Rotulo, Tela, Texto } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { CampoBusca } from '../../components/busca';
import { semAcento } from '../../components/CompanhiaJogo';
import { IconeGrupo } from '../../components/icons';
import { Avatar } from '../../components/social';
import { MAX_INDICACOES, indicarJogo, meusAmigos, meusGrupos } from '../../lib/social';
import { useJogo } from '../../lib/useJogo';
import { useTheme } from '../../theme';
import { tr } from '../../lib/idioma';

function LinhaEscolha({ titulo, detalhe, figura, marcado, parado, onPress }) {
  const { cores, fonts, borda } = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={marcado}
      aria-disabled={parado}
      aria-label={`${titulo}, ${detalhe}`}
      disabled={parado}
      onPress={onPress}
      style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 2, borderColor: cores.divisor, opacity: parado ? 0.6 : 1 }}
    >
      {figura}
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 16, color: cores.texto }} numberOfLines={1}>{titulo}</Text>
        <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }} numberOfLines={1}>{detalhe}</Text>
      </View>
      <View style={{ width: 26, height: 26, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 6, backgroundColor: marcado ? cores.primario : cores.superficie, alignItems: 'center', justifyContent: 'center' }}>
        {marcado ? <Text style={{ fontFamily: fonts.display, fontSize: 14, lineHeight: 18, color: cores.textoNoPrimario }}>✓</Text> : null}
      </View>
    </Pressable>
  );
}

/** Enviar um jogo para amigos e grupos, vários de uma vez, com uma mensagem opcional. */
export default function Indicar() {
  const { id } = useLocalSearchParams();
  const { cores, borda } = useTheme();
  const insets = useSafeAreaInsets();
  const { jogo } = useJogo(id);
  const [contatos, setContatos] = useState(null); // { amigos, grupos }
  const [escolhidos, setEscolhidos] = useState([]); // 'a:id' ou 'g:id'
  const [busca, setBusca] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const [enviados, setEnviados] = useState(0);

  useEffect(() => {
    let vale = true;
    Promise.all([meusAmigos(), meusGrupos()]).then(([amigos, grupos]) => {
      if (vale) setContatos({ amigos, grupos: grupos.filter((g) => g.my_status === 'member' && g.members > 1) });
    });
    return () => {
      vale = false;
    };
  }, []);

  const voltar = () => (router.canGoBack() ? router.back() : router.replace(`/jogo/${id}`));
  const alternar = (chave) => setEscolhidos((l) => (l.includes(chave) ? l.filter((x) => x !== chave) : [...l, chave]));
  const ids = (tipo) => escolhidos.filter((x) => x.startsWith(tipo)).map((x) => x.slice(2));

  async function enviar() {
    setErro(null);
    setEnviando(true);
    const r = await indicarJogo(Number(id), ids('a:'), ids('g:'), mensagem);
    setEnviando(false);
    if (r.erro) return setErro(r.erro);
    setEnviados(r.dados);
  }

  const termo = semAcento(busca.trim().replace(/^@/, ''));
  const grupos = (contatos?.grupos || []).filter((g) => semAcento(g.name).includes(termo));
  const amigos = (contatos?.amigos || []).filter((a) => semAcento(`${a.username} ${a.display_name || ''}`).includes(termo));
  const total = (contatos?.grupos.length || 0) + (contatos?.amigos.length || 0);
  const cheio = escolhidos.length >= MAX_INDICACOES;
  const estado = (chave) => {
    const marcado = escolhidos.includes(chave);
    return { marcado, parado: cheio && !marcado, onPress: () => alternar(chave) };
  };

  if (enviados) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Enviar {0}', jogo?.name || tr('um jogo'))} />
        <Aviso tipo="sucesso">
          {enviados < escolhidos.length
            ? tr('Enviado para {0} de {1}. Os outros já receberam este jogo de você hoje.', enviados, escolhidos.length)
            : tr('Enviado para {0}.', enviados)}
        </Aviso>
        <Botao titulo={tr('Pronto')} variante="primario" onPress={voltar} />
      </Tela>
    );
  }

  return (
    <Tela
      fixo={
        total ? (
          <View style={{ padding: 16, paddingBottom: insets.bottom + 16, gap: 12, backgroundColor: cores.fundo, borderTopWidth: borda.largura, borderColor: cores.borda }}>
            <Aviso>{erro}</Aviso>
            <Campo rotulo={tr('Mensagem (opcional)')} value={mensagem} onChangeText={setMensagem} maxLength={140} />
            <Botao
              titulo={escolhidos.length ? tr('Enviar para {0}', escolhidos.length) : tr('Enviar')}
              variante="destaque"
              desabilitado={!escolhidos.length}
              carregando={enviando}
              onPress={enviar}
            />
          </View>
        ) : null
      }
    >
      <Cabecalho titulo={tr('Enviar {0}', jogo?.name || tr('um jogo'))} />
      {contatos === null ? <ActivityIndicator color={cores.link} /> : null}
      {contatos && !total ? (
        <>
          <Texto suave>{tr('Você ainda não tem amigos nem grupos.')}</Texto>
          <Botao titulo={tr('Encontrar amigos')} variante="primario" onPress={() => router.push('/amigos')} />
        </>
      ) : null}
      {total > 6 ? <CampoBusca valor={busca} onChange={setBusca} placeholder={tr('Buscar amigo ou grupo')} /> : null}
      {total && !grupos.length && !amigos.length ? <Texto suave>{tr('Nenhum amigo ou grupo com esse nome.')}</Texto> : null}
      {grupos.length ? (
        <View>
          <Rotulo>{tr('Grupos')}</Rotulo>
          {grupos.map((g) => (
            <LinhaEscolha
              key={g.id}
              titulo={g.name}
              detalhe={`${g.members} ${tr('pessoas')}`}
              figura={<View style={{ width: 40, alignItems: 'center' }}><IconeGrupo cor={cores.link} /></View>}
              {...estado(`g:${g.id}`)}
            />
          ))}
        </View>
      ) : null}
      {amigos.length ? (
        <View>
          <Rotulo>{tr('Amigos')}</Rotulo>
          {amigos.map((a) => (
            <LinhaEscolha
              key={a.id}
              titulo={a.display_name || `@${a.username}`}
              detalhe={`@${a.username}`}
              figura={<Avatar url={a.avatar_url} nome={a.display_name || a.username} />}
              {...estado(`a:${a.id}`)}
            />
          ))}
        </View>
      ) : null}
    </Tela>
  );
}

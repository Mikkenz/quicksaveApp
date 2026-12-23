import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Aviso, Cartao, Rotulo, Tela, Texto, Titulo } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { Avatar, BotaoPequeno } from '../../components/social';
import { Acao, BotaoCurtir, Etiqueta } from '../../components/comunidades';
import { IconeEnviar } from '../../components/icons';
import { JogosAnexados, SeletorJogos } from '../../components/SeletorJogos';
import { Denunciar } from '../../components/Denunciar';
import { ListaMencoes, TextoComMencoes, useMencoes } from '../../components/Mencoes';
import { ConteudoSpoiler, MarcarSpoiler } from '../../components/Spoiler';
import {
  agruparConversas,
  apagarResposta,
  apagarTopico,
  comunidade as buscarComunidade,
  participar,
  curtirResposta,
  curtirTopico,
  moderarResposta,
  moderarTopico,
  respostas as buscarRespostas,
  responder,
  rotuloTipo,
  topico as buscarTopico,
} from '../../lib/comunidades';
import { tempoRelativo } from '../../lib/social';
import { useTheme } from '../../theme';
import { tr } from '../../lib/idioma';

const RESPOSTAS_VISIVEIS = 3; // por conversa, antes do "Ver mais"

function Autor({ username, avatar, quando, editado }) {
  const { cores, fonts } = useTheme();
  return (
    <Pressable role="link" aria-label={tr('Perfil de @{0}', username)} onPress={() => router.push(`/u/${username}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
      <Avatar url={avatar} nome={username} tamanho={30} />
      <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 14, color: cores.texto }}>@{username}</Text> · {tempoRelativo(quando)}
        {editado ? tr(' · editado') : ''}
      </Text>
    </Pressable>
  );
}

function AvisoRemovido({ porAutor, escondido }) {
  return (
    <Texto suave style={{ fontSize: 15, fontStyle: 'italic' }}>
      {escondido ? tr('Escondido após denúncias, aguardando a moderação.') : porAutor ? tr('Removido pelo autor.') : tr('Removido pela moderação.')}
    </Texto>
  );
}

function Resposta({ r, podeModerar, aoResponder, aoMudar, aoErro, guardarRef }) {
  const { cores, fonts } = useTheme();
  const [confirmar, setConfirmar] = useState(null);
  const fora = r.removed || r.hidden;

  async function executar(chave, promessa) {
    if (confirmar !== chave) return setConfirmar(chave);
    setConfirmar(null);
    const res = await promessa();
    if (res.erro) return aoErro(res.erro);
    aoMudar();
  }

  return (
    <View
      collapsable={false}
      ref={(no) => {
        guardarRef(r.id, no);
      }}
      style={{ gap: 6, paddingVertical: 10 }}
    >
      <Autor username={r.username} avatar={r.avatar_url} quando={r.created_at} editado={r.edited} />
      {fora && !podeModerar ? (
        <AvisoRemovido porAutor={r.removed_by_author} escondido={r.hidden && !r.removed} />
      ) : (
        <>
          {fora ? <AvisoRemovido porAutor={r.removed_by_author} escondido={r.hidden && !r.removed} /> : null}
          <ConteudoSpoiler spoiler={r.has_spoilers} aberto={r.is_author}>
            <View style={{ gap: 6 }}>
              <TextoComMencoes mencoes={r.mentions} style={{ fontFamily: fonts.corpo, fontSize: 16, lineHeight: 23, color: cores.texto, opacity: fora ? 0.6 : 1 }}>{r.body}</TextoComMencoes>
              <JogosAnexados jogos={r.games} largura={48} />
            </View>
          </ConteudoSpoiler>
        </>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
        {fora ? null : (
          <BotaoCurtir
            curtido={r.liked}
            total={r.like_count}
            rotulo={tr('Curtir resposta')}
            aoTocar={async () => {
              const res = await curtirResposta(r.id);
              if (res.erro) aoErro(res.erro);
              else aoMudar();
            }}
          />
        )}
        {aoResponder && !fora ? <Acao titulo={tr('Responder')} rotulo={tr('Responder @{0}', r.username)} onPress={() => aoResponder(r)} /> : null}
        {r.is_author && !r.removed ? (
          <Acao titulo={confirmar === 'apagar' ? tr('Confirmar') : tr('Apagar')} perigo onPress={() => executar('apagar', () => apagarResposta(r.id))} />
        ) : null}
        {podeModerar && !r.is_author ? (
          fora ? (
            <Acao titulo={confirmar === 'restaurar' ? tr('Confirmar') : tr('Restaurar')} onPress={() => executar('restaurar', () => moderarResposta(r.id, 'restore'))} />
          ) : (
            <Acao titulo={confirmar === 'remover' ? tr('Confirmar') : tr('Remover')} perigo onPress={() => executar('remover', () => moderarResposta(r.id, 'remove'))} />
          )
        ) : null}
        {!r.is_author && !fora ? <Denunciar tipo="reply" alvo={r.id} descricao={tr('esta resposta')} compacto /> : null}
      </View>
    </View>
  );
}

/** Uma mensagem e as respostas dela, ligadas por uma linha. */
function Conversa({ c, aberta, aoAbrir, ...resto }) {
  const { cores, fonts } = useTheme();
  const escondidas = aberta ? 0 : Math.max(c.respostas.length - RESPOSTAS_VISIVEIS, 0);
  return (
    <View style={{ borderBottomWidth: 2, borderColor: cores.divisor }}>
      <Resposta r={c.inicio} {...resto} />
      {c.respostas.length ? (
        <View style={{ marginLeft: 13, paddingLeft: 14, marginBottom: 10, borderLeftWidth: 3, borderColor: cores.link }}>
          {escondidas ? (
            <Pressable role="button" onPress={() => aoAbrir(c.id)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, color: cores.link }}>
                {escondidas === 1 ? tr('Ver mais 1 resposta') : tr('Ver mais {0} respostas', escondidas)}
              </Text>
            </Pressable>
          ) : null}
          {c.respostas.slice(escondidas).map((r) => (
            <Resposta key={r.id} r={r} {...resto} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default function PaginaTopico() {
  const { id, resposta: respostaAvisada } = useLocalSearchParams();
  const topicoId = Number(id);
  const { cores, fonts, borda } = useTheme();
  const [t, setT] = useState(undefined);
  const [lista, setLista] = useState([]);
  const [texto, setTexto] = useState('');
  const [jogos, setJogos] = useState([]);
  const [anexar, setAnexar] = useState(false);
  const [spoiler, setSpoiler] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [confirmar, setConfirmar] = useState(null);
  const [erro, setErro] = useState(null);
  const [com, setCom] = useState(null); // comunidade do tópico (para saber se você participa)
  const [verRegras, setVerRegras] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [respondendo, setRespondendo] = useState(null); // { id, username, prefixo }; vazio = conversa nova
  const [escrevendo, setEscrevendo] = useState(false); // mostra spoiler, jogos e Responder embaixo da caixa
  const [erroEnvio, setErroEnvio] = useState(null);
  const [abertas, setAbertas] = useState({}); // conversas com todas as respostas à mostra
  const [alvo, setAlvo] = useState(null); // resposta que deve ficar visível assim que a lista carregar
  const mencoes = useMencoes({ texto, setTexto, comunidadeId: t?.community_id, topicoId });
  const conversas = useMemo(() => agruparConversas(lista), [lista]);
  const rolagem = useRef(null);
  const posicao = useRef(0);
  const caixa = useRef(null);
  const linhas = useRef({});
  const guardarRef = useCallback((chave, no) => {
    if (no) linhas.current[chave] = no;
    else delete linhas.current[chave];
  }, []);

  /** Rola só o necessário para a resposta ficar inteira entre o topo e a caixa de texto. */
  const mostrarResposta = useCallback((chave, animar = true) => {
    const linha = linhas.current[chave];
    if (!linha || !rolagem.current) return;
    linha.measureInWindow((x, y, largura, altura) => {
      const rolar = (fim) => {
        const sobra = y + altura + 8 - fim;
        const falta = y - 90;
        const desvio = falta < 0 || altura > fim - 90 ? falta : Math.max(sobra, 0);
        if (desvio) rolagem.current?.scrollTo({ y: Math.max(posicao.current + desvio, 0), animated: animar });
      };
      if (caixa.current) caixa.current.measureInWindow((cx, cy) => rolar(cy));
      else rolar(Dimensions.get('window').height);
    });
  }, []);

  useEffect(() => {
    if (Number(respostaAvisada)) setAlvo(Number(respostaAvisada));
  }, [respostaAvisada]);

  useEffect(() => {
    const r = alvo && lista.find((x) => x.id === alvo);
    if (!r) return undefined;
    if (r.parent_id) setAbertas((a) => (a[r.parent_id] ? a : { ...a, [r.parent_id]: true }));
    // Duas vezes: logo que aparece e depois que a tela se acomoda (fontes, capas e o cartão de participar)
    const primeira = setTimeout(() => mostrarResposta(alvo, false), 300);
    const segunda = setTimeout(() => {
      mostrarResposta(alvo, false);
      setAlvo(null);
    }, 1200);
    return () => {
      clearTimeout(primeira);
      clearTimeout(segunda);
    };
  }, [alvo, lista, mostrarResposta]);

  const semPrefixo = (s) => (respondendo?.prefixo && s.startsWith(respondendo.prefixo) ? s.slice(respondendo.prefixo.length) : s);

  function responderA(r) {
    // Dentro de uma conversa, o @ mostra a quem é a resposta. Na mensagem que começou a conversa, a linha já mostra.
    const prefixo = r.parent_id && !r.is_author ? `@${r.username} ` : '';
    const resto = semPrefixo(texto);
    setTexto(prefixo && !resto.startsWith(prefixo) ? prefixo + resto : resto);
    setRespondendo({ id: r.id, username: r.username, prefixo });
    setEscrevendo(true);
    setErroEnvio(null);
    mencoes.ref.current?.focus();
    setTimeout(() => mostrarResposta(r.id), 100);
  }

  function cancelarResposta() {
    setTexto(semPrefixo(texto));
    setRespondendo(null);
  }

  const carregar = useCallback(async () => {
    if (!Number.isInteger(topicoId)) return setT(null);
    const [top, resp] = await Promise.all([buscarTopico(topicoId), buscarRespostas(topicoId)]);
    setT(top);
    setLista(resp);
    if (top) buscarComunidade(top.community_slug).then(setCom);
  }, [topicoId]);

  async function entrarNaComunidade() {
    // Com regras, mostra antes; o segundo toque confirma
    if (com.rules && !verRegras) return setVerRegras(true);
    setErro(null);
    setEntrando(true);
    const r = await participar(com.id);
    setEntrando(false);
    if (r.erro) return setErro(r.erro);
    setVerRegras(false);
    carregar();
  }

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar])
  );

  const vazio = !semPrefixo(texto).trim();

  // Teclado fechado sem nada escrito: a caixa volta ao tamanho normal. Com algo escrito, continua como está.
  const nadaEscrito = vazio && !jogos.length && !spoiler && !anexar && !enviando;
  const campoTexto = mencoes.ref;
  useEffect(() => {
    const ouvinte = Keyboard.addListener('keyboardDidHide', () => {
      // O campo perde o foco junto, para o próximo toque abrir o teclado de novo
      campoTexto.current?.blur();
      if (!nadaEscrito) return;
      setTexto('');
      setRespondendo(null);
      setErroEnvio(null);
      setEscrevendo(false);
    });
    return () => ouvinte.remove();
  }, [nadaEscrito, campoTexto]);

  async function enviar() {
    if (vazio || enviando) return;
    setErroEnvio(null);
    setEnviando(true);
    const r = await responder(topicoId, texto.trim(), jogos.map((j) => j.id), spoiler, respondendo?.id);
    setEnviando(false);
    if (r.erro) return setErroEnvio(r.erro);
    setTexto('');
    setRespondendo(null);
    setAlvo(r.dados);
    setSpoiler(false);
    setJogos([]);
    setAnexar(false);
    carregar();
  }

  async function moderar(acao, chave) {
    if (chave && confirmar !== chave) return setConfirmar(chave);
    setConfirmar(null);
    setErro(null);
    const r = acao === 'apagar' ? await apagarTopico(topicoId) : await moderarTopico(topicoId, acao);
    if (r.erro) return setErro(r.erro);
    carregar();
  }

  if (t === undefined) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Tópico')} />
        <ActivityIndicator color={cores.link} />
      </Tela>
    );
  }
  if (!t) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Tópico')} />
        <Texto suave>{tr('Este tópico não existe mais ou não está disponível.')}</Texto>
      </Tela>
    );
  }

  const fora = t.removed || t.hidden;

  const caixaDeResposta = t.can_reply ? (
    <View
      ref={caixa}
      collapsable={false}
      onLayout={() => respondendo && mostrarResposta(respondendo.id)}
      style={{ gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: borda.largura, borderColor: cores.borda, backgroundColor: cores.fundo }}
    >
      <ListaMencoes mencoes={mencoes} />
      {respondendo ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: -6 }}>
          <Text style={{ flex: 1, fontFamily: fonts.monoMedia, fontSize: 12, color: cores.link }} numberOfLines={1}>{tr('Respondendo a @{0}', respondendo.username)}</Text>
          <Pressable role="button" aria-label={tr('Cancelar resposta a @{0}', respondendo.username)} onPress={cancelarResposta} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 20, color: cores.texto }}>×</Text>
          </Pressable>
        </View>
      ) : null}
      {anexar ? (
        <ScrollView style={{ maxHeight: 200, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
          <SeletorJogos valor={jogos} onChange={setJogos} maximo={3} />
        </ScrollView>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <TextInput
          {...mencoes.campo}
          onFocus={() => {
            mencoes.campo.onFocus();
            setEscrevendo(true);
          }}
          aria-label={tr('Escrever resposta')}
          placeholder={tr('Escreva uma resposta')}
          placeholderTextColor={cores.textoSuave}
          value={texto}
          onChangeText={setTexto}
          maxLength={3000}
          multiline
          style={{ flex: 1, minHeight: 48, maxHeight: 130, textAlignVertical: 'top', borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 12, backgroundColor: cores.superficie, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.corpo, fontSize: 16, color: cores.texto }}
        />
        {escrevendo ? (
          <Pressable
            role="button"
            aria-label={enviando ? tr('Enviando...') : tr('Responder')}
            aria-disabled={vazio || enviando}
            disabled={vazio || enviando}
            onPress={enviar}
            style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 12, backgroundColor: cores.primario, opacity: vazio ? 0.5 : 1 }}
          >
            {enviando ? <ActivityIndicator color={cores.textoNoPrimario} /> : <IconeEnviar cor={cores.textoNoPrimario} />}
          </Pressable>
        ) : null}
      </View>
      <Aviso>{erroEnvio}</Aviso>
      {escrevendo ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {/* Largura garantida: sem ela, o Android espreme o texto da caixinha até sumir */}
          <View style={{ flex: 1 }}>
            <MarcarSpoiler valor={spoiler} onChange={setSpoiler} />
          </View>
          <BotaoPequeno titulo={anexar ? tr('Fechar jogos') : tr('Anexar jogo')} onPress={() => setAnexar(!anexar)} />
        </View>
      ) : null}
    </View>
  ) : null;

  return (
    <Tela
      key="pronto" // a rolagem precisa nascer com a ref, e não herdar a da tela de carregando
      rodape
      fixo={caixaDeResposta}
      rolagem={{
        ref: rolagem,
        scrollEventThrottle: 16,
        onScroll: (e) => {
          posicao.current = e.nativeEvent.contentOffset.y;
        },
        // O teclado abriu ou a caixa cresceu: a mensagem que está sendo respondida continua à vista
        onLayout: () => respondendo && mostrarResposta(respondendo.id),
      }}
    >
      <Cabecalho titulo={t.community_name} />
      <Pressable role="link" onPress={() => router.push(`/comunidade/${t.community_slug}`)} style={{ minHeight: 44, justifyContent: 'center', marginTop: -12 }}>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, color: cores.link }}>{tr('VER A COMUNIDADE')}</Text>
      </Pressable>

      <Cartao style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Etiqueta texto={rotuloTipo(t.kind)} destaque={t.kind === 'indicacao'} />
          {t.pinned ? <Etiqueta texto={tr('Fixado')} /> : null}
          {t.locked ? <Etiqueta texto={tr('Trancado')} /> : null}
        </View>
        <Titulo nivel={2}>{t.title}</Titulo>
        <Autor username={t.username} avatar={t.avatar_url} quando={t.created_at} editado={t.edited} />
        {fora ? <AvisoRemovido porAutor={t.removed_by_author} escondido={t.hidden && !t.removed} /> : null}
        <ConteudoSpoiler spoiler={t.has_spoilers} aberto={t.is_author}>
          <View style={{ gap: 10 }}>
            {t.body ? <TextoComMencoes mencoes={t.mentions} style={{ fontFamily: fonts.corpo, fontSize: 17, lineHeight: 25, color: cores.texto, opacity: fora ? 0.6 : 1 }}>{t.body}</TextoComMencoes> : null}
            <JogosAnexados jogos={t.games} largura={72} />
          </View>
        </ConteudoSpoiler>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
          {fora ? null : (
            <BotaoCurtir
              curtido={t.liked}
              total={t.like_count}
              rotulo={tr('Curtir tópico')}
              aoTocar={async () => {
                const r = await curtirTopico(t.id);
                if (r.erro) setErro(r.erro);
                else carregar();
              }}
            />
          )}
          {t.is_author && !t.removed ? (
            <>
              <Acao titulo={tr('Editar')} onPress={() => router.push(`/topico/novo?editar=${t.id}`)} />
              <Acao titulo={confirmar === 'apagar' ? tr('Confirmar') : tr('Apagar')} perigo onPress={() => moderar('apagar', 'apagar')} />
            </>
          ) : null}
          {!t.is_author && !fora ? <Denunciar tipo="post" alvo={t.id} descricao={tr('este tópico')} compacto /> : null}
        </View>
      </Cartao>

      {com && !com.my_role && !com.banned && !fora ? (
        <View style={{ gap: 10, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: borda.raioCartao, borderStyle: 'dashed', padding: 14 }}>
          <Texto style={{ fontSize: 16 }}>
            {tr('Você ainda não participa de ')}<Text style={{ fontFamily: fonts.corpoForte }}>{com.name}</Text>{tr('. Participe para responder e ver os tópicos novos na aba Comunidades.')}
          </Texto>
          {verRegras && com.rules ? (
            <View style={{ gap: 4 }}>
              <Rotulo>{tr('Regras')}</Rotulo>
              <Texto style={{ fontSize: 15 }}>{com.rules}</Texto>
            </View>
          ) : null}
          <BotaoPequeno
            titulo={entrando ? tr('Entrando...') : verRegras && com.rules ? tr('Aceito as regras, participar') : tr('Participar da comunidade')}
            variante="primario"
            onPress={entrarNaComunidade}
            desabilitado={entrando}
          />
        </View>
      ) : null}

      {t.can_moderate ? (
        <View style={{ gap: 6 }}>
          <Rotulo>{tr('Moderação')}</Rotulo>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <BotaoPequeno titulo={t.pinned ? tr('Desafixar') : tr('Fixar')} onPress={() => moderar(t.pinned ? 'unpin' : 'pin')} />
            <BotaoPequeno titulo={t.locked ? tr('Destrancar') : tr('Trancar')} onPress={() => moderar(t.locked ? 'unlock' : 'lock')} />
            {fora ? (
              <BotaoPequeno titulo={confirmar === 'restore' ? tr('Confirmar') : tr('Restaurar')} onPress={() => moderar('restore', 'restore')} />
            ) : (
              <BotaoPequeno titulo={confirmar === 'remove' ? tr('Confirmar remoção') : tr('Remover')} variante="destaque" onPress={() => moderar('remove', 'remove')} />
            )}
          </View>
        </View>
      ) : null}

      <Aviso>{erro}</Aviso>

      <Rotulo>{tr('Respostas ({0})', lista.length)}</Rotulo>
      {lista.length === 0 ? <Texto suave style={{ fontSize: 15 }}>{tr('Ninguém respondeu ainda.')}</Texto> : null}
      <View>
        {conversas.map((c) => (
          <Conversa
            key={c.id}
            c={c}
            aberta={Boolean(abertas[c.id])}
            aoAbrir={(chave) => setAbertas((a) => ({ ...a, [chave]: true }))}
            podeModerar={t.can_moderate}
            aoResponder={t.can_reply ? responderA : null}
            aoMudar={carregar}
            aoErro={setErro}
            guardarRef={guardarRef}
          />
        ))}
      </View>

      {t.can_reply ? null : t.locked ? (
        <Texto suave style={{ fontSize: 15 }}>{tr('Este tópico foi trancado pela moderação.')}</Texto>
      ) : fora || (com && !com.my_role) ? null : (
        <Texto suave style={{ fontSize: 15 }}>{tr('Responder fica liberado a partir dos 18 anos.')}</Texto>
      )}
    </Tela>
  );
}

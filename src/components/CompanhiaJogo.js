import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Aviso, Botao, Cartao, Rotulo, Texto, Titulo } from './ui';
import { CampoBusca } from './busca';
import { Avatar, BotaoPequeno } from './social';
import { MAX_MARCADOS, amigosJogando, companhiaNoJogo, marcarAmigos, meusAmigos, responderMarcacao } from '../lib/social';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

/** Título do campo conforme o status do registro. */
export const rotuloCompanhia = (status) => (status === 'finished' || status === 'dropped' ? tr('Joguei com') : tr('Jogando com'));

export const semAcento = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Etiqueta com o @ da pessoa. Com "onTirar", tem o × no fim. aoAbrir: antes de ir para o perfil. */
function Pessoa({ pessoa, onTirar, aoAbrir }) {
  const { cores, fonts } = useTheme();
  const esperando = pessoa.state !== 'accepted';
  return (
    <View
      style={{
        maxWidth: '100%',
        minHeight: ALVO_TOQUE,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: cores.borda,
        borderRadius: 22,
        backgroundColor: cores.superficie,
      }}
    >
      <Pressable
        role="link"
        aria-label={tr('Perfil de @{0}', pessoa.username)}
        onPress={() => {
          aoAbrir?.();
          router.push(`/u/${pessoa.username}`);
        }}
        style={{ flexShrink: 1, minHeight: ALVO_TOQUE - 4, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: onTirar ? 0 : 14 }}
      >
        <Avatar url={pessoa.avatar_url} nome={pessoa.username} tamanho={28} />
        <Text style={{ flexShrink: 1, fontFamily: fonts.monoMedia, fontSize: 13, color: cores.texto }} numberOfLines={1}>
          @{pessoa.username}
          {esperando ? <Text style={{ fontFamily: fonts.mono, color: cores.textoSuave }}>{tr(' · esperando')}</Text> : null}
        </Text>
      </Pressable>
      {onTirar ? (
        <Pressable
          role="button"
          aria-label={tr('Tirar {0}', `@${pessoa.username}`)}
          onPress={onTirar}
          style={{ width: ALVO_TOQUE, minHeight: ALVO_TOQUE - 4, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: fonts.display, fontSize: 20, color: cores.texto }}>×</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Lista de amigos para marcar. Tocar marca ou desmarca. */
function EscolherAmigos({ visivel, amigos, valor, recusados, onAlternar, onFechar }) {
  const { cores, fonts, borda } = useTheme();
  const [busca, setBusca] = useState('');
  const termo = semAcento(busca.trim().replace(/^@/, ''));
  const lista = termo ? amigos.filter((a) => semAcento(`${a.username} ${a.display_name || ''}`).includes(termo)) : amigos;
  const cheio = valor.length >= MAX_MARCADOS;

  return (
    <Modal visible={visivel} animationType="slide" onRequestClose={onFechar}>
      <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }} edges={['top', 'bottom']}>
        <View style={{ flex: 1, padding: 20, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Titulo nivel={2} style={{ fontSize: 22 }}>{tr('Marcar amigos')}</Titulo>
            <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: cores.textoSuave }}>{`${valor.length}/${MAX_MARCADOS}`}</Text>
          </View>
          {amigos.length > 6 ? <CampoBusca valor={busca} onChange={setBusca} placeholder={tr('Buscar um amigo')} /> : null}
          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
            {lista.length === 0 ? <Texto suave>{tr('Nenhum amigo com esse nome.')}</Texto> : null}
            {lista.map((a) => {
              const marcado = valor.some((v) => v.id === a.id);
              const recusou = !marcado && recusados.has(a.id);
              const parado = recusou || (cheio && !marcado);
              return (
                <Pressable
                  key={a.id}
                  role="checkbox"
                  aria-checked={marcado}
                  aria-disabled={parado}
                  aria-label={`@${a.username}`}
                  disabled={parado}
                  onPress={() => onAlternar(a)}
                  style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 2, borderColor: cores.divisor }}
                >
                  <Avatar url={a.avatar_url} nome={a.display_name || a.username} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 16, color: parado ? cores.textoSuave : cores.texto }} numberOfLines={1}>
                      {a.display_name || `@${a.username}`}
                    </Text>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }} numberOfLines={1}>
                      {recusou ? tr('Não dá para marcar neste jogo') : `@${a.username}`}
                    </Text>
                  </View>
                  {recusou ? null : (
                    <View
                      style={{
                        width: 26,
                        height: 26,
                        borderWidth: borda.largura,
                        borderColor: parado ? cores.divisor : cores.borda,
                        borderRadius: 6,
                        backgroundColor: marcado ? cores.primario : cores.superficie,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {marcado ? <Text style={{ fontFamily: fonts.display, fontSize: 14, lineHeight: 18, color: cores.textoNoPrimario }}>✓</Text> : null}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
          <Botao titulo={tr('Pronto')} variante="primario" onPress={onFechar} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

/**
 * Campo "Jogando com" do registro. valor: pessoas marcadas ([{ id, username, state }]).
 * Quem não tem amigos nem marcações não vê o campo.
 */
export function CampoCompanhia({ status, valor, recusados, onChange }) {
  const { cores, fonts } = useTheme();
  const [amigos, setAmigos] = useState([]);
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    let ativo = true;
    meusAmigos().then((l) => ativo && setAmigos(l));
    return () => {
      ativo = false;
    };
  }, []);

  if (!amigos.length && !valor.length) return null;

  const tirar = (id) => onChange(valor.filter((v) => v.id !== id));
  const alternar = (a) => (valor.some((v) => v.id === a.id) ? tirar(a.id) : onChange([...valor, { ...a, state: 'new' }]));

  return (
    <View style={{ gap: 8 }}>
      <Rotulo>{rotuloCompanhia(status)}</Rotulo>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {valor.map((p) => <Pessoa key={p.id} pessoa={p} onTirar={() => tirar(p.id)} />)}
        {amigos.length ? (
          <Pressable
            role="button"
            onPress={() => setAberto(true)}
            style={{ minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: cores.borda, borderRadius: 22 }}
          >
            <Text style={{ fontFamily: fonts.monoMedia, fontSize: 13, color: cores.texto }}>{tr('+ Marcar amigo')}</Text>
          </Pressable>
        ) : null}
      </View>
      <EscolherAmigos visivel={aberto} amigos={amigos} valor={valor} recusados={recusados} onAlternar={alternar} onFechar={() => setAberto(false)} />
    </View>
  );
}

/** Confirmar ou Não, para quem foi marcado. aoResponder(aceitou, erro). */
export function BotoesMarcacao({ jogoId, pessoaId, username, aoResponder }) {
  const [enviando, setEnviando] = useState(false);
  async function responder(aceitar) {
    if (enviando) return;
    setEnviando(true);
    const r = await responderMarcacao(jogoId, pessoaId, aceitar);
    setEnviando(false);
    aoResponder(aceitar, r.erro);
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <BotaoPequeno titulo={tr('Confirmar')} variante="primario" desabilitado={enviando} accessibilityLabel={tr('Confirmar marcação de @{0}', username)} onPress={() => responder(true)} />
      <BotaoPequeno titulo={tr('Não')} desabilitado={enviando} accessibilityLabel={tr('Recusar marcação de @{0}', username)} onPress={() => responder(false)} />
    </View>
  );
}

/**
 * Marcações de um jogo: convites para responder, com quem a pessoa joga e os amigos jogando agora.
 * "versao" muda quando a tela volta a aparecer, para ler tudo de novo.
 */
export function useCompanhia({ gameId, status, versao }) {
  const [dados, setDados] = useState({ marcados: [], jogando: [] });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    Promise.all([companhiaNoJogo(gameId), amigosJogando(gameId)]).then(([marcados, jogando]) => ativo && setDados({ marcados, jogando }));
    return () => {
      ativo = false;
    };
  }, [gameId, status, versao, tentativa]);

  const { marcados, jogando } = dados;
  return {
    pedidos: marcados.filter((m) => m.state === 'received'),
    comigo: marcados.filter((m) => m.state === 'accepted' || m.state === 'sent'),
    outros: jogando.filter((a) => !marcados.some((m) => m.id === a.id && m.state !== 'declined')),
    recarregar: () => setTentativa((n) => n + 1),
  };
}

/** Página do jogo: "@fulano marcou você neste jogo", com os botões de resposta. */
export function ConvitesDoJogo({ gameId, companhia }) {
  const [erro, setErro] = useState(null);
  return (
    <>
      {companhia.pedidos.map((p) => (
        <Cartao key={p.id} style={{ gap: 10, padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar url={p.avatar_url} nome={p.username} />
            <Texto style={{ flex: 1 }}>{tr('@{0} marcou você neste jogo.', p.username)}</Texto>
          </View>
          <BotoesMarcacao
            jogoId={gameId}
            pessoaId={p.id}
            username={p.username}
            aoResponder={(_, msg) => {
              setErro(msg || null);
              companhia.recarregar();
            }}
          />
        </Cartao>
      ))}
      <Aviso>{erro}</Aviso>
    </>
  );
}

/** Gaveta de opções do jogo: "Jogando com" e "Amigos jogando agora". aoSair: antes de abrir um perfil. */
export function CompanhiaDoJogo({ gameId, status, companhia, aoSair }) {
  const [erro, setErro] = useState(null);
  const temRegistro = !!status && status !== 'wishlist';
  const { comigo, outros, recarregar } = companhia;

  async function sair(p) {
    setErro(null);
    const r = await marcarAmigos(gameId, [], [p.id]);
    if (r.erro) setErro(r.erro);
    recarregar();
  }

  return (
    <>
      <Aviso>{erro}</Aviso>
      {comigo.length ? (
        <View style={{ gap: 8 }}>
          <Rotulo>{rotuloCompanhia(status)}</Rotulo>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {/* Sem registro não há onde editar: o × fica aqui */}
            {comigo.map((p) => <Pessoa key={p.id} pessoa={p} aoAbrir={aoSair} onTirar={temRegistro ? undefined : () => sair(p)} />)}
          </View>
        </View>
      ) : null}
      {outros.length ? (
        <View style={{ gap: 8 }}>
          <Rotulo>{tr('Amigos jogando agora')}</Rotulo>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {outros.map((p) => <Pessoa key={p.id} aoAbrir={aoSair} pessoa={{ ...p, state: 'accepted' }} />)}
          </View>
        </View>
      ) : null}
    </>
  );
}

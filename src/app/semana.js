import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Cartao, Rotulo, Tela, Texto, Titulo } from '../components/ui';
import { Cabecalho } from '../components/Cabecalho';
import { Capa, Opcoes } from '../components/jogos';
import { Caixa } from '../components/CamposPerfil';
import { SeletorEstrelas } from '../components/Estrelas';
import { EtiquetaPlataforma } from '../components/PlataformasHoras';
import { CampoBusca, useBuscaJogos } from '../components/busca';
import { IconeFechar } from '../components/icons';
import { useAuth } from '../lib/auth';
import { meuRegistro } from '../lib/registros';
import { jogosDaSemana, partesDoRegistro, rotuloSemana, salvarSemana, semanaDoResumo } from '../lib/semana';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

const STATUS_SEMANA = [
  { valor: 'playing', rotulo: tr('Jogando') },
  { valor: 'finished', rotulo: tr('Zerei') },
  { valor: 'dropped', rotulo: tr('Larguei') },
];
const MAX_HORAS = 9999;

const numero = (texto) => (/^\d{1,4}$/.test(texto) ? Number(texto) : null);
/** Soma dos blocos, ou null se algum está vazio. */
const somar = (partes) => partes.reduce((t, p) => (t === null || numero(p.texto) === null ? null : t + numero(p.texto)), 0);

/** Um jogo da semana: horas no total, status e, se zerou ou largou, nota e review. */
function ItemSemana({ item, onMudar, onTirar }) {
  const { cores, fonts, borda } = useTheme();
  const total = somar(item.partes);
  const daSemana = total !== null ? total - item.inicio : null;
  const fechou = item.status === 'finished' || item.status === 'dropped';

  const mudarParte = (i, texto) => onMudar({ partes: item.partes.map((p, x) => (x === i ? { ...p, texto } : p)) });

  // O total do jogo não desce abaixo do que já tinha antes da semana, nem passa do limite
  const mais = (i, n) => {
    const p = item.partes[i];
    const base = numero(p.texto) ?? p.salvo ?? 0;
    const outras = item.partes.reduce((t, x, k) => (k === i ? t : t + (numero(x.texto) ?? x.salvo ?? 0)), 0);
    mudarParte(i, String(Math.max(0, Math.min(MAX_HORAS - outras, Math.max(item.inicio - outras, base + n)))));
  };

  const botaoHora = (rotulo, descricao, i, n) => (
    <Pressable
      role="button"
      aria-label={descricao}
      onPress={() => mais(i, n)}
      style={{ width: ALVO_TOQUE, height: ALVO_TOQUE, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 10, backgroundColor: cores.superficie, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontFamily: fonts.display, fontSize: 20, color: cores.texto }}>{rotulo}</Text>
    </Pressable>
  );

  return (
    <Cartao style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Capa imageId={item.capa} nome={item.nome} largura={40} tamanho="t_cover_small" />
        <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 17, color: cores.texto }} numberOfLines={2}>{item.nome}</Text>
        {item.novo ? (
          <Pressable role="button" aria-label={tr('Tirar {0}', item.nome)} onPress={onTirar} style={{ width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' }}>
            <IconeFechar cor={cores.texto} tamanho={18} />
          </Pressable>
        ) : null}
      </View>

      <View style={{ gap: 6 }}>
        <Rotulo>{tr('Horas no total')}</Rotulo>
        {item.partes.map((p, i) => (
          <View key={p.id ?? p.name ?? 'total'} style={{ gap: 4 }}>
            {item.partes.length > 1 ? <EtiquetaPlataforma plataforma={p} /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {botaoHora('−', p.name ? tr('Uma hora a menos em {0}', p.name) : tr('Uma hora a menos'), i, -1)}
              <TextInput
                aria-label={p.name ? tr('Horas de {0} em {1}', item.nome, p.name) : tr('Horas no total de {0}', item.nome)}
                value={p.texto}
                onChangeText={(t) => mudarParte(i, t.replace(/\D/g, '').slice(0, 4))}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={4}
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: ALVO_TOQUE,
                  textAlign: 'center',
                  borderWidth: borda.largura,
                  borderColor: cores.borda,
                  borderRadius: 10,
                  backgroundColor: cores.superficie,
                  fontFamily: fonts.monoMedia,
                  fontSize: 18,
                  color: cores.texto,
                }}
              />
              {botaoHora('+', p.name ? tr('Uma hora a mais em {0}', p.name) : tr('Uma hora a mais'), i, 1)}
            </View>
          </View>
        ))}
        {daSemana !== null && daSemana > 0 ? (
          <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: cores.textoSuave }}>{tr('+{0} h nesta semana', daSemana)}</Text>
        ) : null}
        {daSemana !== null && daSemana < 0 ? (
          <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: cores.erro }}>{tr('Antes da semana você já tinha {0} h.', item.inicio)}</Text>
        ) : null}
      </View>

      <Opcoes rotulo={tr('Status de {0}', item.nome)} opcoes={STATUS_SEMANA} valor={item.status} onChange={(v) => v && onMudar({ status: v })} colunas={3} />

      {fechou ? (
        <View style={{ gap: 8 }}>
          <Rotulo>{tr('Nota')}</Rotulo>
          <SeletorEstrelas valor={item.rating} onChange={(v) => onMudar({ rating: v })} />
          <TextInput
            aria-label={tr('Review de {0}', item.nome)}
            multiline
            value={item.review}
            onChangeText={(t) => onMudar({ review: t })}
            maxLength={5000}
            placeholder={tr('O que você achou?')}
            placeholderTextColor={cores.textoSuave}
            style={{
              minHeight: 90,
              textAlignVertical: 'top',
              borderWidth: borda.largura,
              borderColor: cores.borda,
              borderRadius: 12,
              backgroundColor: cores.superficie,
              padding: 12,
              fontFamily: fonts.corpo,
              fontSize: 16,
              color: cores.texto,
            }}
          />
          <Caixa marcado={item.spoiler} onChange={(v) => onMudar({ spoiler: v })}>
            <Texto style={{ fontSize: 15 }}>{tr('Contém spoilers')}</Texto>
          </Caixa>
        </View>
      ) : null}
    </Cartao>
  );
}

/** Busca de um jogo que não está na lista ("+ Outro jogo"). */
function BuscarOutro({ visivel, onEscolher, onFechar }) {
  const { cores, fonts, borda } = useTheme();
  const [texto, setTexto] = useState('');
  const { itens, carregando } = useBuscaJogos(texto);

  function fechar() {
    setTexto('');
    onFechar();
  }

  return (
    <Modal visible={visivel} animationType="slide" onRequestClose={fechar}>
      <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={{ flex: 1, padding: 20, gap: 12 }}>
          <Titulo nivel={2}>{tr('Outro jogo')}</Titulo>
          <CampoBusca valor={texto} onChange={setTexto} autoFocus />
          {carregando ? <ActivityIndicator color={cores.link} /> : null}
          <FlatList
            data={itens}
            keyExtractor={(j) => String(j.igdb_id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
            renderItem={({ item }) => (
              <Pressable
                role="button"
                aria-label={item.name}
                onPress={() => {
                  setTexto('');
                  onEscolher(item);
                }}
                style={{ minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 10, padding: 6, backgroundColor: cores.superficie }}
              >
                <Capa imageId={item.cover_image_id} nome={item.name} largura={32} tamanho="t_cover_small" />
                <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 15, color: cores.texto }} numberOfLines={2}>{item.name}</Text>
              </Pressable>
            )}
          />
          <Botao titulo={tr('Cancelar')} onPress={fechar} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export default function SuaSemana() {
  const { inicio } = useLocalSearchParams();
  const { sessao } = useAuth();
  const userId = sessao?.user?.id;
  const { cores, fonts } = useTheme();
  // A semana vem do card; se a tela for aberta fora de sábado a segunda, usa a do card mesmo assim
  const semana = typeof inicio === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(inicio) ? inicio : semanaDoResumo();
  const [itens, setItens] = useState(null);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!userId || !semana) return;
    jogosDaSemana(userId, semana).then((lista) =>
      setItens(
        lista.map((j) => ({
          ...j,
          status: j.statusInicial,
          ratingInicial: j.rating,
          reviewInicial: j.review,
          spoilerInicial: j.spoiler,
        }))
      )
    );
  }, [userId, semana]);

  const mudar = (gameId, campos) => setItens((lista) => lista.map((it) => (it.gameId === gameId ? { ...it, ...campos } : it)));

  async function adicionar(j) {
    setBuscando(false);
    if (itens.some((it) => it.gameId === j.igdb_id)) return;
    const reg = await meuRegistro(userId, j.igdb_id);
    const horas = reg?.hours_played ?? 0;
    setItens((lista) => [
      ...lista,
      {
        gameId: j.igdb_id,
        nome: j.name,
        capa: j.cover_image_id,
        novo: true,
        statusInicial: reg?.status ?? null,
        // Quem estava em "Quero jogar" (ou sem registro) começa a jogar agora
        status: reg && reg.status !== 'wishlist' ? reg.status : 'playing',
        inicio: horas,
        totalSalvo: horas,
        partes: partesDoRegistro(reg),
        rating: reg?.rating ?? null,
        review: reg?.review || '',
        spoiler: Boolean(reg?.has_spoilers),
        ratingInicial: reg?.rating ?? null,
        reviewInicial: reg?.review || '',
        spoilerInicial: Boolean(reg?.has_spoilers),
      },
    ]);
  }

  async function salvar() {
    setErro(null);
    const prontos = [];
    for (const it of itens) {
      // Bloco vazio fica com o que já estava salvo; 0 num bloco que nunca teve horas continua sem horas
      const partes = it.partes.map((p) => ({ ...p, hours: p.texto === '' || Number(p.texto) === (p.salvo ?? 0) ? p.salvo : numero(p.texto) }));
      const total = partes.reduce((t, p) => t + (p.hours ?? 0), 0);
      if (total > MAX_HORAS) return setErro(tr('{0}: use só números inteiros, até {1}.', it.nome, MAX_HORAS));
      if (total < it.inicio) return setErro(tr('{0}: antes da semana você já tinha {1} h.', it.nome, it.inicio));
      const fechou = it.status === 'finished' || it.status === 'dropped';
      const mexido =
        it.novo ||
        it.status !== it.statusInicial ||
        partes.some((p) => p.hours !== p.salvo) ||
        (fechou && (it.rating !== it.ratingInicial || it.review !== it.reviewInicial || it.spoiler !== it.spoilerInicial));
      prontos.push({ ...it, partes, total, mexido });
    }
    setSalvando(true);
    const r = await salvarSemana(userId, semana, prontos);
    setSalvando(false);
    if (r.erro) return setErro(r.erro);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  if (!semana) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Sua semana')} />
        <Texto suave>{tr('O resumo da semana abre de sábado a segunda.')}</Texto>
      </Tela>
    );
  }

  return (
    <Tela rodape>
      <Cabecalho titulo={tr('Sua semana')} />
      <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: cores.textoSuave, marginTop: -8 }}>{rotuloSemana(semana)}</Text>

      {itens === null ? <ActivityIndicator color={cores.link} /> : null}
      {itens?.map((it) => (
        <ItemSemana
          key={it.gameId}
          item={it}
          onMudar={(campos) => mudar(it.gameId, campos)}
          onTirar={() => setItens((lista) => lista.filter((x) => x.gameId !== it.gameId))}
        />
      ))}

      {itens ? <Botao titulo={tr('+ Outro jogo')} onPress={() => setBuscando(true)} /> : null}
      <BuscarOutro visivel={buscando} onEscolher={adicionar} onFechar={() => setBuscando(false)} />

      <Aviso>{erro}</Aviso>
      <View style={{ flex: 1 }} />
      <Botao titulo={tr('Salvar a semana')} variante="destaque" onPress={salvar} carregando={salvando} desabilitado={!itens} />
    </Tela>
  );
}

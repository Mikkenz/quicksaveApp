import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Cartao, Rotulo, Texto, Titulo } from '../../components/ui';
import { TopoJogo } from '../../components/TopoJogo';
import { Capa, Chip, CreditoIGDB, Opcoes } from '../../components/jogos';
import { Estatistica } from '../../components/Estatistica';
import { QuemFez, abrirEmpresa } from '../../components/empresas';
import { Estrelas } from '../../components/Estrelas';
import { CompanhiaDoJogo } from '../../components/CompanhiaJogo';
import { LojaJogo, temLoja } from '../../components/LojaJogo';
import { ParecidosJogo } from '../../components/ParecidosJogo';
import { AdicionarALista } from '../../components/AdicionarALista';
import { useAuth } from '../../lib/auth';
import { anoDe, parecidosDoJogo } from '../../lib/igdb';
import { useJogo } from '../../lib/useJogo';
import { STATUS, alternarFavorito, estatisticasJogo, favoritosDe, meuRegistro, salvarRegistro } from '../../lib/registros';
import { nomesPlataformas } from '../../lib/plataformas';
import { reviewsDoJogo } from '../../lib/social';
import { CartaoReview } from '../../components/social';
import { useTheme } from '../../theme';
import { decimal, tr } from '../../lib/idioma';

export default function PaginaJogo() {
  const { id } = useLocalSearchParams();
  const gameId = Number(id);
  const { sessao, perfil, crianca } = useAuth();
  const userId = sessao?.user?.id;
  const { cores, fonts } = useTheme();
  const { jogo, carregando, erro } = useJogo(id);
  const [registro, setRegistro] = useState(null);
  const [stats, setStats] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [favorito, setFavorito] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [aba, setAba] = useState('sobre');
  const [precos, setPrecos] = useState(null);
  const [parecidos, setParecidos] = useState([]);
  const [visitas, setVisitas] = useState(0);

  const recarregar = useCallback(async () => {
    if (!userId || !Number.isInteger(gameId)) return;
    const [reg, st, rv, favs] = await Promise.all([
      meuRegistro(userId, gameId),
      estatisticasJogo(gameId),
      reviewsDoJogo(gameId),
      favoritosDe(userId),
    ]);
    setRegistro(reg);
    setStats(st);
    setReviews(rv);
    setFavorito(favs.some((f) => f.game_id === gameId));
  }, [userId, gameId]);

  useFocusEffect(
    useCallback(() => {
      recarregar();
      setVisitas((n) => n + 1);
    }, [recarregar])
  );

  // Só com a ficha completa: é ela que traz do IGDB a lista de parecidos
  const fichaId = jogo?.similar_ids?.length ? jogo.igdb_id : null;
  useEffect(() => {
    if (!fichaId) return undefined;
    let vale = true;
    setParecidos([]);
    parecidosDoJogo(fichaId).then((itens) => vale && setParecidos(itens));
    return () => {
      vale = false;
    };
  }, [fichaId]);

  async function mudarStatus(status) {
    if (!jogo || salvando) return;
    setAviso(null);
    setSalvando(true);
    const r = await salvarRegistro(userId, gameId, { status });
    setSalvando(false);
    if (r.erro) setAviso(r.erro);
    else {
      setRegistro(r.registro);
      estatisticasJogo(gameId).then(setStats);
    }
  }

  async function favoritar() {
    setAviso(null);
    const r = await alternarFavorito(gameId);
    if (r.erro) setAviso(r.erro);
    else setFavorito(r.favorito);
  }

  const dev = jogo?.companies?.find((e) => e.dev) ?? null;
  const antes = [anoDe(jogo?.first_release), dev ? null : jogo?.developer].filter(Boolean).join(' · ');
  const depois = jogo?.genres?.[0] || '';
  const estiloMeta = { fontFamily: fonts.mono, fontSize: 12, lineHeight: 18, color: cores.textoSuave };

  const abas = [
    { valor: 'sobre', rotulo: tr('Sobre') },
    ...(!crianca && temLoja(jogo) ? [{ valor: 'loja', rotulo: tr('Loja') }] : []),
    { valor: 'reviews', rotulo: tr('Reviews') },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: cores.fundo }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <TopoJogo jogo={jogo} onVoltar={() => (router.canGoBack() ? router.back() : router.replace('/'))} />

        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          <View style={{ flexDirection: 'row', gap: 16, marginTop: -64 }}>
            <Capa imageId={jogo?.cover_image_id} nome={jogo?.name} largura={104} />
            <View style={{ flex: 1, paddingTop: 72, gap: 4 }}>
              <Titulo style={{ fontSize: 26, lineHeight: 29 }}>{jogo?.name || (carregando ? ' ' : tr('Jogo'))}</Titulo>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                {antes ? <Text style={estiloMeta}>{antes}</Text> : null}
                {dev ? (
                  <>
                    {antes ? <Text style={estiloMeta}> · </Text> : null}
                    <Pressable role="link" onPress={() => abrirEmpresa(dev.id)} hitSlop={13}>
                      <Text style={[estiloMeta, { fontFamily: fonts.monoMedia, color: cores.link, textDecorationLine: 'underline' }]}>{dev.name}</Text>
                    </Pressable>
                  </>
                ) : null}
                {depois ? <Text style={estiloMeta}>{antes || dev ? ' · ' : ''}{depois}</Text> : null}
              </View>
            </View>
          </View>

          {carregando && !jogo ? <ActivityIndicator color={cores.link} /> : null}
          <Aviso>{erro}</Aviso>

          {jogo ? (
            <>
              <Cartao style={{ flexDirection: 'row', paddingVertical: 12, paddingHorizontal: 6 }}>
                <Estatistica
                  valor={stats?.media ? decimal(Math.round(stats.media * 5) / 10) : '–'}
                  estrelas={stats?.media}
                  rotulo={tr('Média')}
                  cor={cores.destaque}
                />
                <Estatistica valor={stats?.registros ?? 0} rotulo={tr('Registros')} />
                <Estatistica valor={reviews.length} rotulo={tr('Reviews')} />
              </Cartao>

              <View style={{ gap: 8 }}>
                <Rotulo>{tr('Seu status')}</Rotulo>
                <Opcoes
                  rotulo={tr('Seu status')}
                  colunas={4}
                  opcoes={STATUS.map((s) => ({ valor: s.valor, rotulo: s.rotulo, descricao: s.longo, largura: s.largura }))}
                  valor={registro?.status}
                  onChange={(v) => v && mudarStatus(v)}
                />
              </View>

              {registro?.rating ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Texto>{tr('Sua nota')}{nomesPlataformas(registro) ? ` · ${nomesPlataformas(registro)}` : ''}</Texto>
                  <Estrelas valor={registro.rating} tamanho={22} />
                </View>
              ) : null}

              <CompanhiaDoJogo gameId={gameId} status={registro?.status} versao={visitas} />

              <Aviso>{aviso}</Aviso>

              <Botao
                titulo={registro ? tr('Editar nota e review') : tr('Avaliar e escrever review')}
                variante="destaque"
                onPress={() => router.push(`/registro/${gameId}`)}
              />
              <Botao titulo={favorito ? tr('Tirar dos favoritos') : tr('Adicionar aos favoritos')} onPress={favoritar} />
              <AdicionarALista jogo={jogo} />

              <Opcoes rotulo={tr('Partes da página')} colunas={abas.length} opcoes={abas} valor={aba} onChange={setAba} />

              {aba === 'loja' ? (
                <LojaJogo jogo={jogo} minhasPlataformas={perfil?.platforms} precos={precos} setPrecos={setPrecos} />
              ) : null}

              {aba === 'sobre' && jogo.platforms?.length ? (
                <View style={{ gap: 8 }}>
                  <Rotulo>{tr('Plataformas')}</Rotulo>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {jogo.platforms.map((p) => <Chip key={p} texto={p} />)}
                  </View>
                </View>
              ) : null}

              {aba === 'sobre' ? <QuemFez empresas={jogo.companies} /> : null}

              {aba === 'sobre' && jogo.summary ? (
                <View style={{ gap: 8 }}>
                  <Rotulo>{tr('Resumo (em inglês, do IGDB)')}</Rotulo>
                  <Texto style={{ fontSize: 16 }}>{jogo.summary}</Texto>
                </View>
              ) : null}

              {aba === 'sobre' ? <ParecidosJogo itens={parecidos} /> : null}

              {aba === 'reviews' ? (
              <View style={{ gap: 10 }}>
                {reviews.length === 0 ? <Texto suave>{tr('Ainda não há reviews deste jogo que você possa ver.')}</Texto> : null}
                {reviews.map((r) => (
                  <CartaoReview
                    key={r.user_id}
                    r={r}
                    jogo={jogo}
                    aoMudar={(nova, msg) =>
                      msg ? setAviso(msg) : setReviews((lista) => lista.map((x) => (x.user_id === nova.user_id ? nova : x)))
                    }
                  />
                ))}
              </View>
              ) : null}
              <CreditoIGDB />
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

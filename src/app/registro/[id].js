import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Campo, EspacoDoTeclado, LinkTexto, Rotulo, Texto, Titulo } from '../../components/ui';
import { Caixa } from '../../components/CamposPerfil';
import { CampoCompanhia } from '../../components/CompanhiaJogo';
import { Capa, Opcoes } from '../../components/jogos';
import { SeletorDataTermino, deData, paraData } from '../../components/DataAproximada';
import { SeletorEstrelas } from '../../components/Estrelas';
import { SeletorPlataformas } from '../../components/SeletorPlataformas';
import { useAuth } from '../../lib/auth';
import { capasDoJogo } from '../../lib/igdb';
import { listarPlataformas, rotuloPlataforma } from '../../lib/plataformas';
import { useJogo } from '../../lib/useJogo';
import { companhiaNoJogo, marcarAmigos } from '../../lib/social';
import { STATUS, VISIBILIDADE, apagarRegistro, dataComPrecisao, dataCurta, meuRegistro, salvarRegistro } from '../../lib/registros';
import { ALVO_TOQUE, sombra, useTheme } from '../../theme';
import { tr } from '../../lib/idioma';

/**
 * Escolha da capa pessoal: a oficial e até 4 artes do IGDB.
 * Abre ao tocar na capa do topo, sem nenhum aviso na tela (é uma surpresa para quem descobre).
 */
function EscolherCapa({ visivel, gameId, oficial, nome, valor, onEscolher, onFechar }) {
  const { cores, borda } = useTheme();
  const [capas, setCapas] = useState(null);
  const [erro, setErro] = useState(null);

  useEffect(() => {
    if (!visivel || capas) return;
    capasDoJogo(gameId).then((r) => {
      setCapas(r.capas);
      setErro(r.erro || null);
    });
  }, [visivel, gameId, capas]);

  const opcoes = [{ id: null, rotulo: tr('Capa oficial') }, ...(capas || []).map((c, i) => ({ id: c, rotulo: tr('Arte {0}', i + 1) }))];

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={onFechar}>
      <View style={{ flex: 1, backgroundColor: cores.fundoMenu, justifyContent: 'center', padding: 20 }}>
        <View
          role="dialog"
          aria-label={tr('Capa no seu perfil')}
          style={[
            { backgroundColor: cores.fundo, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: borda.raioCartao, padding: 18, gap: 14 },
            sombra(cores, 4),
          ]}
        >
          <View style={{ gap: 4 }}>
            <Titulo nivel={2}>{tr('Capa no seu perfil')}</Titulo>
          </View>
          {capas === null ? <ActivityIndicator color={cores.link} /> : null}
          <Aviso>{erro}</Aviso>
          {capas !== null && capas.length === 0 && !erro ? (
            <Texto suave style={{ fontSize: 15 }}>{tr('Este jogo ainda não tem outras artes no IGDB.')}</Texto>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {(capas === null ? [] : opcoes).map((o) => {
              const marcada = (valor || null) === o.id;
              return (
                <Pressable
                  key={o.id || 'oficial'}
                  role="radio"
                  aria-checked={marcada}
                  aria-label={o.rotulo}
                  onPress={() => onEscolher(o.id)}
                  style={[{ width: '30%', flexGrow: 1, maxWidth: 110, borderRadius: 10 }, marcada ? sombra(cores, 3) : null]}
                >
                  <Capa
                    imageId={oficial}
                    pessoal={o.id}
                    nome={nome}
                    largura={90}
                    altura="auto"
                    style={{ width: '100%', aspectRatio: 3 / 4, borderColor: marcada ? cores.primario : cores.borda }}
                  />
                </Pressable>
              );
            })}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <LinkTexto titulo={tr('Fechar')} onPress={onFechar} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function Registrar() {
  const { id, jaJoguei, jogando } = useLocalSearchParams();
  const gameId = Number(id);
  const { sessao, menorDeIdade } = useAuth();
  const userId = sessao?.user?.id;
  const { cores, fonts, borda } = useTheme();
  const { jogo, erro: erroJogo } = useJogo(id);

  const [carregado, setCarregado] = useState(false);
  const [existe, setExiste] = useState(false);
  const [status, setStatus] = useState('playing');
  // Plataforma: id do IGDB; o texto antigo fica para registros de antes (ex.: "Steam Deck")
  const [plataformaId, setPlataformaId] = useState(null);
  const [plataformaTexto, setPlataformaTexto] = useState(null);
  const [plataformaMexida, setPlataformaMexida] = useState(false);
  const [capa, setCapa] = useState(null);
  const [capaMexida, setCapaMexida] = useState(false);
  const [escolherCapa, setEscolherCapa] = useState(false);
  const [nota, setNota] = useState(null);
  const [horas, setHoras] = useState('');
  const [review, setReview] = useState('');
  const [spoiler, setSpoiler] = useState(false);
  const [visibilidade, setVisibilidade] = useState('friends');
  const [datas, setDatas] = useState({});
  // Data de término escolhida à mão ("Já joguei" ou "Mudar data")
  const [termino, setTermino] = useState({ ano: null, mes: null, dia: null });
  const [editarData, setEditarData] = useState(false);
  const [dataMexida, setDataMexida] = useState(false);
  // Amigos marcados: como estavam no banco e como estão na tela
  const [marcadosAntes, setMarcadosAntes] = useState([]);
  const [marcados, setMarcados] = useState([]);
  const [recusados, setRecusados] = useState(new Set());
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmarApagar, setConfirmarApagar] = useState(false);

  useEffect(() => {
    if (!userId || !Number.isInteger(gameId)) return;
    meuRegistro(userId, gameId).then((r) => {
      if (r) {
        setExiste(true);
        // Veio de uma marcação confirmada: quem só tinha "Quero jogar" passa para "Jogando"
        setStatus(jogando && r.status === 'wishlist' ? 'playing' : r.status);
        setPlataformaId(r.platform_id ?? null);
        setPlataformaTexto(r.platform);
        setCapa(r.custom_cover ?? null);
        setNota(r.rating);
        setHoras(r.hours_played != null ? String(r.hours_played) : '');
        setReview(r.review || '');
        setSpoiler(r.has_spoilers);
        setVisibilidade(r.visibility);
        setDatas({ started_at: r.started_at, finished_at: r.finished_at, precisao: r.finished_precision });
        setTermino(deData(r.finished_at, r.finished_precision));
      } else if (jaJoguei) {
        // Veio do "Já joguei" da sugestão: já abre como Zerei e pergunta quando
        setStatus('finished');
        setEditarData(true);
      }
      setCarregado(true);
    });
    companhiaNoJogo(gameId).then((l) => {
      const meus = l.filter((m) => m.state === 'accepted' || m.state === 'sent');
      setMarcadosAntes(meus);
      setMarcados(meus);
      setRecusados(new Set(l.filter((m) => m.state === 'declined').map((m) => m.id)));
    });
  }, [userId, gameId]);

  function fechar() {
    if (router.canGoBack()) router.back();
    else router.replace(`/jogo/${gameId}`);
  }

  async function salvar() {
    setErro(null);
    const campos = {
      status,
      rating: nota,
      review: review.trim() || null,
      has_spoilers: spoiler,
      visibility: menorDeIdade ? 'friends' : visibilidade,
    };
    // Horas valem para todos menos "Quero jogar"; nele, o valor guardado fica como está
    if (pedeHoras) {
      const h = horas.trim();
      if (h && !/^\d{1,4}$/.test(h)) {
        setErro(tr('Horas jogadas: use só números inteiros, até 9999.'));
        return;
      }
      campos.hours_played = h ? Number(h) : null;
    }
    if (status === 'finished' && dataMexida) {
      const { data, precisao } = paraData(termino);
      // Sem data escolhida, o banco usa a de hoje
      campos.finished_at = data;
      campos.finished_precision = precisao;
    }
    // Só mexe na plataforma se a pessoa mexeu: registros antigos guardam o texto que tinham
    if (plataformaMexida) {
      const p = plataformaId ? (await listarPlataformas()).find((x) => x.igdb_id === plataformaId) : null;
      campos.platform_id = plataformaId;
      campos.platform = p ? rotuloPlataforma(p).slice(0, 30) : plataformaId ? plataformaTexto : null;
    }
    if (capaMexida) campos.custom_cover = capa;
    setSalvando(true);
    const r = await salvarRegistro(userId, gameId, campos);
    let falha = r.erro;
    // Em "Quero jogar", o banco já desfaz as marcações
    if (!falha && status !== 'wishlist') {
      const novos = marcados.filter((m) => !marcadosAntes.some((a) => a.id === m.id)).map((m) => m.id);
      const tirados = marcadosAntes.filter((a) => !marcados.some((m) => m.id === a.id)).map((a) => a.id);
      if (novos.length || tirados.length) falha = (await marcarAmigos(gameId, novos, tirados)).erro;
    }
    setSalvando(false);
    if (falha) setErro(falha);
    else fechar();
  }

  async function apagar() {
    if (!confirmarApagar) {
      setConfirmarApagar(true);
      return;
    }
    setSalvando(true);
    const r = await apagarRegistro(userId, gameId);
    setSalvando(false);
    if (r.erro) setErro(r.erro);
    else fechar();
  }

  const pedeHoras = status !== 'wishlist';

  const escolhida = paraData(termino);
  // Só mostra datas que já existem ou que a pessoa escolheu
  const textoData =
    status === 'finished' && dataMexida && escolhida.data
      ? tr('Terminei em {0}', dataComPrecisao(escolhida.data, escolhida.precisao))
      : status === 'finished' && datas.finished_at && !dataMexida
        ? tr('Terminei em {0}', dataComPrecisao(datas.finished_at, datas.precisao))
        : status === 'playing' && datas.started_at
          ? tr('Comecei em {0}', dataCurta(datas.started_at, true))
          : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }} edges={['top', 'bottom']}>
      <EspacoDoTeclado>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Pressable role="button" aria-label={tr('Trocar a capa no seu perfil')} onPress={() => jogo && setEscolherCapa(true)}>
            <Capa imageId={jogo?.cover_image_id} pessoal={capa} nome={jogo?.name} largura={104} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Rotulo>{existe ? tr('Editar registro') : tr('Registrar')}</Rotulo>
            <Titulo nivel={2} style={{ fontSize: 22 }}>{jogo?.name || ' '}</Titulo>
          </View>
          <Pressable role="button" aria-label={tr('Fechar')} onPress={fechar} style={{ alignSelf: 'flex-start', width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 26, color: cores.texto, fontFamily: fonts.display }}>×</Text>
          </Pressable>
        </View>

        <EscolherCapa
          visivel={escolherCapa}
          gameId={gameId}
          oficial={jogo?.cover_image_id}
          nome={jogo?.name}
          valor={capa}
          onFechar={() => setEscolherCapa(false)}
          onEscolher={(id) => {
            setCapa(id);
            setCapaMexida(true);
            setEscolherCapa(false);
          }}
        />

        <Aviso>{erroJogo}</Aviso>
        {!carregado ? <ActivityIndicator color={cores.link} /> : null}

        <View style={{ gap: 8 }}>
          <Rotulo>{tr('Status')}</Rotulo>
          <Opcoes rotulo={tr('Status')} colunas={4} opcoes={STATUS.map((s) => ({ valor: s.valor, rotulo: s.rotulo, descricao: s.longo, largura: s.largura }))} valor={status} onChange={setStatus} />
          {textoData ? <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{textoData}</Text> : null}
          {status === 'finished' ? (
            <View style={{ alignItems: 'flex-start' }}>
              <LinkTexto titulo={tr('Escolher a data em que zerou')} onPress={() => setEditarData(true)} />
            </View>
          ) : null}
          <SeletorDataTermino
            visivel={status === 'finished' && editarData}
            valor={termino}
            anoMinimo={jogo?.first_release ? Number(String(jogo.first_release).slice(0, 4)) : undefined}
            onFechar={() => setEditarData(false)}
            onEscolher={(v) => {
              setTermino(v);
              setDataMexida(true);
              setEditarData(false);
            }}
          />
        </View>

        {status !== 'wishlist' ? (
          <CampoCompanhia status={status} valor={marcados} recusados={recusados} onChange={setMarcados} />
        ) : null}

        {pedeHoras ? (
          <Campo
            rotulo={tr('Horas jogadas (opcional)')}
            value={horas}
            onChangeText={(t) => setHoras(t.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            inputMode="numeric"
            placeholder={tr('Ex.: 42')}
            maxLength={4}
          />
        ) : null}

        <View style={{ gap: 8 }}>
          <Rotulo>{tr('Plataforma')}</Rotulo>
          <SeletorPlataformas
            multiplo={false}
            rotulo={tr('Plataforma')}
            disponiveis={jogo?.platform_ids}
            valor={plataformaId ? [plataformaId] : []}
            onChange={(ids) => {
              setPlataformaId(ids[0] ?? null);
              setPlataformaMexida(true);
            }}
          />
          {plataformaTexto && !plataformaId && !plataformaMexida ? (
            <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{tr('Registrado como {0}.', plataformaTexto)}</Text>
          ) : null}
        </View>

        <View style={{ gap: 4 }}>
          <Rotulo>{tr('Nota')}</Rotulo>
          <SeletorEstrelas valor={nota} onChange={setNota} />
        </View>

        <View style={{ gap: 8 }}>
          <Rotulo>{tr('Review (opcional)')}</Rotulo>
          <TextInput
            aria-label={tr('Review')}
            multiline
            value={review}
            onChangeText={setReview}
            maxLength={5000}
            placeholder={tr('O que você achou?')}
            placeholderTextColor={cores.textoSuave}
            style={{
              minHeight: 110,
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
          <Caixa marcado={spoiler} onChange={setSpoiler}>
            <Texto style={{ fontSize: 15 }}>{tr('Contém spoilers')}</Texto>
          </Caixa>
        </View>

        <View style={{ gap: 8 }}>
          <Rotulo>{tr('Quem pode ver')}</Rotulo>
          {menorDeIdade ? (
            <Texto suave style={{ fontSize: 15 }}>{tr('Como você tem menos de 18 anos, seus registros ficam visíveis só para amigos.')}</Texto>
          ) : (
            <Opcoes rotulo={tr('Quem pode ver')} opcoes={VISIBILIDADE} valor={visibilidade} onChange={setVisibilidade} colunas={2} />
          )}
        </View>

        <Aviso>{erro}</Aviso>
        <Botao titulo={tr('Salvar')} variante="destaque" onPress={salvar} carregando={salvando} desabilitado={!carregado || !jogo} />
        {existe ? (
          <Botao titulo={confirmarApagar ? tr('Toque de novo para apagar') : tr('Apagar registro')} onPress={apagar} desabilitado={salvando} />
        ) : null}
        </ScrollView>
      </EspacoDoTeclado>
    </SafeAreaView>
  );
}

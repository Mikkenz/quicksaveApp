import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Aviso, Botao, Cartao, LinkTexto, Rotulo, Texto } from './ui';
import { Capa } from './jogos';
import { SeletorPlataformas } from './SeletorPlataformas';
import { useAuth } from '../lib/auth';
import { anoDe, dispensarSugestao, sugestaoDoDia } from '../lib/igdb';
import { corDaMarca, minhasPlataformas, rotuloPlataforma, salvarMinhasPlataformas } from '../lib/plataformas';
import { meuRegistro, salvarRegistro } from '../lib/registros';
import { useTheme } from '../theme';

function ChipPlataforma({ plataforma }) {
  const { cores, fonts } = useTheme();
  const marca = corDaMarca(plataforma.name);
  return (
    <View
      style={{
        borderWidth: 2,
        borderColor: cores.borda,
        borderRadius: 7,
        paddingHorizontal: 7,
        paddingVertical: 2,
        backgroundColor: marca || cores.primario,
      }}
    >
      <Text style={{ fontFamily: fonts.monoMedia, fontSize: 11, color: marca ? '#ffffff' : cores.textoNoPrimario }}>
        {rotuloPlataforma(plataforma)}
      </Text>
    </View>
  );
}

/** "O que jogar hoje": um jogo por dia, no topo da aba Amigos. */
export function SugestaoDoDia() {
  const { sessao, recarregarPerfil } = useAuth();
  const userId = sessao?.user?.id;
  const { cores, fonts } = useTheme();
  // carregando | plataformas | sugestao | vazio | escondida
  const [estado, setEstado] = useState('carregando');
  const [dados, setDados] = useState(null);
  const [registrado, setRegistrado] = useState(null); // status do jogo sugerido, se a pessoa já registrou
  const [plataformas, setPlataformas] = useState([]);
  const [ocupado, setOcupado] = useState(null); // qual botão está trabalhando
  const [erro, setErro] = useState(null);

  const aplicar = useCallback(
    async (r) => {
      if (r.precisa_plataformas) {
        setPlataformas(await minhasPlataformas(userId));
        setEstado('plataformas');
        return;
      }
      if (r.vazio) {
        setEstado('vazio');
        return;
      }
      if (r.sugestao) {
        if (r.sugestao.dispensada) {
          setEstado('escondida');
          return;
        }
        setDados(r.sugestao);
        const reg = r.sugestao.jogo ? await meuRegistro(userId, r.sugestao.jogo.igdb_id) : null;
        setRegistrado(reg?.status || null);
        setEstado('sugestao');
      }
      if (r.erro) setErro(r.erro);
      // Falhou logo ao abrir: some, para não travar o topo da aba
      if (!r.sugestao) setEstado((e) => (e === 'carregando' ? 'escondida' : e));
    },
    [userId]
  );

  // Ao voltar para a aba (por exemplo, depois do "Já joguei"), confere de novo
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let ativo = true;
      sugestaoDoDia().then((r) => ativo && aplicar(r));
      return () => {
        ativo = false;
      };
    }, [userId, aplicar])
  );

  async function salvarPlataformas() {
    setErro(null);
    if (!plataformas.length) {
      setErro('Escolha pelo menos uma plataforma.');
      return;
    }
    setOcupado('plataformas');
    const r = await salvarMinhasPlataformas(userId, plataformas);
    if (r.erro) {
      setOcupado(null);
      setErro(r.erro);
      return;
    }
    recarregarPerfil();
    const s = await sugestaoDoDia();
    setOcupado(null);
    aplicar(s);
  }

  async function trocar() {
    setErro(null);
    setOcupado('trocar');
    const r = await sugestaoDoDia(true);
    setOcupado(null);
    aplicar(r);
  }

  async function quero() {
    setErro(null);
    setOcupado('quero');
    const r = await salvarRegistro(userId, dados.jogo.igdb_id, { status: 'wishlist' });
    setOcupado(null);
    if (r.erro) setErro(r.erro);
    else setRegistrado('wishlist');
  }

  async function agoraNao() {
    setEstado('escondida');
    await dispensarSugestao();
  }

  if (estado === 'escondida' || !userId) return null;

  if (estado === 'carregando') {
    return (
      <Cartao style={{ gap: 8 }}>
        <Rotulo>O que jogar hoje</Rotulo>
        <ActivityIndicator color={cores.link} />
      </Cartao>
    );
  }

  if (estado === 'plataformas') {
    return (
      <Cartao style={{ gap: 12 }}>
        <Rotulo>O que jogar hoje</Rotulo>
        <Texto style={{ fontSize: 16, lineHeight: 22 }}>Em quais plataformas você joga? A gente sugere um jogo por dia.</Texto>
        <SeletorPlataformas valor={plataformas} onChange={setPlataformas} rotulo="Minhas plataformas" />
        <Aviso>{erro}</Aviso>
        <Botao titulo="Ver sugestão" variante="destaque" onPress={salvarPlataformas} carregando={ocupado === 'plataformas'} />
        <View style={{ alignItems: 'flex-start' }}>
          <LinkTexto titulo="Agora não" onPress={agoraNao} />
        </View>
      </Cartao>
    );
  }

  if (estado === 'vazio') {
    return (
      <Cartao style={{ gap: 8 }}>
        <Rotulo>O que jogar hoje</Rotulo>
        <Texto suave style={{ fontSize: 15 }}>Não achamos uma sugestão nova para as suas plataformas hoje. Volte amanhã.</Texto>
      </Cartao>
    );
  }

  const jogo = dados?.jogo;
  if (!jogo) return null;
  const ano = anoDe(jogo.first_release);
  const motivo = dados.motivo
    ? `Porque você jogou ${dados.motivo.name}`
    : 'Sorteado entre os jogos bem avaliados das suas plataformas';
  const restantes = dados.trocas_restantes;

  return (
    <Cartao style={{ gap: 12 }}>
      <Rotulo>O que jogar hoje</Rotulo>
      <Pressable
        role="link"
        aria-label={`${jogo.name}. Abrir a página do jogo`}
        onPress={() => router.push(`/jogo/${jogo.igdb_id}`)}
        style={{ flexDirection: 'row', gap: 12 }}
      >
        <Capa imageId={jogo.cover_image_id} nome={jogo.name} largura={72} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 19, lineHeight: 22, color: cores.texto }}>{jogo.name}</Text>
          {ano ? <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{ano}</Text> : null}
          <Text style={{ fontFamily: fonts.corpo, fontSize: 14, lineHeight: 19, color: cores.textoSuave }}>{motivo}</Text>
          {dados.plataformas?.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
              {dados.plataformas.slice(0, 4).map((p) => (
                <ChipPlataforma key={p.igdb_id} plataforma={p} />
              ))}
            </View>
          ) : null}
        </View>
      </Pressable>

      <Aviso tipo={registrado ? 'sucesso' : 'erro'}>
        {erro ||
          (registrado === 'wishlist'
            ? 'Está na sua lista de Quero jogar.'
            : registrado
              ? 'Registrado no seu diário.'
              : null)}
      </Aviso>

      {registrado ? (
        <Botao titulo="Ver outra sugestão" onPress={trocar} carregando={ocupado === 'trocar'} />
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Botao titulo="Quero jogar" variante="destaque" onPress={quero} carregando={ocupado === 'quero'} style={{ flex: 1 }} />
          <Botao
            titulo="Outro"
            onPress={trocar}
            carregando={ocupado === 'trocar'}
            style={{ flex: 1 }}
            accessibilityLabel={`Outra sugestão, ${restantes} ${restantes === 1 ? 'troca restante' : 'trocas restantes'} hoje`}
          />
        </View>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
        {registrado ? (
          <View />
        ) : (
          <LinkTexto titulo="Já joguei" onPress={() => router.push(`/registro/${jogo.igdb_id}?jaJoguei=1`)} />
        )}
        {!registrado ? (
          <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>
            {restantes === 1 ? '1 troca hoje' : `${restantes} trocas hoje`}
          </Text>
        ) : null}
        <LinkTexto titulo="Agora não" onPress={agoraNao} />
      </View>
    </Cartao>
  );
}

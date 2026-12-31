import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Aviso, Botao, LinkTexto, Rotulo, Texto } from './ui';
import { Capa, CreditoIGDB, Opcoes } from './jogos';
import { FiltrosCalendario } from './FiltrosCalendario';
import { IconeAvancar, IconeFiltro, IconeMarcador, IconePredio, IconeVoltar } from './icons';
import { useAuth } from '../lib/auth';
import {
  DIAS_CURTOS, casasDoMes, contagemDosDias, contarFiltros, filtrosGuardados, guardarFiltros, hojeISO, jogosDoPeriodo, marcarQuero,
  nomeDoDia, nomeDoGenero, nomeDoPeriodo, periodoDe, plataformasDoLancamento, temCalendario, vizinho,
} from '../lib/lancamentos';
import { quantosJogos } from '../lib/listas';
import { rotuloStatus } from '../lib/registros';
import { ALVO_TOQUE, sombra, useTheme } from '../theme';
import { tr } from '../lib/idioma';

const VISOES = [
  { valor: 'semana', rotulo: tr('Semana') },
  { valor: 'mes', rotulo: tr('Mês') },
];
const TODOS_DO_DIA = 500;

function BotaoQuero({ jogo, ocupado, onPress }) {
  const { cores, borda } = useTheme();
  const marcado = jogo.status === 'wishlist';
  return (
    <Pressable
      role="button"
      aria-pressed={marcado}
      accessibilityState={{ selected: marcado, busy: ocupado }}
      aria-label={marcado ? tr('Tirar {0} da lista Quero jogar', jogo.name) : tr('Quero jogar {0}', jogo.name)}
      disabled={ocupado}
      onPress={onPress}
      style={{ width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 10, backgroundColor: marcado ? cores.primario : cores.superficie, opacity: ocupado ? 0.6 : 1 }}
    >
      <IconeMarcador cor={marcado ? cores.textoNoPrimario : cores.texto} tamanho={22} />
    </Pressable>
  );
}

function LinhaLancamento({ jogo, ocupado, aoMarcar }) {
  const { cores, fonts, borda } = useTheme();
  const outroStatus = jogo.status && jogo.status !== 'wishlist';
  const meta = [jogo.dlc ? 'DLC' : null, nomeDoGenero(jogo.genre), plataformasDoLancamento(jogo.platform_ids), outroStatus ? rotuloStatus(jogo.status) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderWidth: jogo.follow_name ? borda.largura : 2, borderColor: jogo.follow_name ? cores.destaque : cores.borda, borderRadius: 12, backgroundColor: cores.superficie }}
    >
      <Pressable role="link" aria-label={tr('Abrir {0}', jogo.name)} onPress={() => router.push(`/jogo/${jogo.game_id}`)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Capa imageId={jogo.cover_image_id} nome={jogo.name} largura={48} tamanho="t_cover_small" />
        <View style={{ flex: 1, gap: 3 }}>
          <Text numberOfLines={2} style={{ fontFamily: fonts.display, fontSize: 16, lineHeight: 19, color: cores.texto }}>{jogo.name}</Text>
          {meta ? <Text style={{ fontFamily: fonts.mono, fontSize: 12, lineHeight: 16, color: cores.textoSuave }}>{meta}</Text> : null}
          {jogo.follow_name ? (
            <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7, backgroundColor: cores.destaque }}>
              <View style={{ width: 14, flexShrink: 0 }}>
                <IconePredio cor={cores.textoNoDestaque} tamanho={14} />
              </View>
              <Text style={{ flexShrink: 1, fontFamily: fonts.displayMedia, fontSize: 12, lineHeight: 15, color: cores.textoNoDestaque }}>{tr('Você segue {0}', jogo.follow_name)}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      {outroStatus ? null : <BotaoQuero jogo={jogo} ocupado={ocupado} onPress={() => aoMarcar(jogo)} />}
    </View>
  );
}

function JogosDoDia({ dia, itens, hoje, ocupados, aoMarcar, aoVerMais, abrindo }) {
  const faltam = itens.length ? itens[0].day_total - itens.length : 0;
  return (
    <View style={{ gap: 8 }}>
      <Rotulo role="heading">{dia === hoje ? tr('Hoje · {0}', nomeDoDia(dia)) : nomeDoDia(dia)}</Rotulo>
      {itens.map((j) => <LinhaLancamento key={j.game_id} jogo={j} ocupado={ocupados.includes(j.game_id)} aoMarcar={aoMarcar} />)}
      {faltam > 0 ? (
        <Botao titulo={faltam === 1 ? tr('Ver mais 1 jogo deste dia') : tr('Ver mais {0} jogos deste dia', faltam)} carregando={abrindo} onPress={() => aoVerMais(dia)} />
      ) : null}
    </View>
  );
}

function GradeDoMes({ periodo, dias, hoje, escolhido, onEscolher }) {
  const { cores, fonts } = useTheme();
  const casas = casasDoMes(periodo);
  const porDia = new Map(dias.map((d) => [d.day, d]));
  const semanas = Array.from({ length: casas.length / 7 }, (_, i) => casas.slice(i * 7, i * 7 + 7));
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 4 }} aria-hidden>
        {DIAS_CURTOS.map((d) => <Text key={d} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.mono, fontSize: 11, color: cores.textoSuave }}>{d}</Text>)}
      </View>
      {semanas.map((semana, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 4 }}>
          {semana.map((iso, j) => {
            // Mesma borda e margem dos dias, para todas as colunas terem a mesma largura
            if (!iso) return <View key={j} style={{ flex: 1, padding: 3, borderWidth: 2, borderColor: 'transparent' }} />;
            const d = porDia.get(iso);
            const ativo = iso === escolhido;
            const cor = ativo ? cores.textoNoPrimario : cores.texto;
            const eHoje = iso === hoje;
            const nome = [eHoje ? tr('Hoje · {0}', nomeDoDia(iso)) : nomeDoDia(iso), quantosJogos(d?.games || 0), d?.wanted ? tr('Quero jogar') : null, d?.followed ? tr('Você segue') : null].filter(Boolean).join(', ');
            return (
              <Pressable
                key={iso}
                role="button"
                aria-label={nome}
                accessibilityState={{ selected: ativo }}
                onPress={() => onEscolher(iso)}
                style={{ flex: 1, height: 54, padding: 3, borderWidth: 2, borderColor: d?.followed ? cores.erro : cores.borda, borderRadius: 8, backgroundColor: ativo ? cores.primario : cores.superficie, opacity: d || eHoje ? 1 : 0.75 }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <View style={eHoje ? { backgroundColor: cor, borderRadius: 5, paddingHorizontal: 3 } : null}>
                    <Text style={{ fontFamily: fonts.display, fontSize: 13, lineHeight: 16, color: eHoje ? (ativo ? cores.primario : cores.fundo) : cor }}>{Number(iso.slice(8))}</Text>
                  </View>
                  {d ? <Text style={{ fontFamily: fonts.mono, fontSize: 11, lineHeight: 16, color: ativo ? cor : cores.textoSuave }}>{d.games}</Text> : null}
                </View>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 1 }}>
                  {d?.wanted ? <IconeMarcador cor={ativo ? cor : cores.link} tamanho={16} /> : null}
                  {d?.followed ? <IconePredio cor={ativo ? cor : cores.erro} tamanho={16} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 }} aria-hidden>
        {[[IconeMarcador, cores.link, tr('Quero jogar')], [IconePredio, cores.erro, tr('Você segue')]].map(([Icone, cor, nome]) => (
          <View key={nome} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icone cor={cor} tamanho={16} />
            <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{nome}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Seta({ rotulo, Icone, desligada, onPress }) {
  const { cores } = useTheme();
  return (
    <Pressable role="button" aria-label={rotulo} aria-disabled={desligada} disabled={desligada} onPress={onPress} style={{ width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', opacity: desligada ? 0.3 : 1 }}>
      <Icone cor={cores.texto} tamanho={24} />
    </Pressable>
  );
}

/** Calendário de lançamentos, por semana ou por mês. mostrar: abre já filtrado ('quero' ou 'sigo'). */
export function Calendario({ mostrar }) {
  const { cores, fonts, borda } = useTheme();
  const { sessao, perfil } = useAuth();
  const userId = sessao?.user?.id;
  const minhas = perfil?.platforms;
  const hoje = hojeISO();

  const [visao, setVisao] = useState(mostrar === 'quero' ? 'mes' : 'semana');
  const [ancora, setAncora] = useState(hoje);
  const [filtros, setFiltros] = useState(() => (mostrar ? { ...filtrosGuardados(userId), plataformas: [], generos: [], mostrar } : filtrosGuardados(userId)));
  const [filtrando, setFiltrando] = useState(false);
  const [escolhido, setEscolhido] = useState(null); // dia aberto na visão do mês
  const [verAntes, setVerAntes] = useState(false);
  const [dados, setDados] = useState({ chave: null, itens: [], dias: [] });
  const [erro, setErro] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [ocupados, setOcupados] = useState([]);
  const [abrindo, setAbrindo] = useState(null);
  const [volta, setVolta] = useState(0); // soma 1 cada vez que a tela volta ao foco
  const abertos = useRef(new Set()); // dias em que a pessoa tocou em "Ver mais"

  const periodo = useMemo(() => periodoDe(visao, ancora), [visao, ancora]);
  const doMes = visao === 'mes';
  const chave = JSON.stringify([visao, periodo.de, filtros, minhas]);
  const pronto = dados.chave === chave;

  useFocusEffect(useCallback(() => setVolta((n) => n + 1), []));

  // No mês, os jogos aparecem só do dia aberto: hoje ou o primeiro com jogos
  const diaAberto = !doMes || !pronto
    ? null
    : escolhido && escolhido >= periodo.de && escolhido <= periodo.ate
      ? escolhido
      : hoje >= periodo.de && hoje <= periodo.ate && (filtros.mostrar === 'todos' || dados.dias.some((d) => d.day === hoje))
        ? hoje
        : (dados.dias.find((d) => d.day >= hoje) || dados.dias[0])?.day ?? null;

  useEffect(() => {
    if (!volta) return undefined;
    let vale = true;
    setErro(null);
    const pedido = doMes ? contagemDosDias(periodo, filtros, minhas) : jogosDoPeriodo(periodo, filtros, minhas);
    pedido.then(async (r) => {
      if (!vale) return;
      if (r.erro) return setErro(r.erro);
      let itens = r.itens || [];
      if (!doMes) {
        // Ao voltar da página de um jogo, os dias que estavam abertos continuam abertos
        for (const d of [...abertos.current].filter((x) => itens.some((i) => i.day === x))) {
          const todos = await jogosDoPeriodo({ de: d, ate: d }, filtros, minhas, TODOS_DO_DIA);
          if (!vale) return;
          if (!todos.erro) itens = [...itens.filter((i) => i.day !== d), ...todos.itens];
        }
      }
      setDados((atual) => (doMes && atual.chave === chave ? { ...atual, dias: r.dias } : { chave, dias: r.dias || [], itens }));
    });
    return () => {
      vale = false;
    };
    // chave já resume período, filtros e plataformas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, volta]);

  useEffect(() => {
    if (!diaAberto) return undefined;
    let vale = true;
    const quantos = abertos.current.has(diaAberto) ? TODOS_DO_DIA : undefined;
    jogosDoPeriodo({ de: diaAberto, ate: diaAberto }, filtros, minhas, quantos).then((r) => {
      if (!vale) return;
      if (r.erro) return setErro(r.erro);
      setDados((atual) => (atual.chave === chave ? { ...atual, itens: r.itens, dia: diaAberto } : atual));
    });
    return () => {
      vale = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diaAberto, chave, volta]);

  function irPara(iso, novaVisao = visao) {
    abertos.current.clear();
    setAviso(null);
    setVerAntes(false);
    setEscolhido(null);
    setVisao(novaVisao);
    setAncora(iso);
  }

  function trocarVisao(nova) {
    if (nova === visao) return;
    // Do mês para a semana, abre a semana do dia que estava aberto; da semana atual para o mês, o mês de hoje
    const daSemana = hoje >= periodo.de && hoje <= periodo.ate ? hoje : periodo.de;
    irPara(nova === 'semana' ? diaAberto || daSemana : daSemana, nova);
  }

  async function verMais(dia) {
    setAbrindo(dia);
    const r = await jogosDoPeriodo({ de: dia, ate: dia }, filtros, minhas, TODOS_DO_DIA);
    setAbrindo(null);
    if (r.erro) return setAviso(r.erro);
    abertos.current.add(dia);
    setDados((atual) => (atual.chave === chave ? { ...atual, itens: [...atual.itens.filter((i) => i.day !== dia), ...r.itens] } : atual));
  }

  async function marcar(jogo) {
    setAviso(null);
    setOcupados((l) => [...l, jogo.game_id]);
    const r = await marcarQuero(userId, jogo.game_id, jogo.status !== 'wishlist');
    setOcupados((l) => l.filter((x) => x !== jogo.game_id));
    if (r.erro) return setAviso(r.erro);
    setDados((atual) => {
      const itens = atual.itens.map((i) => (i.game_id === jogo.game_id ? { ...i, status: r.status } : i));
      const temQuero = itens.some((i) => i.day === jogo.day && i.status === 'wishlist');
      return { ...atual, itens, dias: atual.dias.map((d) => (d.day === jogo.day ? { ...d, wanted: temQuero } : d)) };
    });
  }

  function aplicar(novos) {
    setFiltrando(false);
    abertos.current.clear();
    setEscolhido(null);
    setAviso(null);
    setFiltros(novos);
    if (!mostrar) guardarFiltros(userId, novos);
  }

  const anterior = vizinho(visao, periodo, -1);
  const proximo = vizinho(visao, periodo, 1);
  const semanaAtual = !doMes && hoje >= periodo.de && hoje <= periodo.ate;
  const comJogos = [...new Set(dados.itens.map((i) => i.day))].sort();
  const passados = semanaAtual ? comJogos.filter((d) => d < hoje) : [];
  const visiveis = verAntes ? comJogos : comJogos.filter((d) => !passados.includes(d));
  const ativos = contarFiltros(filtros);
  const noPresente = hoje >= periodo.de && hoje <= periodo.ate;
  const comum = { hoje, ocupados, aoMarcar: marcar, aoVerMais: verMais };

  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 2 }}>
          <Opcoes rotulo={tr('Visão do calendário')} colunas={2} apertado opcoes={VISOES} valor={visao} onChange={trocarVisao} />
        </View>
        <Pressable
          role="button"
          aria-label={ativos ? tr('Filtros, {0} ativos', ativos) : tr('Filtros')}
          onPress={() => setFiltrando(true)}
          style={[
            { flex: 1, minHeight: ALVO_TOQUE, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 10, backgroundColor: ativos ? cores.primario : cores.superficie },
            ativos ? sombra(cores, 2) : null,
          ]}
        >
          <IconeFiltro cor={ativos ? cores.textoNoPrimario : cores.texto} tamanho={17} />
          <Text style={{ fontFamily: fonts.display, fontSize: 15, color: ativos ? cores.textoNoPrimario : cores.texto }}>{tr('Filtros')}{ativos ? ` ${ativos}` : ''}</Text>
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -10 }}>
        <Seta rotulo={doMes ? tr('Mês anterior') : tr('Semana anterior')} Icone={IconeVoltar} desligada={!temCalendario(periodoDe(visao, anterior), hoje)} onPress={() => irPara(anterior)} />
        <Text role="heading" accessibilityLiveRegion="polite" style={{ flex: 1, textAlign: 'center', fontFamily: fonts.display, fontSize: 18, lineHeight: 22, color: cores.texto }}>{nomeDoPeriodo(visao, periodo)}</Text>
        <Seta rotulo={doMes ? tr('Próximo mês') : tr('Próxima semana')} Icone={IconeAvancar} desligada={!temCalendario(periodoDe(visao, proximo), hoje)} onPress={() => irPara(proximo)} />
      </View>
      {noPresente ? null : (
        <View style={{ alignItems: 'center', marginTop: -14 }}>
          <LinkTexto titulo={tr('Ir para hoje')} onPress={() => irPara(hoje)} />
        </View>
      )}

      <Aviso>{aviso}</Aviso>
      {erro ? (
        <>
          <Aviso>{erro}</Aviso>
          <Botao titulo={tr('Tentar de novo')} onPress={() => setVolta((n) => n + 1)} />
        </>
      ) : !pronto ? (
        <ActivityIndicator color={cores.link} style={{ marginVertical: 24 }} accessibilityLabel={tr('Carregando')} />
      ) : doMes ? (
        <>
          <GradeDoMes periodo={periodo} dias={dados.dias} hoje={hoje} escolhido={diaAberto} onEscolher={setEscolhido} />
          {!diaAberto ? (
            <Texto suave>{tr('Nenhum lançamento neste mês.')}</Texto>
          ) : dados.dia !== diaAberto ? (
            <ActivityIndicator color={cores.link} />
          ) : (
            <>
              <JogosDoDia dia={diaAberto} itens={dados.itens} abrindo={abrindo === diaAberto} {...comum} />
              {dados.itens.length ? null : <Texto suave>{tr('Nenhum lançamento neste dia.')}</Texto>}
            </>
          )}
        </>
      ) : (
        <>
          {passados.length && !verAntes ? <LinkTexto titulo={tr('Ver o que já saiu nesta semana')} onPress={() => setVerAntes(true)} /> : null}
          {visiveis.map((d) => (
            <JogosDoDia key={d} dia={d} itens={dados.itens.filter((i) => i.day === d)} abrindo={abrindo === d} {...comum} />
          ))}
          {visiveis.length ? null : <Texto suave>{semanaAtual ? tr('Nenhum outro lançamento nesta semana.') : tr('Nenhum lançamento nesta semana.')}</Texto>}
        </>
      )}
      <CreditoIGDB />
      <FiltrosCalendario visivel={filtrando} filtros={filtros} periodo={periodo} minhas={minhas} onAplicar={aplicar} onFechar={() => setFiltrando(false)} />
    </View>
  );
}

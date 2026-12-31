import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Cartao, LinkTexto, Tela, Texto, Titulo } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { Estatistica } from '../../components/Estatistica';
import { LogoEmpresa, abrirEmpresa } from '../../components/empresas';
import { Capa, CreditoIGDB, Opcoes } from '../../components/jogos';
import { carregarEmpresa, jogosDaEmpresa, paisDaEmpresa, seguirEmpresa } from '../../lib/empresas';
import { anoDe } from '../../lib/igdb';
import { useTheme } from '../../theme';
import { decimal, diaEMes, mesEAno, tr } from '../../lib/idioma';

const COLUNAS = 3;

/** Só o que se sabe da data: "12 mar 2027", "mar 2027" ou "2027". Nos já lançados, só o ano. */
function quando({ date, prec }, completa) {
  if (!date) return tr('Sem data');
  if (!completa || prec === 'ano') return anoDe(date);
  const [a, m, d] = date.split('-').map(Number);
  return prec === 'dia' ? diaEMes(d, m, a) : mesEAno(m, a);
}

function GradeDeJogos({ itens, comDia }) {
  const { cores, fonts } = useTheme();
  const linhas = Array.from({ length: Math.ceil(itens.length / COLUNAS) }, (_, i) => itens.slice(i * COLUNAS, (i + 1) * COLUNAS));
  return (
    <View style={{ gap: 16 }}>
      {linhas.map((linha) => (
        <View key={linha[0].id} style={{ flexDirection: 'row', gap: 10 }}>
          {Array.from({ length: COLUNAS }, (_, i) => linha[i]).map((j, i) =>
            j ? (
              <Pressable key={j.id} role="link" aria-label={j.name} onPress={() => router.push(`/jogo/${j.id}`)} style={{ flex: 1, gap: 4 }}>
                <Capa imageId={j.cover} nome={j.name} largura={90} altura="auto" style={{ width: '100%', aspectRatio: 3 / 4 }} />
                <Text numberOfLines={2} style={{ fontFamily: fonts.displayMedia, fontSize: 13, lineHeight: 16, color: cores.texto }}>{j.name}</Text>
                <Text style={{ fontFamily: fonts.mono, fontSize: 11, lineHeight: 14, color: cores.textoSuave }}>{quando(j, comDia)}</Text>
              </Pressable>
            ) : (
              <View key={`vaga-${i}`} style={{ flex: 1 }} />
            )
          )}
        </View>
      ))}
    </View>
  );
}

/** Página da desenvolvedora ou publicadora: resumo, seguir e os jogos dela. */
export default function PaginaEmpresa() {
  const { id } = useLocalSearchParams();
  const { cores, fonts } = useTheme();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(null);
  const [tentativa, setTentativa] = useState(0);
  const [seguindo, setSeguindo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aba, setAba] = useState('dev');
  const [ordem, setOrdem] = useState('populares');
  const [listas, setListas] = useState({}); // "dev:populares" → { itens, mais }
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [aviso, setAviso] = useState(null);

  useEffect(() => {
    let vale = true;
    setDados(null);
    setErro(null);
    setAviso(null);
    setOrdem('populares');
    carregarEmpresa(id).then((r) => {
      if (!vale) return;
      if (r.erro) return setErro(r.erro);
      setDados(r);
      setSeguindo(!!r.resumo?.seguindo);
      setAba(r.dev.total || !r.pub.total ? 'dev' : 'pub');
      setListas({ 'dev:populares': r.dev, 'pub:populares': r.pub });
    });
    return () => {
      vale = false;
    };
  }, [id, tentativa]);

  const papel = aba === 'pub' ? 'pub' : 'dev';
  const chave = `${papel}:${ordem}`;
  const lista = listas[chave];

  // A primeira página de cada ordem só é buscada quando a pessoa escolhe
  useEffect(() => {
    if (!dados || aba === 'sobre' || lista) return undefined;
    let vale = true;
    jogosDaEmpresa(id, { papel, ordem }).then((r) => {
      if (!vale) return;
      if (r.erro) setAviso(r.erro);
      setListas((l) => ({ ...l, [chave]: r.erro ? { itens: [], mais: false } : r }));
    });
    return () => {
      vale = false;
    };
  }, [dados, aba, lista, id, papel, ordem, chave]);

  async function verMais() {
    if (carregandoMais) return;
    setAviso(null);
    setCarregandoMais(true);
    const r = await jogosDaEmpresa(id, { papel, ordem, inicio: lista.itens.length });
    setCarregandoMais(false);
    if (r.erro) return setAviso(r.erro);
    setListas((l) => ({ ...l, [chave]: { ...r, itens: [...l[chave].itens, ...r.itens] } }));
  }

  async function seguir() {
    setAviso(null);
    setEnviando(true);
    const r = await seguirEmpresa(id, !seguindo);
    setEnviando(false);
    if (r.erro) setAviso(r.erro);
    else setSeguindo(!!r.seguindo);
  }

  if (!dados) {
    return (
      <Tela>
        <Cabecalho titulo="" />
        {erro ? (
          <>
            <Aviso>{erro}</Aviso>
            <Botao titulo={tr('Tentar de novo')} onPress={() => setTentativa((n) => n + 1)} />
          </>
        ) : (
          <ActivityIndicator color={cores.link} />
        )}
      </Tela>
    );
  }

  const { empresa: e, dev, pub, resumo } = dados;
  const meta = [paisDaEmpresa(e.country), e.founded_year ? tr('desde {0}', e.founded_year) : null].filter(Boolean).join(' · ');
  const doPapel = papel === 'pub' ? pub : dev;
  const numeros = resumo?.[papel];
  const temSobre = e.description || e.website || e.parent_id;
  const abas3 = dev.total > 0 && pub.total > 0;
  // Nome com palavra comprida ("PlatinumGames") fica menor para não partir no meio
  const letra = Math.max(...e.name.split(/\s+/).map((p) => p.length)) > 11 ? 21 : 26;
  const abas = [
    ...(dev.total ? [{ valor: 'dev', rotulo: tr('Desenvolveu'), largura: 3 }] : []),
    ...(pub.total ? [{ valor: 'pub', rotulo: tr('Publicou') }] : []),
    ...(temSobre ? [{ valor: 'sobre', rotulo: tr('Sobre'), largura: abas3 ? -3 : 0 }] : []),
  ];
  const ordens = [
    { valor: 'populares', rotulo: tr('Populares') },
    { valor: 'recentes', rotulo: tr('Recentes') },
    ...(doPapel.em_breve ? [{ valor: 'em_breve', rotulo: tr('Em breve') }] : []),
  ];

  function trocarAba(v) {
    setAba(v);
    setAviso(null);
    // A outra aba pode não ter jogos por sair
    if (v !== 'sobre' && ordem === 'em_breve' && !dados[v].em_breve) setOrdem('populares');
  }

  return (
    <Tela>
      <Cabecalho titulo={dev.total || !pub.total ? tr('Desenvolvedora') : tr('Publicadora')} />
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <LogoEmpresa imageId={e.logo_image_id} nome={e.name} tamanho={84} />
        <View style={{ flex: 1, gap: 4 }}>
          <Titulo nivel={2} style={{ fontSize: letra, lineHeight: letra + 3 }}>{e.name}</Titulo>
          {meta ? <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{meta}</Text> : null}
        </View>
      </View>

      <Cartao style={{ flexDirection: 'row', paddingVertical: 12, paddingHorizontal: 6 }}>
        <Estatistica valor={doPapel.total} rotulo={tr('Jogos')} />
        <Estatistica
          valor={numeros?.media ? decimal(Math.round(numeros.media * 5) / 10) : '–'}
          estrelas={numeros?.media}
          rotulo={tr('Média')}
          cor={cores.destaque}
        />
        <Estatistica valor={numeros?.jogados ?? 0} rotulo={tr('Você jogou')} />
      </Cartao>

      <Botao
        titulo={seguindo ? tr('Seguindo') : tr('Seguir')}
        variante={seguindo ? 'neutro' : 'destaque'}
        accessibilityLabel={seguindo ? tr('Deixar de seguir {0}', e.name) : tr('Seguir {0}', e.name)}
        carregando={enviando}
        onPress={seguir}
      />

      {abas.length > 1 ? <Opcoes rotulo={tr('Partes da página')} colunas={abas.length} apertado opcoes={abas} valor={aba} onChange={trocarAba} /> : null}
      <Aviso>{aviso}</Aviso>

      {aba === 'sobre' ? (
        <View style={{ gap: 10 }}>
          {e.description ? <Texto style={{ fontSize: 16 }}>{e.description}</Texto> : null}
          {e.parent_id ? <LinkTexto titulo={tr('Faz parte de {0}', e.parent_name)} onPress={() => abrirEmpresa(e.parent_id)} /> : null}
          {e.website ? <LinkTexto titulo={tr('Site oficial')} onPress={() => Linking.openURL(e.website)} /> : null}
        </View>
      ) : (
        <>
          {doPapel.total ? <Opcoes rotulo={tr('Ordem dos jogos')} colunas={ordens.length} apertado opcoes={ordens} valor={ordem} onChange={setOrdem} /> : null}
          {!lista ? (
            <ActivityIndicator color={cores.link} />
          ) : lista.itens.length ? (
            <GradeDeJogos itens={lista.itens} comDia={ordem === 'em_breve'} />
          ) : (
            <Texto suave>{tr('Nenhum jogo por aqui.')}</Texto>
          )}
          {lista?.mais ? <Botao titulo={tr('Ver mais')} onPress={verMais} carregando={carregandoMais} /> : null}
        </>
      )}
      <CreditoIGDB />
    </Tela>
  );
}

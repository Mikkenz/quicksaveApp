import { useCallback, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Aviso, Botao, Cartao, Rotulo, Texto } from './ui';
import { Capa, Opcoes } from './jogos';
import { Estrelas } from './Estrelas';
import { ListaAtividades } from './social';
import { IconeCalendario } from './icons';
import { ListasPessoa } from './listas';
import { ConteudoSpoiler } from './Spoiler';
import { dataCurta, favoritosDe, meusRegistros, rotuloStatus, totaisDoPerfil } from '../lib/registros';
import { datasDaMinhaLista, diaPorExtenso } from '../lib/lancamentos';
import { nomesPlataformas } from '../lib/plataformas';
import { feedPessoa } from '../lib/social';
import { useFeed } from '../lib/useFeed';
import { ALVO_TOQUE, palette, useTheme } from '../theme';
import { LOCAL, tr } from '../lib/idioma';

// Três botões na primeira linha e dois na segunda
const ABAS = [
  { valor: 'atividade', rotulo: tr('Atividade') },
  { valor: 'diario', rotulo: tr('Diário') },
  { valor: 'reviews', rotulo: tr('Reviews') },
  { valor: 'quero', rotulo: tr('Quero jogar'), largura: 14 },
  { valor: 'listas', rotulo: tr('Listas'), largura: 14 },
];

/** Atividades da pessoa, com reações e comentários. */
function AtividadePessoa({ userId, meu }) {
  const [erro, setErro] = useState(null);
  const buscar = useCallback((antes) => feedPessoa(userId, antes), [userId]);
  const feed = useFeed(buscar);
  const { recarregar } = feed;

  useFocusEffect(
    useCallback(() => {
      if (userId) recarregar();
    }, [userId, recarregar])
  );

  return (
    <View style={{ gap: 14 }}>
      <Aviso>{erro}</Aviso>
      <ListaAtividades
        {...feed}
        aoErro={setErro}
        vazio={
          <Texto suave style={{ paddingVertical: 8 }}>
            {meu ? tr('Quando você registrar jogos, suas atividades e as reações dos amigos aparecem aqui.') : tr('Nenhuma atividade que você possa ver.')}
          </Texto>
        }
      />
    </View>
  );
}

const COLUNAS = [
  { chave: 'jogos', rotulo: tr('Jogos') },
  { chave: 'zerados', rotulo: tr('Zerados') },
  { chave: 'horas', rotulo: tr('Horas') },
  { chave: 'reviews', rotulo: tr('Reviews') },
];

/** Quadro com os totais do perfil: cabeçalho lilás e os números embaixo. */
function Totais({ totais }) {
  const { cores, fonts, borda } = useTheme();
  const raio = borda.raioCartao - borda.largura;
  return (
    <Cartao style={{ padding: 0 }}>
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: palette.lilas,
          borderBottomWidth: borda.largura,
          borderColor: cores.borda,
          borderTopLeftRadius: raio,
          borderTopRightRadius: raio,
        }}
      >
        {COLUNAS.map((c) => (
          <View key={c.chave} style={{ flex: 1, paddingVertical: 7, paddingHorizontal: 2 }}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.display, fontSize: 13, color: palette.tinta, textAlign: 'center' }}>{c.rotulo}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {COLUNAS.map((c, i) => {
          const valor = totais ? totais[c.chave].toLocaleString(LOCAL) : '–';
          return (
            <View
              key={c.chave}
              accessible
              accessibilityLabel={`${c.rotulo}: ${valor}`}
              style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 2, borderLeftWidth: i ? 2 : 0, borderColor: cores.divisor }}
            >
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.display, fontSize: 22, color: cores.texto, textAlign: 'center' }}>{valor}</Text>
            </View>
          );
        })}
      </View>
    </Cartao>
  );
}

function LinhaRegistro({ r, aba, meu, saiEm }) {
  const { cores, fonts } = useTheme();
  const mostraHoras = r.status === 'playing' ? r.hours_played > 0 : ['finished', 'dropped'].includes(r.status) && r.hours_played != null;
  const horas = mostraHoras ? ` · ${r.hours_played} h` : '';
  // Duas ou mais plataformas: o total em cima e uma linha para cada
  const varias = r.status !== 'wishlist' && r.platform_hours?.length ? r.platform_hours : null;
  const plataformas = varias ? '' : nomesPlataformas(r);
  return (
    <Pressable
      role="link"
      aria-label={`${r.games?.name}, ${rotuloStatus(r.status)}`}
      onPress={() => router.push(`/jogo/${r.game_id}`)}
      style={{ flexDirection: 'row', gap: 12, alignItems: aba === 'reviews' ? 'flex-start' : 'center', paddingVertical: 8, borderBottomWidth: 2, borderColor: cores.divisor, minHeight: ALVO_TOQUE }}
    >
      {aba === 'diario' ? (
        <Text style={{ width: 48, fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{dataCurta(r.updated_at)}</Text>
      ) : null}
      <Capa imageId={r.games?.cover_image_id} pessoal={r.custom_cover} nome={r.games?.name} largura={40} tamanho="t_cover_small" />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 16, color: cores.texto }} numberOfLines={2}>{r.games?.name}</Text>
        {aba === 'reviews' ? (
          <ConteudoSpoiler spoiler={r.has_spoilers} aberto={meu}>
            <Text style={{ fontFamily: fonts.corpoItalico, fontSize: 15, color: cores.texto }} numberOfLines={3}>“{r.review}”</Text>
          </ConteudoSpoiler>
        ) : (
          <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>
            {saiEm ? tr('Sai em {0}', diaPorExtenso(saiEm)) : rotuloStatus(r.status)}{horas}{plataformas ? ` · ${plataformas}` : ''}{meu && r.visibility === 'public' ? ` · ${tr('Todos#visibilidade')}` : ''}
            {varias?.map((p) => `\n${p.name || tr('Sem plataforma')}${p.hours ? `: ${p.hours} h` : ''}`)}
          </Text>
        )}
      </View>
      <Estrelas valor={r.rating} tamanho={12} />
    </Pressable>
  );
}

/** Números, favoritos e listas de um perfil (o seu ou o de outra pessoa). O banco só devolve o que você pode ver. */
export function ConteudoPerfil({ userId, meu, children }) {
  const { cores, borda } = useTheme();
  const [registros, setRegistros] = useState([]);
  const [favoritos, setFavoritos] = useState([]);
  const [totais, setTotais] = useState(null);
  const [aba, setAba] = useState('diario');
  const [carregou, setCarregou] = useState(false);
  const [datas, setDatas] = useState({}); // próximos lançamentos da minha lista Quero jogar

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      totaisDoPerfil(userId).then((t) => t && setTotais(t));
      Promise.all([meusRegistros(userId, { limite: 500 }), favoritosDe(userId)]).then(([regs, favs]) => {
        setRegistros(regs);
        setFavoritos(favs);
        setCarregou(true);
      });
      if (meu) datasDaMinhaLista().then(setDatas);
    }, [userId, meu])
  );

  const lista = useMemo(() => {
    if (aba === 'reviews') return registros.filter((r) => r.review);
    if (aba === 'quero') return registros.filter((r) => r.status === 'wishlist');
    return registros.filter((r) => r.status !== 'wishlist');
  }, [registros, aba]);

  const vagas = [1, 2, 3, 4].map((p) => favoritos.find((f) => f.position === p));

  return (
    <>
      <Totais totais={totais} />

      {children}

      <View style={{ gap: 8 }}>
        <Rotulo>{tr('Favoritos')}</Rotulo>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {vagas.map((f, i) =>
            f ? (
              <Pressable key={i} role="link" aria-label={tr('Favorito: {0}', f.games?.name)} onPress={() => router.push(`/jogo/${f.game_id}`)} style={{ flex: 1 }}>
                <Capa imageId={f.games?.cover_image_id} pessoal={f.custom_cover} nome={f.games?.name} largura={76} altura="auto" style={{ width: '100%', aspectRatio: 3 / 4 }} />
              </Pressable>
            ) : (
              <View key={i} style={{ flex: 1, aspectRatio: 3 / 4, borderWidth: borda.largura, borderStyle: 'dashed', borderColor: cores.textoSuave, borderRadius: 10 }} />
            )
          )}
        </View>
      </View>

      <Opcoes rotulo={tr('Lista do perfil')} opcoes={ABAS} valor={aba} onChange={setAba} colunas={3} />
      {aba === 'atividade' ? (
        <AtividadePessoa userId={userId} meu={meu} />
      ) : aba === 'listas' ? (
        <ListasPessoa userId={userId} meu={meu} />
      ) : (
      <View>
        {aba === 'quero' && meu ? (
          <Botao
            titulo={tr('Ver no calendário')}
            icone={<IconeCalendario cor={cores.texto} tamanho={20} />}
            onPress={() => router.push('/calendario?mostrar=quero')}
            style={{ marginBottom: 8 }}
          />
        ) : null}
        {carregou && lista.length === 0 ? (
          <Texto suave style={{ paddingVertical: 8 }}>
            {aba === 'reviews'
              ? tr('Nenhuma review ainda.')
              : aba === 'quero'
                ? tr('Nenhum jogo na lista.')
                : meu
                  ? tr('Nenhum jogo registrado ainda. Use a aba Registrar.')
                  : tr('Nenhum jogo registrado que você possa ver.')}
          </Texto>
        ) : null}
        {lista.map((r) => <LinhaRegistro key={r.game_id} r={r} aba={aba} meu={meu} saiEm={aba === 'quero' ? datas[r.game_id] : null} />)}
      </View>
      )}
    </>
  );
}

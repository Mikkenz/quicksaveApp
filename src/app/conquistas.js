import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Aviso, Cartao, Rotulo, Tela, Texto } from '../components/ui';
import { Cabecalho } from '../components/Cabecalho';
import { Medalha, Moedas } from '../components/conquistas';
import { IconeAlfinete, IconeCerto } from '../components/icons';
import { CATEGORIAS, alternarDestaque, conferirConquistas, conquistasDaPessoa, useConquistas } from '../lib/conquistas';
import { dataCurta } from '../lib/registros';
import { LOCAL, tr } from '../lib/idioma';
import { ALVO_TOQUE, useTheme } from '../theme';

function Progresso({ valor, meta }) {
  const { cores } = useTheme();
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: cores.divisor, overflow: 'hidden', marginTop: 4 }}>
      <View style={{ width: `${Math.min(100, (valor / meta) * 100)}%`, height: 8, borderRadius: 4, backgroundColor: cores.link }} />
    </View>
  );
}

function Linha({ c, minha, onDestacar }) {
  const { cores, fonts } = useTheme();
  const liberada = Boolean(c.unlocked_at);
  const pequeno = { fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave };
  const andamento = !liberada && c.goal > 1;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 2, borderColor: cores.divisor }}>
      <Medalha c={c} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 16, color: cores.texto }}>{c.nome}</Text>
          {c.coins != null ? <Moedas valor={c.coins} mais tamanho={13} /> : null}
        </View>
        {c.descricao ? <Texto suave style={{ fontSize: 15, lineHeight: 20 }}>{c.descricao}</Texto> : null}
        {liberada ? <Text style={pequeno}>{dataCurta(c.unlocked_at, true)}</Text> : null}
        {andamento ? (
          <>
            <Text style={pequeno}>{tr('{0} de {1}#quantidade', c.value.toLocaleString(LOCAL), c.goal.toLocaleString(LOCAL))}</Text>
            <Progresso valor={c.value} meta={c.goal} />
          </>
        ) : null}
      </View>
      {minha && liberada ? (
        <Pressable
          role="button"
          aria-pressed={Boolean(c.pin)}
          aria-label={c.pin ? tr('Tirar {0} do destaque', c.nome) : tr('Destacar {0} no perfil', c.nome)}
          onPress={() => onDestacar(c.id)}
          style={{ width: ALVO_TOQUE, height: ALVO_TOQUE, marginRight: -10, alignItems: 'center', justifyContent: 'center' }}
        >
          <IconeAlfinete cor={c.pin ? cores.link : cores.textoSuave} cheio={Boolean(c.pin)} tamanho={22} />
        </Pressable>
      ) : minha ? (
        <View style={{ width: ALVO_TOQUE - 10 }} />
      ) : null}
    </View>
  );
}

function Minhas() {
  const { cores, fonts } = useTheme();
  const dados = useConquistas();
  const [tentou, setTentou] = useState(false);
  const [erro, setErro] = useState(null);

  useFocusEffect(
    useCallback(() => {
      conferirConquistas().then(() => setTentou(true));
    }, [])
  );

  async function destacar(id) {
    setErro(null);
    const r = await alternarDestaque(id);
    if (r.erro) setErro(r.erro);
  }

  const aviso = erro || (tentou && !dados ? tr('Não foi possível carregar agora. Tente de novo.') : null);
  return (
    <Tela rodape fixo={erro ? <View style={{ paddingHorizontal: 24, paddingBottom: 12 }}><Aviso>{erro}</Aviso></View> : null}>
      <Cabecalho titulo={tr('Conquistas')} />
      {dados ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: fonts.mono, fontSize: 14, color: cores.textoSuave }}>{tr('{0} de {1}#quantidade', dados.conquistas.filter((c) => c.unlocked_at).length, dados.conquistas.length)}</Text>
          <Moedas valor={dados.moedas} tamanho={18} />
        </View>
      ) : null}
      {!dados ? (aviso ? <Aviso>{aviso}</Aviso> : <ActivityIndicator color={cores.link} />) : null}
      {dados?.missoes.length ? (
        <View style={{ gap: 8 }}>
          <Rotulo>{tr('Missões da semana')}</Rotulo>
          <Cartao style={{ paddingVertical: 4 }}>
            {dados.missoes.map((m, i) => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: ALVO_TOQUE, paddingVertical: 8, borderTopWidth: i ? 2 : 0, borderColor: cores.divisor }}>
                <Text style={{ flex: 1, fontFamily: fonts.displayMedia, fontSize: 15, color: cores.texto }}>{m.nome}</Text>
                <Moedas valor={m.coins} mais tamanho={13} />
                <View style={{ width: 22 }} accessible aria-label={m.done ? tr('Feita') : tr('Não feita')}>
                  {m.done ? <IconeCerto cor={cores.sucesso} tamanho={22} /> : null}
                </View>
              </View>
            ))}
          </Cartao>
        </View>
      ) : null}
      {dados
        ? CATEGORIAS.map((g) => {
            const lista = dados.conquistas.filter((c) => c.category === g.valor);
            return lista.length ? (
              <View key={g.valor}>
                <Rotulo>{g.rotulo}</Rotulo>
                {lista.map((c) => <Linha key={c.id} c={c} minha onDestacar={destacar} />)}
              </View>
            ) : null;
          })
        : null}
    </Tela>
  );
}

function DaPessoa({ userId, nome }) {
  const { cores } = useTheme();
  const [dados, setDados] = useState(undefined);
  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      conquistasDaPessoa(userId).then((d) => ativo && setDados(d));
      return () => {
        ativo = false;
      };
    }, [userId])
  );
  return (
    <Tela rodape>
      <Cabecalho titulo={tr('Conquistas')} />
      <Texto suave>@{nome}</Texto>
      {dados === undefined ? <ActivityIndicator color={cores.link} /> : null}
      {dados === null ? <Texto suave>{tr('Nenhuma conquista que você possa ver.')}</Texto> : null}
      <View>{dados?.conquistas.map((c) => <Linha key={c.id} c={c} />)}</View>
    </Tela>
  );
}

/** Suas conquistas, missões e moedas; com "pessoa", as que outra pessoa liberou. */
export default function Conquistas() {
  const { pessoa, nome } = useLocalSearchParams();
  return pessoa ? <DaPessoa userId={String(pessoa)} nome={String(nome || '')} /> : <Minhas />;
}

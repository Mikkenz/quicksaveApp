import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Botao, Campo, Texto, Titulo } from './ui';
import { PRINCIPAIS, corDaMarca, listarPlataformas, normalizar, rotuloPlataforma } from '../lib/plataformas';
import { ALVO_TOQUE, sombra, useTheme } from '../theme';
import { tr } from '../lib/idioma';

/** Botão de uma plataforma. As principais têm a cor da marca; as outras, o roxo. */
function BotaoPlataforma({ rotulo, nomeCompleto, cor, marcado, onPress }) {
  const { cores, fonts, borda } = useTheme();
  const fundo = cor || (marcado ? cores.primario : cores.superficie);
  const corTexto = cor ? '#ffffff' : marcado ? cores.textoNoPrimario : cores.texto;
  return (
    <Pressable
      role="checkbox"
      aria-checked={marcado}
      aria-label={nomeCompleto}
      onPress={onPress}
      style={[
        {
          minHeight: ALVO_TOQUE,
          paddingHorizontal: 12,
          borderWidth: borda.largura,
          borderColor: cores.borda,
          borderRadius: 10,
          backgroundColor: fundo,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
        },
        marcado ? sombra(cores, 3) : null,
      ]}
    >
      {cor ? (
        <View
          style={{
            width: 18,
            height: 18,
            borderRadius: 9,
            borderWidth: 2,
            borderColor: '#ffffff',
            backgroundColor: marcado ? '#ffffff' : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {marcado ? <Text style={{ color: cor, fontSize: 12, fontFamily: fonts.display, lineHeight: 14 }}>✓</Text> : null}
        </View>
      ) : null}
      <Text style={{ fontFamily: fonts.display, fontSize: 15, color: corTexto }}>{rotulo}</Text>
    </Pressable>
  );
}

/** Posição entre as quatro principais (as outras ficam depois). */
function ordemPrincipal(p) {
  const i = PRINCIPAIS.findIndex((x) => x.nome === p.name);
  return i === -1 ? PRINCIPAIS.length : i;
}

/**
 * Escolha de plataformas e um "+" que abre a lista completa com busca.
 * Sem "disponiveis": as quatro atuais à mostra (cadastro, perfil).
 * Com "disponiveis" (ids das plataformas do jogo): só as do jogo, no máximo "limite",
 * com as principais e as mais novas primeiro; na lista do "+", as do jogo vêm no topo.
 * valor: ids do IGDB marcados. multiplo: permite mais de uma; senão, uma só.
 */
export function SeletorPlataformas({ valor = [], onChange, multiplo = true, rotulo = tr('Plataformas'), disponiveis, limite = 6 }) {
  const { cores, fonts, borda } = useTheme();
  const [todas, setTodas] = useState(null);
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState('');

  useEffect(() => {
    let ativo = true;
    listarPlataformas().then((l) => ativo && setTodas(l));
    return () => {
      ativo = false;
    };
  }, []);

  const doJogo = Array.isArray(disponiveis) && disponiveis.length > 0;
  const idsPrincipais = useMemo(
    () => new Set((todas || []).filter((p) => ordemPrincipal(p) < PRINCIPAIS.length).map((p) => p.igdb_id)),
    [todas]
  );

  // Botões à mostra, mais as marcadas que vieram da lista do "+"
  const visiveis = useMemo(() => {
    const lista = todas || [];
    const base = doJogo
      ? lista
          .filter((p) => disponiveis.includes(p.igdb_id))
          .sort((a, b) => ordemPrincipal(a) - ordemPrincipal(b) || (b.generation || 0) - (a.generation || 0) || a.name.localeCompare(b.name))
          .slice(0, limite)
      : PRINCIPAIS.map((x) => lista.find((p) => p.name === x.nome)).filter(Boolean);
    const ids = new Set(base.map((p) => p.igdb_id));
    return [...base, ...lista.filter((p) => valor.includes(p.igdb_id) && !ids.has(p.igdb_id))];
  }, [todas, doJogo, disponiveis, limite, valor]);

  const filtradas = useMemo(() => {
    const termo = normalizar(busca.trim());
    let base = todas || [];
    if (doJogo) {
      const doJogoIds = new Set(disponiveis);
      base = [...base.filter((p) => doJogoIds.has(p.igdb_id)), ...base.filter((p) => !doJogoIds.has(p.igdb_id))];
    } else {
      base = base.filter((p) => !idsPrincipais.has(p.igdb_id));
    }
    if (!termo) return base;
    return base.filter((p) => normalizar(`${p.name} ${p.abbreviation || ''}`).includes(termo));
  }, [todas, busca, doJogo, disponiveis, idsPrincipais]);

  function alternar(id) {
    if (!multiplo) {
      const marcando = !valor.includes(id);
      onChange(marcando ? [id] : []);
      // Escolha única: escolheu na lista, a lista fecha
      if (marcando && aberto) fecharLista();
      return;
    }
    onChange(valor.includes(id) ? valor.filter((v) => v !== id) : [...valor, id]);
  }

  function fecharLista() {
    setAberto(false);
    setBusca('');
  }

  return (
    <View role="group" aria-label={rotulo} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {visiveis.map((p) => (
        <BotaoPlataforma
          key={p.igdb_id}
          rotulo={rotuloPlataforma(p)}
          nomeCompleto={p.name}
          cor={corDaMarca(p.name)}
          marcado={valor.includes(p.igdb_id)}
          onPress={() => alternar(p.igdb_id)}
        />
      ))}
      <Pressable
        role="button"
        aria-label={tr('Mais plataformas')}
        onPress={() => setAberto(true)}
        style={{
          minHeight: ALVO_TOQUE,
          minWidth: ALVO_TOQUE,
          borderWidth: borda.largura,
          borderColor: cores.borda,
          borderRadius: 10,
          backgroundColor: cores.primario,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontFamily: fonts.display, fontSize: 22, color: cores.textoNoPrimario, lineHeight: 24 }}>+</Text>
      </Pressable>

      <Modal visible={aberto} animationType="slide" onRequestClose={fecharLista}>
        <SafeAreaView style={{ flex: 1, backgroundColor: cores.fundo }} edges={['top', 'bottom', 'left', 'right']}>
          <View style={{ padding: 20, gap: 12, flex: 1 }}>
            <Titulo nivel={2}>{tr('Mais plataformas')}</Titulo>
            <Campo rotulo={tr('Buscar plataforma')} value={busca} onChangeText={setBusca} placeholder={tr('Ex.: PS4, 3DS, Mega Drive')} autoCorrect={false} />
            {todas && todas.length === 0 ? <Texto suave>{tr('Não foi possível carregar a lista agora. Tente de novo mais tarde.')}</Texto> : null}
            <FlatList
              data={filtradas}
              keyExtractor={(p) => String(p.igdb_id)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
              ListEmptyComponent={todas?.length ? <Texto suave>{tr('Nenhuma plataforma com esse nome.')}</Texto> : null}
              renderItem={({ item }) => {
                const marcado = valor.includes(item.igdb_id);
                return (
                  <Pressable
                    role="checkbox"
                    aria-checked={marcado}
                    onPress={() => alternar(item.igdb_id)}
                    style={{
                      minHeight: ALVO_TOQUE,
                      borderWidth: borda.largura,
                      borderColor: cores.borda,
                      borderRadius: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      backgroundColor: marcado ? cores.primario : cores.superficie,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <Text style={{ flex: 1, fontFamily: fonts.displayMedia, fontSize: 16, color: marcado ? cores.textoNoPrimario : cores.texto }}>
                      {item.name}
                    </Text>
                    {marcado ? <Text style={{ fontFamily: fonts.display, fontSize: 16, color: cores.textoNoPrimario }}>✓</Text> : null}
                  </Pressable>
                );
              }}
            />
            <Botao titulo={tr('Pronto')} variante="destaque" onPress={fecharLista} />
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

/** Selos com as plataformas da pessoa, para o perfil. Não aparece nada se ela não escolheu nenhuma. */
export function SelosPlataformas({ ids = [] }) {
  const { cores, fonts } = useTheme();
  const [todas, setTodas] = useState(null);

  useEffect(() => {
    if (!ids?.length) return;
    let ativo = true;
    listarPlataformas().then((l) => ativo && setTodas(l));
    return () => {
      ativo = false;
    };
  }, [ids?.length]);

  if (!ids?.length || !todas?.length) return null;
  // As quatro principais primeiro, na ordem de sempre; depois as outras, na ordem da lista
  const escolhidas = todas.filter((p) => ids.includes(p.igdb_id));
  const ordem = (p) => {
    const i = PRINCIPAIS.findIndex((x) => x.nome === p.name);
    return i === -1 ? PRINCIPAIS.length : i;
  };
  const selos = [...escolhidas].sort((a, b) => ordem(a) - ordem(b));
  if (!selos.length) return null;

  return (
    <View
      accessible
      aria-label={tr('Joga em: {0}', selos.map((p) => rotuloPlataforma(p)).join(', '))}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}
    >
      {selos.map((p) => {
        const cor = PRINCIPAIS.find((x) => x.nome === p.name)?.cor;
        return (
          <View
            key={p.igdb_id}
            style={{
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderWidth: 2,
              borderColor: cores.borda,
              borderRadius: 8,
              backgroundColor: cor || cores.primario,
            }}
          >
            <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, color: cor ? '#ffffff' : cores.textoNoPrimario }}>
              {rotuloPlataforma(p)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

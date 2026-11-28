import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Botao, Campo, Texto, Titulo } from './ui';
import { PRINCIPAIS, listarPlataformas, normalizar, rotuloPlataforma } from '../lib/plataformas';
import { ALVO_TOQUE, sombra, useTheme } from '../theme';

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

/**
 * Escolha de plataformas: as quatro atuais à mostra e um "+" que abre a lista completa com busca.
 * valor: ids do IGDB marcados. multiplo: permite mais de uma (no cadastro); senão, uma só.
 */
export function SeletorPlataformas({ valor = [], onChange, multiplo = true, rotulo = 'Plataformas' }) {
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

  const principais = useMemo(
    () => PRINCIPAIS.map((p) => ({ ...p, plataforma: (todas || []).find((x) => x.name === p.nome) })).filter((p) => p.plataforma),
    [todas]
  );
  const idsPrincipais = new Set(principais.map((p) => p.plataforma.igdb_id));
  const extras = (todas || []).filter((p) => valor.includes(p.igdb_id) && !idsPrincipais.has(p.igdb_id));

  const filtradas = useMemo(() => {
    const termo = normalizar(busca.trim());
    const base = (todas || []).filter((p) => !idsPrincipais.has(p.igdb_id));
    if (!termo) return base;
    return base.filter((p) => normalizar(`${p.name} ${p.abbreviation || ''}`).includes(termo));
  }, [todas, busca]);

  function alternar(id) {
    if (!multiplo) {
      onChange(valor.includes(id) ? [] : [id]);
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
      {principais.map((p) => (
        <BotaoPlataforma
          key={p.plataforma.igdb_id}
          rotulo={p.rotulo}
          nomeCompleto={p.plataforma.name}
          cor={p.cor}
          marcado={valor.includes(p.plataforma.igdb_id)}
          onPress={() => alternar(p.plataforma.igdb_id)}
        />
      ))}
      {extras.map((p) => (
        <BotaoPlataforma
          key={p.igdb_id}
          rotulo={rotuloPlataforma(p)}
          nomeCompleto={p.name}
          marcado
          onPress={() => alternar(p.igdb_id)}
        />
      ))}
      <Pressable
        role="button"
        aria-label="Mais plataformas"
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
            <Titulo nivel={2}>Mais plataformas</Titulo>
            <Campo rotulo="Buscar plataforma" value={busca} onChangeText={setBusca} placeholder="Ex.: PS4, 3DS, Mega Drive" autoCorrect={false} />
            {todas && todas.length === 0 ? <Texto suave>Não foi possível carregar a lista agora. Tente de novo mais tarde.</Texto> : null}
            <FlatList
              data={filtradas}
              keyExtractor={(p) => String(p.igdb_id)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
              ListEmptyComponent={todas?.length ? <Texto suave>Nenhuma plataforma com esse nome.</Texto> : null}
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
            <Botao titulo="Pronto" variante="destaque" onPress={fecharLista} />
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
      aria-label={`Joga em: ${selos.map((p) => rotuloPlataforma(p)).join(', ')}`}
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

import { useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Rotulo } from './ui';
import { IconeFechar } from './icons';
import { ListaPlataformas } from './SeletorPlataformas';
import { MAX_PLATAFORMAS, corDaPlataforma, rotuloPlataforma } from '../lib/plataformas';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

const POR_LINHA = 3;
const chave = (p) => p.id ?? p.name;

/** Etiqueta colorida da plataforma. Sem nome (registro antigo só com horas): "Escolher". */
export function EtiquetaPlataforma({ plataforma }) {
  const { cores, fonts } = useTheme();
  const cor = corDaPlataforma(plataforma.id);
  const vazia = !plataforma.name;
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        maxWidth: '100%',
        paddingHorizontal: 6,
        paddingVertical: 3,
        borderWidth: 2,
        borderStyle: vazia ? 'dashed' : 'solid',
        borderColor: cores.borda,
        borderRadius: 8,
        backgroundColor: vazia ? cores.superficie : cor || cores.primario,
      }}
    >
      <Text numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: 12, color: vazia ? cores.texto : cor ? '#ffffff' : cores.textoNoPrimario }}>
        {plataforma.name || tr('Escolher')}
      </Text>
    </View>
  );
}

/**
 * Plataformas do registro, cada uma com as suas horas, em linhas de até três blocos.
 * valor: [{ id, name, texto }], com as horas como texto. comHoras: false em "Quero jogar".
 */
export function PlataformasHoras({ valor, onChange, comHoras, doJogo }) {
  const { cores, fonts, borda } = useTheme();
  // null = fechada; 'nova' = adicionar; número = trocar a plataforma daquele bloco
  const [lista, setLista] = useState(null);
  // Horas de quem foi tirada: voltam se a pessoa escolher a mesma plataforma de novo
  const tiradas = useRef(new Map());

  function escolher(p) {
    const nova = { id: p.igdb_id, name: rotuloPlataforma(p).slice(0, 30) };
    if (lista === 'nova') onChange([...valor, { ...nova, texto: tiradas.current.get(nova.id) || '' }]);
    else onChange(valor.map((v, i) => (i === lista ? { ...v, ...nova } : v)));
  }

  function tirar(i) {
    tiradas.current.set(chave(valor[i]), valor[i].texto);
    onChange(valor.filter((_, x) => x !== i));
  }

  const linhas = [];
  for (let i = 0; i < valor.length; i += POR_LINHA) linhas.push(valor.slice(i, i + POR_LINHA));
  const cabeMais = valor.length < MAX_PLATAFORMAS;
  if (cabeMais && valor.length % POR_LINHA === 0) linhas.push([]);

  const caixa = { borderWidth: borda.largura, borderColor: cores.borda, backgroundColor: cores.superficie };

  const bloco = (p, i, apertado) => (
    <View key={chave(p) ?? 'sem'} style={{ flex: 1, minWidth: 0 }}>
      <Pressable
        role="button"
        aria-label={p.name ? tr('Trocar {0}', p.name) : tr('Escolher plataforma')}
        onPress={() => setLista(i)}
        style={{ minHeight: ALVO_TOQUE, justifyContent: 'center' }}
      >
        <EtiquetaPlataforma plataforma={p} />
      </Pressable>
      <View style={[caixa, { minHeight: 50, borderRadius: borda.raio, flexDirection: 'row', alignItems: 'center' }]}>
        <TextInput
          aria-label={tr('Horas em {0}', p.name || tr('Jogo'))}
          value={p.texto}
          onChangeText={(t) => onChange(valor.map((v, x) => (x === i ? { ...v, texto: t.replace(/\D/g, '').slice(0, 4) } : v)))}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={4}
          placeholder={apertado ? '0' : tr('Ex.: 42')}
          placeholderTextColor={cores.textoSuave}
          style={{ flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 0, paddingLeft: apertado ? 8 : 14, paddingRight: 0, fontFamily: fonts.corpo, fontSize: 17, color: cores.texto }}
        />
        {fechar(p, i, apertado)}
      </View>
    </View>
  );

  const fechar = (p, i, apertado) => (
    <Pressable
      role="button"
      aria-label={tr('Tirar {0}', p.name || tr('Plataforma'))}
      onPress={() => tirar(i)}
      hitSlop={apertado ? { left: 6, right: 8 } : undefined}
      style={{ width: apertado ? 30 : ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' }}
    >
      <IconeFechar cor={cores.texto} tamanho={14} />
    </Pressable>
  );

  const mais = (
    <Pressable
      role="button"
      aria-label={tr('Adicionar plataforma')}
      onPress={() => setLista('nova')}
      style={{ width: 50, height: 50, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: borda.raio, backgroundColor: cores.primario, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontFamily: fonts.display, fontSize: 22, color: cores.textoNoPrimario, lineHeight: 24 }}>+</Text>
    </Pressable>
  );

  return (
    <View style={{ gap: valor.length && comHoras ? 0 : 6 }}>
      <Rotulo>{comHoras ? tr('Plataformas e horas') : tr('Plataformas')}</Rotulo>
      {!valor.length ? (
        <Pressable
          role="button"
          aria-label={tr('Adicionar plataforma')}
          onPress={() => setLista('nova')}
          style={{ minHeight: 64, borderWidth: borda.largura, borderStyle: 'dashed', borderColor: cores.borda, borderRadius: borda.raio, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 32, color: cores.texto }}>+</Text>
        </Pressable>
      ) : comHoras ? (
        <View style={{ gap: 8 }}>
          {linhas.map((linha, l) => (
            <View key={l} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              {linha.map((p, c) => bloco(p, l * POR_LINHA + c, linha.length === POR_LINHA))}
              {l === linhas.length - 1 && cabeMais ? mais : null}
            </View>
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {valor.map((p, i) => (
            <View key={chave(p) ?? 'sem'} style={[caixa, { borderRadius: borda.raio, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, maxWidth: '100%' }]}>
              <Pressable
                role="button"
                aria-label={p.name ? tr('Trocar {0}', p.name) : tr('Escolher plataforma')}
                onPress={() => setLista(i)}
                style={{ minHeight: ALVO_TOQUE, justifyContent: 'center', flexShrink: 1 }}
              >
                <EtiquetaPlataforma plataforma={p} />
              </Pressable>
              {fechar(p, i, false)}
            </View>
          ))}
          {cabeMais ? mais : null}
        </View>
      )}
      <ListaPlataformas
        visivel={lista !== null}
        titulo={tr('Plataforma')}
        doJogo={doJogo}
        esconder={valor.map((p) => p.id)}
        umaSo
        onEscolher={escolher}
        onFechar={() => setLista(null)}
      />
    </View>
  );
}

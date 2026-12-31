import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Aviso, Botao, EspacoDoTeclado, Rotulo, Texto, Titulo } from './ui';
import { CampoBusca } from './busca';
import { Opcoes } from './jogos';
import { IconeFechar } from './icons';
import { buscarEmpresas } from '../lib/empresas';
import { FAMILIAS, GENEROS, MOSTRAR, SEM_FILTROS, contagemDosDias, minhasNoCalendario } from '../lib/lancamentos';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

function Marcavel({ rotulo, marcado, onPress }) {
  const { cores, fonts, borda } = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={marcado}
      onPress={onPress}
      style={{ minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: 12, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 10, backgroundColor: marcado ? cores.primario : cores.superficie }}
    >
      <Text style={{ fontFamily: fonts.display, fontSize: 15, color: marcado ? cores.textoNoPrimario : cores.texto }}>{rotulo}</Text>
    </Pressable>
  );
}

const alternar = (lista, v) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

function EscolhaEmpresa({ valor, onChange }) {
  const { cores, fonts } = useTheme();
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState({ q: '', itens: [], erro: null });
  const q = texto.trim();
  const buscando = q.length >= 2;

  useEffect(() => {
    if (!buscando) return undefined;
    let vale = true;
    const t = setTimeout(async () => {
      const r = await buscarEmpresas(q);
      if (vale) setEstado({ q, itens: r.itens.slice(0, 6), erro: r.erro || null });
    }, 400);
    return () => {
      vale = false;
      clearTimeout(t);
    };
  }, [q, buscando]);

  if (valor) {
    return (
      <View style={{ flexDirection: 'row' }}>
        <Pressable
          role="button"
          aria-label={tr('Tirar {0} do filtro', valor.name)}
          onPress={() => onChange(null)}
          style={{ minHeight: ALVO_TOQUE, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderWidth: 3, borderColor: cores.borda, borderRadius: 10, backgroundColor: cores.primario }}
        >
          <Text style={{ flexShrink: 1, fontFamily: fonts.display, fontSize: 15, color: cores.textoNoPrimario }}>{valor.name}</Text>
          <IconeFechar cor={cores.textoNoPrimario} tamanho={18} />
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ gap: 4 }}>
      <CampoBusca valor={texto} onChange={setTexto} placeholder={tr('Buscar pelo nome')} />
      {!buscando ? null : estado.q !== q ? (
        <ActivityIndicator color={cores.link} style={{ marginTop: 8 }} accessibilityLabel={tr('Buscando')} />
      ) : estado.erro ? (
        <Aviso>{estado.erro}</Aviso>
      ) : !estado.itens.length ? (
        <Texto suave>{tr('Nenhuma desenvolvedora encontrada para “{0}”.', q)}</Texto>
      ) : (
        estado.itens.map((e) => (
          <Pressable
            key={e.id}
            role="button"
            onPress={() => {
              onChange({ id: e.id, name: e.name });
              setTexto('');
            }}
            style={{ minHeight: ALVO_TOQUE, justifyContent: 'center', borderBottomWidth: 2, borderColor: cores.divisor }}
          >
            <Text style={{ fontFamily: fonts.corpoForte, fontSize: 16, color: cores.texto }}>{e.name}</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

function Conteudo({ inicial, periodo, minhas, onAplicar, onFechar }) {
  const { cores, borda } = useTheme();
  const margens = useSafeAreaInsets();
  const [f, setF] = useState(inicial);
  const [total, setTotal] = useState(null);
  const mudar = (campos) => setF((atual) => ({ ...atual, ...campos }));
  const temMinhas = minhasNoCalendario(minhas).length > 0;

  // Quantos jogos do período aberto passam no filtro
  useEffect(() => {
    let vale = true;
    setTotal(null);
    const t = setTimeout(async () => {
      const r = await contagemDosDias(periodo, f, minhas);
      if (vale && !r.erro) setTotal(r.dias.reduce((s, d) => s + d.games, 0));
    }, 250);
    return () => {
      vale = false;
      clearTimeout(t);
    };
  }, [f, periodo, minhas]);

  return (
    <EspacoDoTeclado style={{ backgroundColor: cores.fundo, paddingTop: margens.top }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Titulo nivel={2} style={{ flex: 1 }}>{tr('Filtros')}</Titulo>
          <Pressable role="button" aria-label={tr('Fechar')} onPress={onFechar} style={{ width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' }}>
            <IconeFechar cor={cores.texto} tamanho={24} />
          </Pressable>
        </View>

        <Rotulo>{tr('Mostrar')}</Rotulo>
        <Opcoes rotulo={tr('Mostrar')} colunas={3} apertado opcoes={MOSTRAR} valor={f.mostrar} onChange={(mostrar) => mudar({ mostrar })} />

        <Rotulo style={{ marginTop: 6 }}>{tr('Plataforma')}</Rotulo>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {temMinhas ? (
            <Marcavel
              rotulo={tr('Minhas plataformas')}
              marcado={f.plataformas.includes('minhas')}
              onPress={() => mudar({ plataformas: f.plataformas.includes('minhas') ? [] : ['minhas'] })}
            />
          ) : null}
          {FAMILIAS.map((p) => (
            <Marcavel
              key={p.valor}
              rotulo={p.rotulo}
              marcado={f.plataformas.includes(p.valor)}
              onPress={() => mudar({ plataformas: alternar(f.plataformas.filter((x) => x !== 'minhas'), p.valor) })}
            />
          ))}
        </View>

        <Rotulo style={{ marginTop: 6 }}>{tr('Gênero')}</Rotulo>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {GENEROS.map((g) => (
            <Marcavel key={g.valor} rotulo={g.rotulo} marcado={f.generos.includes(g.valor)} onPress={() => mudar({ generos: alternar(f.generos, g.valor) })} />
          ))}
        </View>

        <Rotulo style={{ marginTop: 6 }}>{tr('Desenvolvedora ou publicadora')}</Rotulo>
        <EscolhaEmpresa valor={f.empresa} onChange={(empresa) => mudar({ empresa })} />

        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: ALVO_TOQUE, marginTop: 6 }}>
          <Texto style={{ flex: 1 }}>{tr('Incluir DLCs')}</Texto>
          <Switch
            value={f.dlc}
            onValueChange={(dlc) => mudar({ dlc })}
            accessibilityLabel={tr('Incluir DLCs')}
            trackColor={{ false: cores.divisor, true: cores.primario }}
            thumbColor={cores.superficie}
          />
        </View>
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 12, padding: 16, paddingBottom: 16 + margens.bottom, borderTopWidth: borda.largura, borderColor: cores.borda, backgroundColor: cores.superficie }}>
        <Botao titulo={tr('Limpar')} onPress={() => setF(SEM_FILTROS)} />
        <Botao
          titulo={total === null ? tr('Ver jogos') : total === 1 ? tr('Ver 1 jogo') : tr('Ver {0} jogos', total)}
          variante="destaque"
          onPress={() => onAplicar(f)}
          style={{ flex: 1 }}
        />
      </View>
    </EspacoDoTeclado>
  );
}

/** Filtros do calendário, em tela cheia. Só valem quando a pessoa toca em "Ver jogos". */
export function FiltrosCalendario({ visivel, filtros, periodo, minhas, onAplicar, onFechar }) {
  return (
    <Modal visible={visivel} animationType="slide" onRequestClose={onFechar} statusBarTranslucent navigationBarTranslucent>
      {visivel ? <Conteudo inicial={filtros} periodo={periodo} minhas={minhas} onAplicar={onAplicar} onFechar={onFechar} /> : null}
    </Modal>
  );
}

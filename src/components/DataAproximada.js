import { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { Botao, LinkTexto, Rotulo, Titulo } from './ui';
import { NOMES_MESES } from '../lib/registros';
import { ALVO_TOQUE, sombra, useTheme } from '../theme';

const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const NOMES_DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ALTURA_ANO = ALVO_TOQUE + 8;
const dois = (n) => String(n).padStart(2, '0');

function Quadrado({ rotulo, marcado, onPress, descricao, largura, desativado }) {
  const { cores, fonts, borda } = useTheme();
  return (
    <Pressable
      role="button"
      aria-label={descricao || rotulo}
      aria-disabled={desativado}
      aria-selected={marcado}
      disabled={desativado}
      onPress={onPress}
      style={[
        {
          minHeight: ALVO_TOQUE,
          width: largura,
          borderWidth: borda.largura,
          borderColor: cores.borda,
          borderRadius: 10,
          backgroundColor: marcado ? cores.primario : cores.superficie,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: desativado ? 0.35 : 1,
        },
        marcado ? sombra(cores, 2) : null,
      ]}
    >
      <Text style={{ fontFamily: fonts.monoMedia, fontSize: 15, color: marcado ? cores.textoNoPrimario : cores.texto }}>{rotulo}</Text>
    </Pressable>
  );
}

/**
 * Pop-up da data de término, em três passos: ano, mês e dia.
 * Dá para parar em qualquer passo: só o ano, mês e ano, ou a data completa.
 * valor: { ano, mes, dia } atual (para marcar). onEscolher recebe o novo valor;
 * { ano: null } significa "usar a data de hoje".
 */
export function SeletorDataTermino({ visivel, valor, anoMinimo, onEscolher, onFechar }) {
  const { cores, fonts, borda } = useTheme();
  const [passo, setPasso] = useState(1);
  const [ano, setAno] = useState(null);
  const [mes, setMes] = useState(null);

  const hoje = new Date();
  const anoAtual = hoje.getFullYear();
  const primeiro = Math.max(1970, Math.min(anoMinimo || 1980, anoAtual));
  const anos = Array.from({ length: anoAtual - primeiro + 1 }, (_, i) => anoAtual - i);

  // Sempre começa no ano, com o que já estava escolhido marcado
  useEffect(() => {
    if (visivel) {
      setPasso(1);
      setAno(valor?.ano || null);
      setMes(valor?.mes || null);
    }
  }, [visivel, valor?.ano, valor?.mes]);

  const futuroMes = (m) => ano === anoAtual && m > hoje.getMonth() + 1;
  const futuroDia = (d) => ano === anoAtual && mes === hoje.getMonth() + 1 && d > hoje.getDate();
  const diasNoMes = ano && mes ? new Date(ano, mes, 0).getDate() : 0;
  const primeiroDiaSemana = ano && mes ? new Date(ano, mes - 1, 1).getDay() : 0;
  const celulas = [...Array(primeiroDiaSemana).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => i + 1)];
  const indiceAno = Math.max(0, anos.indexOf(valor?.ano));

  function escolherAno(a) {
    setAno(a);
    if (mes && a === anoAtual && mes > hoje.getMonth() + 1) setMes(null);
    setPasso(2);
  }

  function escolherMes(m) {
    setMes(m);
    setPasso(3);
  }

  const titulos = {
    1: 'Em que ano você zerou?',
    2: `Em que mês de ${ano}?`,
    3: `Que dia de ${mes ? MESES_LONGOS[mes - 1] : ''} de ${ano}?`,
  };

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={onFechar}>
      <View style={{ flex: 1, backgroundColor: cores.fundoMenu, justifyContent: 'center', padding: 20 }}>
        <View
          role="dialog"
          aria-label="Data em que você zerou"
          style={[
            {
              backgroundColor: cores.fundo,
              borderWidth: borda.largura,
              borderColor: cores.borda,
              borderRadius: borda.raioCartao,
              padding: 18,
              gap: 14,
              maxHeight: '85%',
            },
            sombra(cores, 4),
          ]}
        >
          <View style={{ gap: 4 }}>
            <Rotulo>{`Passo ${passo} de 3`}</Rotulo>
            <Titulo nivel={2}>{titulos[passo]}</Titulo>
            {passo > 1 ? (
              <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>Não lembra? Pode parar aqui.</Text>
            ) : null}
          </View>

          {passo === 1 ? (
            <FlatList
              data={anos}
              keyExtractor={(a) => String(a)}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 8 }}
              initialScrollIndex={valor?.ano ? indiceAno : 0}
              getItemLayout={(_, i) => ({ length: ALTURA_ANO, offset: ALTURA_ANO * i, index: i })}
              renderItem={({ item }) => (
                <Quadrado rotulo={String(item)} marcado={ano === item} onPress={() => escolherAno(item)} />
              )}
            />
          ) : null}

          {passo === 2 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {NOMES_MESES.map((nome, i) => (
                <View key={nome} style={{ width: '22%', flexGrow: 1 }}>
                  <Quadrado
                    rotulo={nome}
                    descricao={MESES_LONGOS[i]}
                    marcado={mes === i + 1}
                    desativado={futuroMes(i + 1)}
                    onPress={() => escolherMes(i + 1)}
                  />
                </View>
              ))}
            </View>
          ) : null}

          {passo === 3 ? (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row' }}>
                {DIAS_SEMANA.map((d, i) => (
                  <Text
                    key={i}
                    accessible={false}
                    style={{ flex: 1, textAlign: 'center', fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}
                  >
                    {d}
                  </Text>
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 }}>
                {celulas.map((d, i) => (
                  <View key={i} style={{ width: `${100 / 7}%`, alignItems: 'center' }}>
                    {d ? (
                      <Quadrado
                        rotulo={String(d)}
                        largura={ALVO_TOQUE}
                        descricao={`${d} de ${MESES_LONGOS[mes - 1]}, ${NOMES_DIAS_SEMANA[(primeiroDiaSemana + d - 1) % 7]}`}
                        marcado={valor?.ano === ano && valor?.mes === mes && valor?.dia === d}
                        desativado={futuroDia(d)}
                        onPress={() => onEscolher({ ano, mes, dia: d })}
                      />
                    ) : null}
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {passo === 2 ? <Botao titulo={`Só o ano (${ano})`} onPress={() => onEscolher({ ano, mes: null, dia: null })} /> : null}
          {passo === 3 ? (
            <Botao titulo={`Só ${NOMES_MESES[mes - 1]} de ${ano}`} onPress={() => onEscolher({ ano, mes, dia: null })} />
          ) : null}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            {passo === 1 ? (
              <LinkTexto titulo="Usar a data de hoje" onPress={() => onEscolher({ ano: null, mes: null, dia: null })} />
            ) : (
              <LinkTexto titulo="Voltar" onPress={() => setPasso(passo - 1)} />
            )}
            <LinkTexto titulo="Cancelar" onPress={onFechar} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** { ano, mes, dia } → { data: 'AAAA-MM-DD', precisao } para salvar. */
export function paraData(v) {
  if (!v?.ano) return { data: null, precisao: 'day' };
  if (!v.mes) return { data: `${v.ano}-01-01`, precisao: 'year' };
  if (!v.dia) return { data: `${v.ano}-${dois(v.mes)}-01`, precisao: 'month' };
  return { data: `${v.ano}-${dois(v.mes)}-${dois(v.dia)}`, precisao: 'day' };
}

/** 'AAAA-MM-DD' + precisão → { ano, mes, dia } para o seletor. */
export function deData(iso, precisao = 'day') {
  if (!iso) return { ano: null, mes: null, dia: null };
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return { ano: a, mes: precisao === 'year' ? null : m, dia: precisao === 'day' ? d : null };
}

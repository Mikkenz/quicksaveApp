import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { Aviso, Botao, Campo, Rotulo } from './ui';
import { Capa, Opcoes } from './jogos';
import { CampoDescricao } from './CamposComunidade';
import { SeletorJogos } from './SeletorJogos';
import { useAuth } from '../lib/auth';
import { MAX_JOGOS_LISTA, salvarLista, visibilidadesDaLista } from '../lib/listas';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

function BotaoLinha({ texto, rotulo, onPress, parado }) {
  const { cores, fonts } = useTheme();
  return (
    <Pressable
      role="button"
      aria-label={rotulo}
      aria-disabled={!!parado}
      disabled={parado}
      onPress={onPress}
      style={{ width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontFamily: fonts.display, fontSize: 20, color: parado ? cores.divisor : cores.texto }}>{texto}</Text>
    </Pressable>
  );
}

/** Formulário da lista, nova ou já criada. inicial: { id, name, description, visibility, numbered, items }. */
export function EditorLista({ inicial, aoSalvar }) {
  const { menorDeIdade } = useAuth();
  const { cores, fonts, borda } = useTheme();
  const [nome, setNome] = useState(inicial?.name || '');
  const [descricao, setDescricao] = useState(inicial?.description || '');
  const [visibilidade, setVisibilidade] = useState(inicial?.visibility || 'friends');
  const [numerada, setNumerada] = useState(!!inicial?.numbered);
  const [jogos, setJogos] = useState(inicial?.items || []);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);

  function mover(i, passo) {
    const nova = [...jogos];
    [nova[i], nova[i + passo]] = [nova[i + passo], nova[i]];
    setJogos(nova);
  }

  async function salvar() {
    setErro(null);
    if (!nome.trim()) return setErro(tr('Dê um nome para a lista.'));
    setSalvando(true);
    const r = await salvarLista(inicial?.id, { nome: nome.trim(), descricao: descricao.trim(), visibilidade, numerada, jogos });
    setSalvando(false);
    if (r.erro) return setErro(r.erro);
    aoSalvar(r.dados);
  }

  return (
    <>
      <Campo rotulo={tr('Nome')} value={nome} onChangeText={setNome} maxLength={60} />
      <CampoDescricao rotulo={tr('Descrição (opcional)')} value={descricao} onChangeText={setDescricao} />
      <View style={{ gap: 8 }}>
        <Rotulo>{tr('Quem pode ver')}</Rotulo>
        <Opcoes rotulo={tr('Quem pode ver')} opcoes={visibilidadesDaLista(menorDeIdade)} valor={visibilidade} onChange={setVisibilidade} colunas={menorDeIdade ? 2 : 3} />
      </View>
      <Pressable
        role="switch"
        aria-checked={numerada}
        aria-label={tr('Numerar os jogos')}
        onPress={() => setNumerada(!numerada)}
        style={{ minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 12, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 10, backgroundColor: cores.superficie }}
      >
        <Text style={{ flex: 1, fontFamily: fonts.displayMedia, fontSize: 15, color: cores.texto }}>{tr('Numerar os jogos')}</Text>
        {/* O toque é da linha inteira: sem isto, na web ele contaria duas vezes */}
        <View style={{ pointerEvents: 'none' }}>
          <Switch value={numerada} accessible={false} trackColor={{ false: cores.divisor, true: cores.primario }} thumbColor={cores.fundo} activeThumbColor={cores.fundo} />
        </View>
      </Pressable>

      <View style={{ gap: 8 }}>
        <SeletorJogos rotulo={tr('Jogos ({0})', jogos.length)} valor={jogos} onChange={setJogos} maximo={MAX_JOGOS_LISTA} placeholder={tr('Buscar jogos')} acao={tr('Adicionar')} soBusca />
        {jogos.map((j, i) => (
          <View key={j.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, borderBottomWidth: 2, borderColor: cores.divisor }}>
            {numerada ? <Text style={{ minWidth: 20, fontFamily: fonts.monoMedia, fontSize: 13, color: cores.textoSuave }}>{i + 1}</Text> : null}
            <Capa imageId={j.cover} nome={j.name} largura={32} tamanho="t_cover_small" />
            <Text style={{ flex: 1, fontFamily: fonts.display, fontSize: 14, lineHeight: 18, color: cores.texto }} numberOfLines={2}>{j.name}</Text>
            <View style={{ flexDirection: 'row' }}>
              <BotaoLinha texto="↑" rotulo={tr('Subir {0}', j.name)} onPress={() => mover(i, -1)} parado={i === 0} />
              <BotaoLinha texto="↓" rotulo={tr('Descer {0}', j.name)} onPress={() => mover(i, 1)} parado={i === jogos.length - 1} />
              <BotaoLinha texto="×" rotulo={tr('Tirar {0}', j.name)} onPress={() => setJogos(jogos.filter((x) => x.id !== j.id))} />
            </View>
          </View>
        ))}
      </View>

      <Aviso>{erro}</Aviso>
      <Botao titulo={tr('Salvar lista')} variante="destaque" onPress={salvar} carregando={salvando} />
    </>
  );
}

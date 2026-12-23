import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Campo, Rotulo, Tela, Texto } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { Opcoes } from '../../components/jogos';
import { SeletorJogos } from '../../components/SeletorJogos';
import { ListaMencoes, useMencoes } from '../../components/Mencoes';
import { MarcarSpoiler } from '../../components/Spoiler';
import { TIPOS_TOPICO, criarTopico, editarTopico, topico } from '../../lib/comunidades';
import { useTheme } from '../../theme';
import { tr } from '../../lib/idioma';

// Novo tópico (?comunidade=<id>&nome=<nome>) ou edição (?editar=<id do tópico>)
export default function NovoTopico() {
  const { comunidade: comunidadeId, nome: nomeComunidade, editar } = useLocalSearchParams();
  const { cores, fonts, borda } = useTheme();
  const [tipo, setTipo] = useState('discussao');
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [jogos, setJogos] = useState([]);
  const [spoiler, setSpoiler] = useState(false);
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [comunidadeDoTopico, setComunidadeDoTopico] = useState(null); // na edição, vem do próprio tópico
  const mencoes = useMencoes({ texto, setTexto, comunidadeId: comunidadeId || comunidadeDoTopico, topicoId: editar ? Number(editar) : null });

  useEffect(() => {
    if (!editar) return;
    topico(Number(editar)).then((t) => {
      if (!t) return;
      setComunidadeDoTopico(t.community_id);
      setTipo(t.kind);
      setTitulo(t.title);
      setTexto(t.body || '');
      setJogos(t.games || []);
      setSpoiler(Boolean(t.has_spoilers));
    });
  }, [editar]);

  async function publicar() {
    setErro(null);
    if (titulo.trim().length < 3) return setErro(tr('O título precisa ter pelo menos 3 letras.'));
    if (tipo === 'indicacao' && jogos.length === 0) return setErro(tr('Numa indicação, anexe pelo menos um jogo.'));
    setSalvando(true);
    const ids = jogos.map((j) => j.id);
    const r = editar
      ? await editarTopico(Number(editar), tipo, titulo.trim(), texto.trim(), ids, spoiler)
      : await criarTopico(comunidadeId, tipo, titulo.trim(), texto.trim(), ids, spoiler);
    setSalvando(false);
    if (r.erro) return setErro(r.erro);
    if (editar) router.back();
    else router.replace(`/topico/${r.dados}`);
  }

  return (
    <Tela rodape fixo={<ListaMencoes mencoes={mencoes} style={{ marginHorizontal: 12, marginBottom: 8 }} />}>
      <Cabecalho titulo={editar ? tr('Editar tópico') : tr('Novo tópico')} />
      {nomeComunidade ? <Texto suave style={{ fontSize: 15 }}>{tr('em {0}', nomeComunidade)}</Texto> : null}

      <View style={{ gap: 8 }}>
        <Rotulo>{tr('Tipo')}</Rotulo>
        <Opcoes rotulo={tr('Tipo do tópico')} opcoes={TIPOS_TOPICO} valor={tipo} onChange={setTipo} colunas={3} />
      </View>
      <Campo rotulo={tr('Título')} value={titulo} onChangeText={setTitulo} maxLength={120} dica={`${titulo.length}/120`} />
      <View style={{ gap: 6 }}>
        <Rotulo>{tr('Texto')}</Rotulo>
        <TextInput
          {...mencoes.campo}
          aria-label={tr('Texto do tópico')}
          value={texto}
          onChangeText={setTexto}
          maxLength={5000}
          multiline
          placeholder={tipo === 'indicacao' ? tr('Por que você indica? Para quem?') : tipo === 'pergunta' ? tr('Explique sua dúvida') : tr('Sobre o que vamos conversar?')}
          placeholderTextColor={cores.textoSuave}
          style={{ minHeight: 150, textAlignVertical: 'top', borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 12, backgroundColor: cores.superficie, padding: 12, fontFamily: fonts.corpo, fontSize: 16, color: cores.texto }}
        />
        <Texto suave style={{ fontSize: 13 }}>{texto.length}/5000</Texto>
        <MarcarSpoiler valor={spoiler} onChange={setSpoiler} />
      </View>
      <SeletorJogos valor={jogos} onChange={setJogos} maximo={5} />
      <Aviso>{erro}</Aviso>
      <Botao titulo={editar ? tr('Salvar') : tr('Publicar')} variante="destaque" onPress={publicar} carregando={salvando} />
    </Tela>
  );
}

import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Campo, Rotulo, Tela, Texto } from '../../../components/ui';
import { Cabecalho } from '../../../components/Cabecalho';
import { BotaoPequeno, LinhaPessoa } from '../../../components/social';
import { CampoDescricao, CampoJogo } from '../../../components/CamposComunidade';
import { CampoGenero } from '../../../components/Generos';
import { EditorRegras } from '../../../components/Regras';
import { useAuth } from '../../../lib/auth';
import {
  apagarComunidade,
  banidosDaComunidade,
  banir,
  comunidade,
  definirModerador,
  desbanir,
  editarComunidade,
  membrosDaComunidade,
  regrasDoTexto,
  textoDasRegras,
} from '../../../lib/comunidades';
import { useTheme } from '../../../theme';
import { tr } from '../../../lib/idioma';

const PAPEL = { owner: 'dono', mod: 'moderador', member: 'membro' };

export default function GerenciarComunidade() {
  const { slug } = useLocalSearchParams();
  const { sessao } = useAuth();
  const userId = sessao?.user?.id;
  const { cores } = useTheme();
  const [c, setC] = useState(undefined);
  const [membros, setMembros] = useState([]);
  const [banidos, setBanidos] = useState([]);
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [genero, setGenero] = useState('geral');
  const [jogo, setJogo] = useState(null);
  const [regras, setRegras] = useState([]);
  const [confirmar, setConfirmar] = useState(null);
  const [erro, setErro] = useState(null);
  const [ok, setOk] = useState(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const com = await comunidade(String(slug || ''));
    setC(com);
    if (!com) return;
    setNome(com.name);
    setDescricao(com.description || '');
    setGenero(com.genre || 'geral');
    setJogo(com.game || null);
    setRegras(regrasDoTexto(com.rules));
    const [m, b] = await Promise.all([membrosDaComunidade(com.id), banidosDaComunidade(com.id)]);
    setMembros(m);
    setBanidos(b);
  }, [slug]);

  useFocusEffect(
    useCallback(() => {
      carregar();
    }, [carregar])
  );

  async function acao(promessa, mensagem) {
    setErro(null);
    setOk(null);
    setConfirmar(null);
    const r = await promessa;
    if (r.erro) return setErro(r.erro);
    if (mensagem) setOk(mensagem);
    carregar();
  }

  function confirmarOu(chave, fn) {
    if (confirmar !== chave) return setConfirmar(chave);
    fn();
  }

  async function salvar() {
    if (nome.trim().length < 3) return setErro(tr('O nome precisa ter pelo menos 3 letras.'));
    setSalvando(true);
    await acao(editarComunidade(c.id, nome.trim(), descricao.trim(), textoDasRegras(regras), genero, jogo?.id), tr('Informações salvas.'));
    setSalvando(false);
  }

  if (c === undefined) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Gerenciar')} />
        <ActivityIndicator color={cores.link} />
      </Tela>
    );
  }
  if (!c || !c.can_moderate) {
    return (
      <Tela>
        <Cabecalho titulo={tr('Gerenciar')} />
        <Texto suave>{tr('Só quem modera a comunidade pode ver esta tela.')}</Texto>
      </Tela>
    );
  }

  const dono = c.my_role === 'owner';

  return (
    <Tela>
      <Cabecalho titulo={tr('Gerenciar')} />
      <Texto suave style={{ fontSize: 15 }}>{c.name}</Texto>
      <Aviso>{erro}</Aviso>
      <Aviso tipo="sucesso">{ok}</Aviso>

      {dono ? (
        <View style={{ gap: 12 }}>
          <Rotulo>{tr('Informações')}</Rotulo>
          <CampoGenero valor={genero} onChange={setGenero} />
          <CampoJogo valor={jogo} onChange={setJogo} />
          <Campo rotulo={tr('Nome')} value={nome} onChangeText={setNome} maxLength={50} />
          <CampoDescricao rotulo={tr('Descrição')} value={descricao} onChangeText={setDescricao} />
          <View style={{ gap: 8 }}>
            <Rotulo>{tr('Regras')}</Rotulo>
            <EditorRegras valor={regras} onChange={setRegras} />
          </View>
          <Botao titulo={tr('Salvar informações')} variante="primario" onPress={salvar} carregando={salvando} />
        </View>
      ) : null}

      <View style={{ gap: 4 }}>
        <Rotulo>{tr('Membros ({0})', membros.length)}</Rotulo>
        {membros.map((m) => {
          const eu = m.user_id === userId;
          const podeBanir = !eu && m.role !== 'owner' && (m.role !== 'mod' || dono);
          return (
            <LinhaPessoa key={m.user_id} pessoa={{ ...m, id: m.user_id }} subtitulo={`@${m.username} · ${PAPEL[m.role]}`}>
              <View style={{ gap: 4, alignItems: 'flex-end' }}>
                {dono && !eu ? (
                  <BotaoPequeno
                    titulo={m.role === 'mod' ? tr('Tirar moderação') : tr('Tornar moderador')}
                    onPress={() => acao(definirModerador(c.id, m.user_id, m.role !== 'mod'))}
                  />
                ) : null}
                {podeBanir ? (
                  <BotaoPequeno
                    titulo={confirmar === `banir-${m.user_id}` ? tr('Confirmar banimento') : tr('Banir')}
                    variante={confirmar === `banir-${m.user_id}` ? 'destaque' : 'neutro'}
                    accessibilityLabel={tr('Banir @{0}', m.username)}
                    onPress={() => confirmarOu(`banir-${m.user_id}`, () => acao(banir(c.id, m.user_id), tr('@{0} foi banido.', m.username)))}
                  />
                ) : null}
              </View>
            </LinhaPessoa>
          );
        })}
      </View>

      {banidos.length ? (
        <View style={{ gap: 4 }}>
          <Rotulo>{tr('Banidos')}</Rotulo>
          {banidos.map((b) => (
            <LinhaPessoa key={b.user_id} pessoa={{ id: b.user_id, username: b.username }} aoTocar={() => {}}>
              <BotaoPequeno titulo={tr('Desbanir')} accessibilityLabel={tr('Desbanir @{0}', b.username)} onPress={() => acao(desbanir(c.id, b.user_id))} />
            </LinhaPessoa>
          ))}
        </View>
      ) : null}

      {dono ? (
        <View style={{ gap: 8, marginTop: 12 }}>
          <Rotulo>{tr('Zona de perigo')}</Rotulo>
          <Botao
            titulo={confirmar === 'apagar' ? tr('Toque de novo para apagar tudo') : tr('Apagar comunidade')}
            variante="destaque"
            onPress={() =>
              confirmarOu('apagar', async () => {
                const r = await apagarComunidade(c.id);
                if (r.erro) return setErro(r.erro);
                router.replace('/comunidades');
              })
            }
          />
          <Texto suave style={{ fontSize: 14 }}>{tr('Apaga a comunidade com todos os tópicos e respostas. Não dá para desfazer.')}</Texto>
        </View>
      ) : null}
    </Tela>
  );
}

import { useCallback, useState } from 'react';
import { Linking, Pressable, Switch, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Aviso, Botao, Rotulo } from './ui';
import { useAuth } from '../lib/auth';
import { PUSH_DISPONIVEL, TIPOS_AVISO, ativarPush, minhasPrefs, salvarPrefs, statusPermissao } from '../lib/notificacoes';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

/** Uma linha com interruptor. A linha toda é tocável. */
function LinhaAviso({ rotulo, ligado, onMudar }) {
  const { cores, fonts, borda } = useTheme();
  return (
    <Pressable
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      onPress={() => onMudar(!ligado)}
      style={{
        minHeight: ALVO_TOQUE,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        paddingHorizontal: 12,
        borderWidth: borda.largura,
        borderColor: cores.borda,
        borderRadius: 10,
        backgroundColor: cores.superficie,
      }}
    >
      <Text style={{ flex: 1, fontFamily: fonts.displayMedia, fontSize: 15, color: cores.texto }}>{rotulo}</Text>
      <Switch
        value={ligado}
        onValueChange={onMudar}
        accessible={false}
        trackColor={{ false: cores.divisor, true: cores.primario }}
        thumbColor={cores.fundo}
      />
    </Pressable>
  );
}

/** Minha conta → Notificações (só no app Android). */
export function PreferenciasNotificacoes() {
  const { sessao } = useAuth();
  const userId = sessao?.user?.id;
  const [permissao, setPermissao] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [ligando, setLigando] = useState(false);
  const [erro, setErro] = useState(null);

  // Ao voltar das configurações do celular, a permissão pode ter mudado
  useFocusEffect(
    useCallback(() => {
      if (!PUSH_DISPONIVEL || !userId) return undefined;
      let ativo = true;
      Promise.all([statusPermissao(), minhasPrefs(userId)]).then(([p, pr]) => {
        if (!ativo) return;
        setPermissao(p);
        setPrefs(pr);
      });
      return () => {
        ativo = false;
      };
    }, [userId])
  );

  if (!PUSH_DISPONIVEL || !prefs || !permissao) return null;

  async function ligar() {
    setErro(null);
    setLigando(true);
    const r = await ativarPush({ pedir: true });
    setLigando(false);
    setPermissao(await statusPermissao());
    if (r.erro === 'falhou') setErro(tr('Não foi possível ligar agora. Tente de novo.'));
    salvarPrefs(userId, { prompt_answered_at: prefs.prompt_answered_at || new Date().toISOString() });
  }

  async function mudar(chave, valor) {
    setErro(null);
    setPrefs((p) => ({ ...p, [chave]: valor }));
    const r = await salvarPrefs(userId, { [chave]: valor });
    if (r.erro) {
      setPrefs((p) => ({ ...p, [chave]: !valor }));
      setErro(r.erro);
    }
  }

  const ligadas = permissao.status === 'granted';

  return (
    <View style={{ gap: 8 }}>
      <Rotulo>{tr('Notificações')}</Rotulo>
      {ligadas ? null : permissao.podePedir ? (
        <Botao titulo={tr('Ligar notificações')} variante="destaque" onPress={ligar} carregando={ligando} />
      ) : (
        <Botao titulo={tr('Abrir configurações do celular')} variante="destaque" onPress={() => Linking.openSettings()} />
      )}
      <View style={{ gap: 6, opacity: ligadas ? 1 : 0.5 }}>
        {TIPOS_AVISO.map((t) => (
          <LinhaAviso key={t.chave} rotulo={t.rotulo} ligado={Boolean(prefs[t.chave])} onMudar={(v) => mudar(t.chave, v)} />
        ))}
      </View>
      <Aviso>{erro}</Aviso>
    </View>
  );
}

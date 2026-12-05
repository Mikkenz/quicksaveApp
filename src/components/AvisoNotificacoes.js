import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Botao, Cartao, Texto, Titulo } from './ui';
import { useAuth } from '../lib/auth';
import { PUSH_DISPONIVEL, ativarPush, minhasPrefs, salvarPrefs, statusPermissao } from '../lib/notificacoes';

/**
 * "Quer ser avisado?" na tela Início, uma vez só. O pedido do Android só aparece
 * depois do toque em "Ligar notificações"; quem dispensa pode ligar depois em Minha conta.
 */
export function AvisoNotificacoes() {
  const { sessao } = useAuth();
  const userId = sessao?.user?.id;
  const [mostrar, setMostrar] = useState(false);
  const [ligando, setLigando] = useState(false);

  useEffect(() => {
    if (!PUSH_DISPONIVEL || !userId) return undefined;
    let ativo = true;
    Promise.all([statusPermissao(), minhasPrefs(userId)]).then(([p, prefs]) => {
      if (ativo) setMostrar(p.status !== 'granted' && p.podePedir && !prefs.prompt_answered_at);
    });
    return () => {
      ativo = false;
    };
  }, [userId]);

  if (!mostrar) return null;

  async function responder(ligar) {
    if (ligar) {
      setLigando(true);
      await ativarPush({ pedir: true });
      setLigando(false);
    }
    setMostrar(false);
    salvarPrefs(userId, { prompt_answered_at: new Date().toISOString() });
  }

  return (
    <Cartao style={{ gap: 10 }}>
      <Titulo nivel={2}>Quer ser avisado?</Titulo>
      <Texto style={{ fontSize: 15 }}>Pedidos de amizade, comentários e o seu Rewind chegam no celular.</Texto>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Botao titulo="Ligar notificações" variante="destaque" onPress={() => responder(true)} carregando={ligando} />
        </View>
        <View style={{ flex: 1 }}>
          <Botao titulo="Agora não" onPress={() => responder(false)} desabilitado={ligando} />
        </View>
      </View>
    </Cartao>
  );
}

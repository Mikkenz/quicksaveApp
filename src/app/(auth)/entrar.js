import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Aviso, Botao, Campo, LinkTexto, Tela } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { BotaoPequeno } from '../../components/social';
import { reenviarConfirmacao } from '../../lib/conta';
import { supabase } from '../../lib/supabase';
import { erroEmail } from '../../lib/validacao';
import { tr } from '../../lib/idioma';

export default function Entrar() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [naoConfirmado, setNaoConfirmado] = useState(false);
  const [reenvio, setReenvio] = useState(null);

  async function entrar() {
    setErro(null);
    if (erroEmail(email) || !senha) {
      setErro(tr('Preencha e-mail e senha.'));
      return;
    }
    setReenvio(null);
    setCarregando(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
    setCarregando(false);
    setNaoConfirmado(error?.code === 'email_not_confirmed');
    if (error) {
      if (error.code === 'email_not_confirmed') setErro(tr('Confirme seu e-mail pelo link que enviamos antes de entrar.'));
      else if (error.code === 'invalid_credentials') setErro(tr('E-mail ou senha incorretos.'));
      else setErro(tr('Não foi possível entrar agora. Tente de novo.'));
    }
    // Com sucesso, a navegação troca de tela sozinha (Stack.Protected no _layout)
  }

  async function reenviar() {
    setReenvio({ enviando: true });
    const r = await reenviarConfirmacao(email);
    setReenvio(r.erro ? { tipo: 'erro', msg: r.erro } : { tipo: 'sucesso', msg: tr('Enviamos de novo. Olhe também a caixa de spam.') });
  }

  return (
    <Tela rodape>
      <Cabecalho titulo={tr('Entrar')} />
      <Campo rotulo={tr('E-mail')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
      <Campo rotulo={tr('Senha')} value={senha} onChangeText={setSenha} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={entrar} />
      <Aviso>{erro}</Aviso>
      {naoConfirmado ? (
        <View style={{ gap: 8, alignItems: 'flex-start' }}>
          <BotaoPequeno titulo={reenvio?.enviando ? tr('Enviando...') : tr('Reenviar e-mail de confirmação')} onPress={reenviar} desabilitado={reenvio?.enviando} />
          {reenvio?.msg ? <Aviso tipo={reenvio.tipo}>{reenvio.msg}</Aviso> : null}
        </View>
      ) : null}
      <View style={{ alignItems: 'flex-start' }}>
        <LinkTexto titulo={tr('Esqueci minha senha')} onPress={() => router.push('/esqueci-senha')} />
      </View>
      <View style={{ flex: 1 }} />
      <Botao titulo={tr('Entrar')} variante="destaque" onPress={entrar} carregando={carregando} />
    </Tela>
  );
}

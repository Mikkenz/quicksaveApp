import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Aviso, Botao, Campo, LinkTexto, Tela, Texto, Titulo } from '../components/ui';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { erroSenha } from '../lib/validacao';
import { tr } from '../lib/idioma';

// Aberta pelo link do e-mail de "Esqueci a senha". O link já cria a sessão; aqui a pessoa escolhe a senha nova.
export default function RedefinirSenha() {
  const { logado, perfilCompleto } = useAuth();
  // Sem perfil completo, "/" (as abas) está bloqueado: vai direto para completar o perfil
  const sair = () => router.replace(logado && !perfilCompleto ? '/completar-perfil' : '/');
  const [temSessao, setTemSessao] = useState(null);
  const [senha, setSenha] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erro, setErro] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    let ativo = true;
    // O link pode demorar um instante para virar sessão
    const conferir = () => supabase.auth.getSession().then(({ data }) => ativo && setTemSessao(Boolean(data.session)));
    conferir();
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      if (ativo && (evento === 'PASSWORD_RECOVERY' || s)) setTemSessao(Boolean(s));
    });
    const t = setTimeout(conferir, 1500);
    return () => {
      ativo = false;
      clearTimeout(t);
      sub.subscription.unsubscribe();
    };
  }, []);

  async function salvar() {
    setErro(null);
    const e = erroSenha(senha);
    if (e) return setErro(e);
    if (senha !== repetir) return setErro(tr('As duas senhas não são iguais.'));
    setSalvando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setSalvando(false);
    if (error) {
      console.warn('redefinir senha:', error.message);
      return setErro(
        error.message?.toLowerCase().includes('different')
          ? tr('A senha nova precisa ser diferente da antiga.')
          : tr('Não foi possível salvar a senha. Peça um link novo em "Esqueci a senha".')
      );
    }
    setPronto(true);
  }

  return (
    <Tela rodape>
      <View style={{ height: 24 }} />
      <Titulo>{tr('Senha nova')}</Titulo>
      {temSessao === false ? (
        <>
          <Texto>{tr('Este link não é válido ou já expirou. Os links valem por pouco tempo e só funcionam uma vez.')}</Texto>
          <Botao titulo={tr('Pedir outro link')} variante="destaque" onPress={() => router.replace('/esqueci-senha')} />
        </>
      ) : pronto ? (
        <>
          <Aviso tipo="sucesso">{tr('Senha alterada. Você já está dentro do app.')}</Aviso>
          <Botao titulo={tr('Continuar')} variante="destaque" onPress={sair} />
        </>
      ) : (
        <>
          <Texto>{tr('Escolha uma senha nova para a sua conta.')}</Texto>
          <Campo rotulo={tr('Senha nova')} value={senha} onChangeText={setSenha} secureTextEntry autoComplete="new-password" />
          <Campo rotulo={tr('Repita a senha')} value={repetir} onChangeText={setRepetir} secureTextEntry autoComplete="new-password" />
          <Aviso>{erro}</Aviso>
          <View style={{ flex: 1 }} />
          <Botao titulo={tr('Salvar senha')} variante="destaque" onPress={salvar} carregando={salvando} desabilitado={!temSessao} />
          <LinkTexto titulo={tr('Voltar ao início')} onPress={sair} />
        </>
      )}
    </Tela>
  );
}

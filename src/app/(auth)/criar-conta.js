import { useState } from 'react';
import { View } from 'react-native';
import { Aviso, Botao, Campo, Rotulo, Tela, Texto } from '../../components/ui';
import { SeletorPlataformas } from '../../components/SeletorPlataformas';
import { Cabecalho } from '../../components/Cabecalho';
import { Caixa, CampoUsuario, CamposIdade, useUsuarioDisponivel } from '../../components/CamposPerfil';
import { LinksTermos } from '../../components/LinksTermos';
import { reenviarConfirmacao } from '../../lib/conta';
import { supabase } from '../../lib/supabase';
import { VERSAO_TERMOS } from '../../lib/termos';
import { IDADE_RESPONSAVEL, erroEmail, erroSenha, idade, lerData } from '../../lib/validacao';
import { idioma, tr } from '../../lib/idioma';

export default function CriarConta() {
  const [nome, setNome] = useState('');
  const [usuario, setUsuario] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [nascimento, setNascimento] = useState('');
  const [responsavel, setResponsavel] = useState('');
  const [plataformas, setPlataformas] = useState([]);
  const [aceite, setAceite] = useState(false);
  const [erros, setErros] = useState({});
  const [erroGeral, setErroGeral] = useState(null);
  const [enviado, setEnviado] = useState(false);
  const [reenvio, setReenvio] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const disponibilidade = useUsuarioDisponivel(usuario);

  async function criar() {
    setErroGeral(null);
    const iso = lerData(nascimento);
    const precisaResponsavel = iso && idade(iso) < IDADE_RESPONSAVEL;
    const e = {
      nome: nome.trim() ? null : tr('Digite seu nome.'),
      email: erroEmail(email),
      senha: erroSenha(senha),
      data: iso ? null : tr('Use o formato DD/MM/AAAA.'),
      responsavel: precisaResponsavel && erroEmail(responsavel) ? tr('Digite o e-mail do responsável.') : null,
    };
    setErros(e);
    if (Object.values(e).some(Boolean)) return;
    if (disponibilidade.status !== 'livre') {
      setErroGeral(
        !usuario
          ? tr('Escolha um @usuário.')
          : disponibilidade.status === 'desconhecido'
            ? tr('Não conseguimos verificar o @usuário agora. Tente de novo em instantes.')
            : disponibilidade.status === 'verificando'
              ? tr('Aguarde a verificação do @usuário.')
              : tr('Escolha um @usuário disponível.')
      );
      return;
    }
    if (!aceite) {
      setErroGeral(tr('Para criar a conta, aceite os termos e a política de privacidade.'));
      return;
    }
    setCarregando(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password: senha,
      options: {
        data: {
          display_name: nome.trim(),
          username: usuario,
          birth_date: iso,
          guardian_email: precisaResponsavel ? responsavel.trim() : null,
          terms_version: VERSAO_TERMOS,
          platforms: plataformas,
          language: idioma,
        },
      },
    });
    setCarregando(false);
    if (error) {
      if (error.code === 'user_already_exists') setErroGeral(tr('Já existe uma conta com esse e-mail. Tente entrar.'));
      else if (error.code === 'weak_password') setErroGeral(tr('Essa senha é fraca. Use uma mais longa e difícil de adivinhar.'));
      else if (error.code === 'over_email_send_rate_limit') setErroGeral(tr('Muitos cadastros agora. Tente de novo em alguns minutos.'));
      else setErroGeral(tr('Não foi possível criar a conta agora. Tente de novo.'));
      return;
    }
    // E-mail que já tem conta: o Supabase responde "sucesso" sem criar nada nem mandar e-mail
    // (para não revelar quem tem conta). Dá para saber porque o usuário volta sem identidades.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setErroGeral(tr('Já existe uma conta com esse e-mail. Tente entrar.'));
      return;
    }
    // Se a confirmação de e-mail estiver ligada, ainda não há sessão
    if (!data.session) setEnviado(true);
  }

  async function reenviar() {
    setReenvio({ enviando: true });
    const r = await reenviarConfirmacao(email);
    setReenvio(r.erro ? { tipo: 'erro', msg: r.erro } : { tipo: 'sucesso', msg: tr('Enviamos de novo. Olhe também a caixa de spam.') });
  }

  if (enviado) {
    return (
      <Tela rodape>
        <Cabecalho titulo={tr('Confirme seu e-mail')} />
        <Texto>
          {tr('Enviamos um link para {0}. Abra o e-mail, toque no link e depois volte aqui para entrar.', email.trim())}
        </Texto>
        {reenvio?.msg ? <Aviso tipo={reenvio.tipo}>{reenvio.msg}</Aviso> : null}
        <View style={{ flex: 1 }} />
        <Botao titulo={tr('Reenviar e-mail')} onPress={reenviar} carregando={reenvio?.enviando} />
      </Tela>
    );
  }

  return (
    <Tela rodape>
      <Cabecalho titulo={tr('Criar conta')} />
      <Campo rotulo={tr('Nome')} value={nome} onChangeText={setNome} autoComplete="name" maxLength={50} erro={erros.nome} />
      <CampoUsuario valor={usuario} onChange={setUsuario} estado={disponibilidade} />
      <Campo rotulo={tr('E-mail')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" erro={erros.email} />
      <Campo rotulo={tr('Senha')} value={senha} onChangeText={setSenha} secureTextEntry autoComplete="new-password" textContentType="newPassword" erro={erros.senha} />
      <CamposIdade
        nascimento={nascimento}
        setNascimento={setNascimento}
        responsavel={responsavel}
        setResponsavel={setResponsavel}
        erroData={erros.data}
        erroResponsavel={erros.responsavel}
      />
      <View style={{ gap: 8 }}>
        <Rotulo>{tr('Em quais plataformas você joga?')}</Rotulo>
        <SeletorPlataformas valor={plataformas} onChange={setPlataformas} rotulo={tr('Em quais plataformas você joga?')} />
      </View>
      <Caixa marcado={aceite} onChange={setAceite}>
        <Texto style={{ fontSize: 15, lineHeight: 21 }}>{tr('Li e aceito os termos de uso e a política de privacidade.')}</Texto>
      </Caixa>
      <LinksTermos />
      <Aviso>{erroGeral}</Aviso>
      <View style={{ flex: 1 }} />
      <Botao titulo={tr('Criar conta')} variante="destaque" onPress={criar} carregando={carregando} />
    </Tela>
  );
}

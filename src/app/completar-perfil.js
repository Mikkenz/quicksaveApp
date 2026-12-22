import { useState } from 'react';
import { View } from 'react-native';
import { Aviso, Botao, LinkTexto, Rotulo, Tela, Texto, Titulo } from '../components/ui';
import { SeletorPlataformas } from '../components/SeletorPlataformas';
import { salvarMinhasPlataformas } from '../lib/plataformas';
import { Caixa, CampoUsuario, CamposIdade, useUsuarioDisponivel } from '../components/CamposPerfil';
import { LinksTermos } from '../components/LinksTermos';
import { useAuth } from '../lib/auth';
import { pedirAutorizacao } from '../lib/conta';
import { supabase } from '../lib/supabase';
import { VERSAO_TERMOS } from '../lib/termos';
import { IDADE_RESPONSAVEL, erroEmail, escreverData, idade, lerData } from '../lib/validacao';
import { tr } from '../lib/idioma';

const MENSAGENS = {
  usuario_invalido: tr('Use de 3 a 20 letras minúsculas, números ou _.'),
  usuario_em_uso: tr('Esse @usuário acabou de ser usado. Escolha outro.'),
  data_invalida: tr('Confira a data de nascimento.'),
  responsavel_obrigatorio: tr('Digite o e-mail do responsável.'),
  termos_obrigatorios: tr('Para continuar, aceite os termos de uso e a política de privacidade.'),
};

export default function CompletarPerfil() {
  const { perfil, privado, sessao, recarregarPerfil, sair } = useAuth();
  const [plataformas, setPlataformas] = useState(perfil?.platforms || []);
  const [usuario, setUsuario] = useState(perfil?.username || '');
  const [nascimento, setNascimento] = useState(escreverData(privado?.birth_date));
  const [responsavel, setResponsavel] = useState(privado?.guardian_email || '');
  const [erros, setErros] = useState({});
  const [erroGeral, setErroGeral] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [aceite, setAceite] = useState(false);
  // Já tinha perfil e só os termos mudaram (criança sem e-mail do responsável ainda precisa preencher)
  const faltaResponsavel = privado?.birth_date && idade(privado.birth_date) < IDADE_RESPONSAVEL && !privado?.guardian_email;
  const soTermos = Boolean(perfil?.username && privado?.birth_date && privado?.terms_version && !faltaResponsavel);
  const disponibilidadeNova = useUsuarioDisponivel(usuario === perfil?.username ? '' : usuario);
  const disponibilidade = usuario && usuario === perfil?.username ? { status: 'livre' } : disponibilidadeNova;
  const primeiroNome = (perfil?.display_name || '').split(' ')[0];

  async function salvar() {
    setErroGeral(null);
    // Só os termos mudaram: vai a data que já está guardada, sem passar pelo texto do campo
    const iso = soTermos ? privado.birth_date : lerData(nascimento);
    const precisaResponsavel = iso && idade(iso) < IDADE_RESPONSAVEL;
    const e = {
      data: iso ? null : tr('Use o formato DD/MM/AAAA.'),
      responsavel: precisaResponsavel && erroEmail(responsavel) ? tr('Digite o e-mail do responsável.') : null,
    };
    setErros(e);
    if (Object.values(e).some(Boolean)) return;
    if (disponibilidade.status !== 'livre') {
      setErroGeral(tr('Escolha um @usuário disponível.'));
      return;
    }
    if (!aceite) {
      setErroGeral(MENSAGENS.termos_obrigatorios);
      return;
    }
    setCarregando(true);
    // As plataformas vão antes: depois do complete_profile o app já troca de tela.
    // Se falhar, a pessoa segue; dá para escolher depois em Editar perfil.
    if (!soTermos && sessao?.user?.id) await salvarMinhasPlataformas(sessao.user.id, plataformas);
    const { error } = await supabase.rpc('complete_profile', {
      p_username: usuario,
      p_birth_date: iso,
      p_guardian_email: precisaResponsavel ? responsavel.trim() : null,
      p_terms_version: VERSAO_TERMOS,
    });
    if (error) {
      setCarregando(false);
      const chave = Object.keys(MENSAGENS).find((k) => error.message?.includes(k));
      setErroGeral(chave ? MENSAGENS[chave] : tr('Não foi possível salvar agora. Tente de novo.'));
      return;
    }
    // Menor de 12: manda o e-mail de autorização ao responsável (se falhar, dá para reenviar depois)
    if (precisaResponsavel && !soTermos) await pedirAutorizacao();
    await recarregarPerfil();
    // Perfil completo: o _layout troca para as abas
  }

  return (
    <Tela rodape>
      <View style={{ height: 24 }} />
      <Titulo>{soTermos ? tr('Atualizamos os termos') : primeiroNome ? tr('Falta pouco, {0}', primeiroNome) : tr('Falta pouco')}</Titulo>
      <Texto>
        {soTermos
          ? tr('Os termos de uso ou a política de privacidade mudaram. Leia e aceite para continuar.')
          : tr('Escolha como vão te encontrar no Quicksave.')}
      </Texto>
      {/* Só os termos mudaram: o @ e a data de nascimento não podem ser trocados aqui */}
      {soTermos ? null : (
        <>
          <CampoUsuario valor={usuario} onChange={setUsuario} estado={disponibilidade} />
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
        </>
      )}
      <Caixa marcado={aceite} onChange={setAceite}>
        <Texto style={{ fontSize: 15, lineHeight: 21 }}>{tr('Li e aceito os termos de uso e a política de privacidade.')}</Texto>
      </Caixa>
      <LinksTermos />
      <Aviso>{erroGeral}</Aviso>
      <View style={{ flex: 1 }} />
      <Botao titulo={tr('Começar')} variante="destaque" onPress={salvar} carregando={carregando} />
      <View style={{ alignItems: 'center' }}>
        <LinkTexto titulo={tr('Sair e usar outra conta')} onPress={sair} />
      </View>
    </Tela>
  );
}

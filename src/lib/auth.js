import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabase';
import { sairDoGoogle } from './google';
import { idioma } from './idioma';
import { desativarPushDesteCelular } from './notificacoes';
import { IDADE_RESPONSAVEL, idade } from './validacao';
import { VERSAO_TERMOS } from './termos';

const AuthContext = createContext(null);

async function buscarPerfil(userId) {
  const [{ data: perfil }, { data: privado }] = await Promise.all([
    supabase.from('profiles').select('id, username, display_name, avatar_url, bio, platforms, role, suspended_at, suspended_reason').eq('id', userId).maybeSingle(),
    supabase.from('profile_private').select('birth_date, guardian_email, guardian_consent_at, terms_version, terms_accepted_at').eq('id', userId).maybeSingle(),
  ]);
  return { perfil, privado };
}

export function AuthProvider({ children }) {
  const [sessao, setSessao] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [privado, setPrivado] = useState(null);
  const [carregando, setCarregando] = useState(true);
  // id do usuário cujo perfil já foi buscado (evita piscar "Completar perfil" logo após o login)
  const [perfilDe, setPerfilDe] = useState(null);

  const carregarPerfil = useCallback(async (s) => {
    if (!s?.user) {
      setPerfil(null);
      setPrivado(null);
      setPerfilDe(null);
      return;
    }
    const r = await buscarPerfil(s.user.id);
    setPerfil(r.perfil);
    setPrivado(r.privado);
    setPerfilDe(s.user.id);
  }, []);

  useEffect(() => {
    let ativo = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!ativo) return;
      setSessao(data.session);
      await carregarPerfil(data.session);
      if (ativo) setCarregando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, s) => {
      setSessao(s);
      // Não usar await dentro do callback (recomendação do Supabase): agenda a busca
      setTimeout(() => carregarPerfil(s), 0);
    });
    return () => {
      ativo = false;
      sub.subscription.unsubscribe();
    };
  }, [carregarPerfil]);

  // Os e-mails (como o de senha nova) saem no idioma do app: fica guardado nos dados do login
  const idiomaEnviadoDe = useRef(null);
  useEffect(() => {
    const user = sessao?.user;
    if (!user || idiomaEnviadoDe.current === user.id) return;
    idiomaEnviadoDe.current = user.id;
    if ((user.user_metadata?.language || 'pt') === idioma) return;
    supabase.auth.updateUser({ data: { language: idioma } }).then(({ error }) => {
      if (error) console.warn('idioma da conta:', error.message);
    });
  }, [sessao]);

  // Criança (menos de 12) sem autorização: na primeira entrada, pede o e-mail ao responsável.
  // No cadastro com e-mail ainda não há sessão, então o pedido só pode sair aqui.
  // A função só envia se nunca enviou para essa conta (o "Reenviar e-mail" continua nas abas).
  const [pedidoFeitoPara, setPedidoFeitoPara] = useState(null);
  useEffect(() => {
    const userId = sessao?.user?.id;
    if (!userId || perfilDe !== userId || pedidoFeitoPara === userId) return;
    const anos = privado?.birth_date ? idade(privado.birth_date) : null;
    const precisa = anos !== null && anos < IDADE_RESPONSAVEL && privado?.guardian_email && !privado?.guardian_consent_at;
    if (!precisa || !perfil?.username) return;
    setPedidoFeitoPara(userId);
    supabase.functions.invoke('responsavel', { body: { automatico: true, idioma } }).then(({ error }) => {
      if (error) console.warn('responsavel (automático):', error.message);
    });
  }, [sessao, perfil, privado, perfilDe, pedidoFeitoPara]);

  const valor = useMemo(() => {
    const nascimento = privado?.birth_date;
    const anos = nascimento ? idade(nascimento) : null;
    const precisaResponsavel = anos !== null && anos < IDADE_RESPONSAVEL;
    // Versão é uma data: quem já aceitou uma mais nova em outro aparelho não aceita de novo
    const aceitouTermos = (privado?.terms_version || '') >= VERSAO_TERMOS;
    const perfilCompleto = Boolean(
      perfil?.username && nascimento && (!precisaResponsavel || privado?.guardian_email) && aceitouTermos
    );
    return {
      sessao,
      perfil,
      privado,
      carregando: carregando || Boolean(sessao && perfilDe !== sessao.user.id),
      logado: Boolean(sessao),
      perfilCompleto,
      aceitouTermos,
      menorDeIdade: anos !== null && anos < 18,
      // Menores de 12, com ou sem autorização: sem a aba Loja, que leva a um site de compras
      crianca: precisaResponsavel,
      // Menor de 12 sem autorização do responsável: ainda sem amizades, grupos e interações
      precisaAutorizacao: precisaResponsavel && !privado?.guardian_consent_at,
      suspensa: Boolean(perfil?.suspended_at),
      recarregarPerfil: () => carregarPerfil(sessao),
      sair: async () => {
        // Antes de sair (ainda logado): este celular para de receber os avisos desta conta
        await desativarPushDesteCelular();
        await sairDoGoogle();
        await supabase.auth.signOut();
      },
    };
  }, [sessao, perfil, privado, carregando, perfilDe, carregarPerfil]);

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}

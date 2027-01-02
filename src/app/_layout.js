import { useEffect, useRef, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import * as Linking from 'expo-linking';
import { Stack, router, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import { SourceSerif4_400Regular, SourceSerif4_400Regular_Italic, SourceSerif4_600SemiBold } from '@expo-google-fonts/source-serif-4';
import { DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import { AuthProvider, useAuth } from '../lib/auth';
import { tratarLinkDeRecuperacao } from '../lib/conta';
import { PUSH_DISPONIVEL, ativarPush, ouvirToques, statusPermissao } from '../lib/notificacoes';
import { AvisoConquista } from '../components/AvisoConquista';
import { ThemeProvider, useTheme } from '../theme';

SplashScreen.preventAutoHideAsync();
// A abertura some com um fade curto, em vez de um corte seco
SplashScreen.setOptions({ fade: true, duration: 300 });

function Navegacao() {
  const { carregando, logado, perfilCompleto, sessao } = useAuth();
  const { cores, escuro } = useTheme();
  const { width: larguraTela } = useWindowDimensions();

  const caminho = usePathname();
  // A tela de senha nova só fica liberada quando o app abre pelo link de "Esqueci a senha".
  // Se ficasse sempre liberada, o app poderia cair nela quando a tela pedida está bloqueada.
  const [recuperando, setRecuperando] = useState(
    () => Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname.startsWith('/redefinir-senha')
  );
  const [abrirSenha, setAbrirSenha] = useState(false);
  const passouPelaSenha = useRef(false);

  useEffect(() => {
    if (!carregando) SplashScreen.hideAsync();
  }, [carregando]);

  // Link de "Esqueci a senha" no celular: cria a sessão a partir do link (na web, o Supabase já faz isso)
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const tratar = async (url) => {
      if (await tratarLinkDeRecuperacao(url)) {
        setRecuperando(true);
        setAbrirSenha(true);
      }
    };
    Linking.getInitialURL().then(tratar);
    const sub = Linking.addEventListener('url', ({ url }) => tratar(url));
    return () => sub.remove();
  }, []);

  // Abre a tela de senha nova depois que o perfil carregou e ela já está liberada
  useEffect(() => {
    if (abrirSenha && recuperando && !carregando) {
      setAbrirSenha(false);
      router.replace('/redefinir-senha');
    }
  }, [abrirSenha, recuperando, carregando]);

  // Saiu da tela de senha nova: bloqueia de novo
  useEffect(() => {
    if (!recuperando) return;
    if (caminho === '/redefinir-senha') passouPelaSenha.current = true;
    else if (passouPelaSenha.current) {
      passouPelaSenha.current = false;
      setRecuperando(false);
    }
  }, [caminho, recuperando]);

  // Notificações no celular: quem já deixou tem o cadastro atualizado a cada abertura,
  // e tocar numa notificação abre a tela dela
  const dentro = !carregando && logado && perfilCompleto;
  useEffect(() => {
    if (!dentro || !PUSH_DISPONIVEL) return undefined;
    statusPermissao().then(({ status }) => {
      if (status === 'granted') ativarPush();
    });
    // Espera a navegação montar antes de abrir a tela
    return ouvirToques((url) => setTimeout(() => router.push(url), 0));
  }, [dentro]);

  if (carregando) return null;

  return (
    <>
      <StatusBar style={escuro ? 'light' : 'dark'} />
      <View style={estiloFora(cores)}>
      <View style={estiloColuna(cores, larguraTela)}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }}>
        <Stack.Protected guard={!logado}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={logado && !perfilCompleto}>
          <Stack.Screen name="completar-perfil" />
        </Stack.Protected>
        <Stack.Protected guard={logado && perfilCompleto}>
          <Stack.Screen name="(tabs)" />
          {/* Vindo de "O que jogar", o cartão sai pelo lado e a página surge no lugar dele */}
          <Stack.Screen name="jogo/[id]" options={({ route }) => (route.params?.de === 'jogar' ? { animation: 'fade' } : {})} />
          <Stack.Screen name="jogo/imagem/[id]" />
          <Stack.Screen name="indicar/[id]" />
          <Stack.Screen name="registro/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="editar-perfil" />
          <Stack.Screen name="u/[username]" />
          <Stack.Screen name="grupo/novo" />
          <Stack.Screen name="grupo/[id]" />
          <Stack.Screen name="atividade/[id]" />
          <Stack.Screen name="notificacoes" />
          <Stack.Screen name="buscar" />
          <Stack.Screen name="calendario" />
          <Stack.Screen name="desenvolvedora/[id]" />
          <Stack.Screen name="comunidade/nova" />
          <Stack.Screen name="comunidade/[slug]" />
          <Stack.Screen name="comunidade/gerenciar/[slug]" />
          <Stack.Screen name="topico/novo" />
          <Stack.Screen name="topico/[id]" />
          <Stack.Screen name="denuncias" />
          <Stack.Screen name="lista/[id]" />
          <Stack.Screen name="lista/nova" />
          <Stack.Screen name="lista/editar/[id]" />
          <Stack.Screen name="lista/imagem/[id]" />
          <Stack.Screen name="rewinds" />
          <Stack.Screen name="rewind/[periodo]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="admin/rewind" />
          <Stack.Screen name="conta" />
          <Stack.Screen name="semana" />
          <Stack.Screen name="o-que-jogar" />
          <Stack.Screen name="conquistas" />
        </Stack.Protected>
        {/* Aberta pelo link do e-mail, logado ou não */}
        <Stack.Protected guard={recuperando}>
          <Stack.Screen name="redefinir-senha" />
        </Stack.Protected>
      </Stack>
      {dentro ? <AvisoConquista key={sessao?.user?.id} /> : null}
      </View>
      </View>
    </>
  );
}

// Na web (computador), o app fica numa coluna central em vez de esticar na tela inteira
const LARGURA_WEB = 720;
const ehWeb = Platform.OS === 'web';
const estiloFora = (cores) => ({ flex: 1, backgroundColor: ehWeb ? cores.divisor : cores.fundo });
const estiloColuna = (cores, larguraTela) =>
  ehWeb
    ? { flex: 1, width: '100%', maxWidth: LARGURA_WEB, alignSelf: 'center', borderColor: cores.borda, backgroundColor: cores.fundo, ...(larguraTela > LARGURA_WEB ? { borderLeftWidth: 3, borderRightWidth: 3 } : null) }
    : { flex: 1 };

export default function RootLayout() {
  const [fontesProntas, erroFontes] = useFonts({
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    SourceSerif4_400Regular,
    SourceSerif4_400Regular_Italic,
    SourceSerif4_600SemiBold,
    DMMono_400Regular,
    DMMono_500Medium,
  });

  if (!fontesProntas && !erroFontes) return null;

  return (
    <ThemeProvider>
      <AuthProvider>
        <Navegacao />
      </AuthProvider>
    </ThemeProvider>
  );
}

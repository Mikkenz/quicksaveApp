import { Text } from 'react-native';
import { Tabs } from 'expo-router';
import { IconeAmigos, IconeComunidades, IconeInicio, IconePerfil, IconeRegistrar } from '../../components/icons';
import { useAtualizacaoDasContagens, useContagens } from '../../lib/contagens';
import { useTheme } from '../../theme';
import { tr } from '../../lib/idioma';

const ABAS = [
  { nome: 'index', titulo: tr('Início'), Icone: IconeInicio },
  { nome: 'comunidades', titulo: tr('Comunidades#aba'), Icone: IconeComunidades },
  { nome: 'registrar', titulo: tr('Registrar'), Icone: IconeRegistrar },
  { nome: 'amigos', titulo: tr('Amigos'), Icone: IconeAmigos },
  { nome: 'perfil', titulo: tr('Perfil'), Icone: IconePerfil },
];

/**
 * Nome da aba. Embaixo do ícone, avança sobre a margem interna do botão: "Comunidades" cabe inteiro em telas de 360 px.
 * Em telas largas o nome fica ao lado do ícone.
 */
function NomeDaAba({ children, color, position }) {
  const { fonts } = useTheme();
  return (
    <Text
      numberOfLines={1}
      style={[
        { fontFamily: fonts.monoMedia, fontSize: 10, textTransform: 'uppercase', textAlign: 'center', color },
        position === 'below-icon' ? { marginHorizontal: -4, maxWidth: '120%' } : { marginLeft: 6, letterSpacing: 0.2 },
      ]}
    >
      {children}
    </Text>
  );
}

export default function TabsLayout() {
  const { cores, fonts } = useTheme();
  useAtualizacaoDasContagens();
  const { pedidos, convites } = useContagens();
  const pendentesAmigos = pedidos + convites;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: cores.fundo },
        tabBarActiveTintColor: cores.link,
        tabBarInactiveTintColor: cores.textoSuave,
        tabBarStyle: { backgroundColor: cores.superficie, borderTopWidth: 3, borderTopColor: cores.borda, minHeight: 64 },
        tabBarBadgeStyle: { backgroundColor: cores.destaque, color: cores.textoNoDestaque, fontFamily: fonts.monoMedia, fontSize: 11 },
      }}
    >
      {ABAS.map(({ nome, titulo, Icone }) => (
        <Tabs.Screen
          key={nome}
          name={nome}
          options={{
            title: titulo,
            tabBarLabel: NomeDaAba,
            tabBarIcon: ({ color }) => <Icone cor={color} tamanho={26} />,
            tabBarBadge: nome === 'amigos' && pendentesAmigos > 0 ? pendentesAmigos : undefined,
            tabBarAccessibilityLabel:
              nome === 'amigos' && pendentesAmigos > 0 ? tr('Amigos, {0} pendentes', pendentesAmigos) : undefined,
          }}
        />
      ))}
    </Tabs>
  );
}

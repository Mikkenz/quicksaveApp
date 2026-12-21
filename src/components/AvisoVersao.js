import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import Constants from 'expo-constants';
import { Botao, Cartao, Texto, Titulo } from './ui';
import { supabase } from '../lib/supabase';
import { tr } from '../lib/idioma';

// "Agora não" vale até fechar o app
let dispensado = false;

/** "1.10.0" > "1.9.2": compara número a número. */
function maisNova(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

/**
 * Card "Nova versão disponível" quando o APK instalado é mais antigo que a versão
 * guardada no banco (tabela app_versions). A versão web está sempre em dia, então lá não aparece.
 */
export function AvisoVersao() {
  const [nova, setNova] = useState(null);

  useEffect(() => {
    if (Platform.OS !== 'android' || dispensado) return;
    let ativo = true;
    supabase
      .from('app_versions')
      .select('latest, url')
      .eq('platform', 'android')
      .maybeSingle()
      .then(({ data }) => {
        const atual = Constants.expoConfig?.version;
        if (ativo && data && atual && maisNova(data.latest, atual)) setNova(data);
      });
    return () => {
      ativo = false;
    };
  }, []);

  if (!nova) return null;

  return (
    <Cartao style={{ gap: 10 }}>
      <Titulo nivel={2}>{tr('Nova versão disponível')}</Titulo>
      <Texto style={{ fontSize: 15 }}>{tr('O Quicksave {0} já pode ser baixado.', nova.latest)}</Texto>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Botao titulo={tr('Baixar')} variante="destaque" onPress={() => Linking.openURL(nova.url)} />
        </View>
        <View style={{ flex: 1 }}>
          <Botao
            titulo={tr('Agora não')}
            onPress={() => {
              dispensado = true;
              setNova(null);
            }}
          />
        </View>
      </View>
    </Cartao>
  );
}

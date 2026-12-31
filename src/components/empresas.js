import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Aviso, Rotulo, Texto } from './ui';
import { minhasEmpresas, buscarEmpresas, paisDaEmpresa, urlLogo } from '../lib/empresas';
import { quantosJogos } from '../lib/listas';
import { ALVO_TOQUE, palette, useTheme } from '../theme';
import { tr } from '../lib/idioma';

export const abrirEmpresa = (id) => router.push(`/desenvolvedora/${id}`);

/** Logo em fundo claro (muitos são escuros). Sem logo, a primeira letra do nome. */
export function LogoEmpresa({ imageId, nome, tamanho = 48 }) {
  const { cores, fonts, borda } = useTheme();
  const url = urlLogo(imageId);
  return (
    <View
      accessible={false}
      style={{
        width: tamanho,
        height: tamanho,
        borderWidth: borda.largura,
        borderColor: cores.borda,
        borderRadius: tamanho > 60 ? 14 : 10,
        backgroundColor: url ? '#ffffff' : palette.roxo,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {url ? (
        <Image source={{ uri: url }} style={{ width: '84%', height: '84%' }} resizeMode="contain" />
      ) : (
        <Text style={{ fontFamily: fonts.display, fontSize: Math.round(tamanho * 0.45), color: palette.creme }}>{(nome || '?').slice(0, 1).toUpperCase()}</Text>
      )}
    </View>
  );
}

function LinhaEmpresa({ empresa }) {
  const { cores, fonts } = useTheme();
  const meta = [paisDaEmpresa(empresa.country), quantosJogos(empresa.games)].filter(Boolean).join(' · ');
  return (
    <Pressable
      role="link"
      aria-label={tr('Abrir {0}', empresa.name)}
      onPress={() => abrirEmpresa(empresa.id)}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: ALVO_TOQUE, paddingVertical: 10, borderBottomWidth: 2, borderColor: cores.divisor }}
    >
      <LogoEmpresa imageId={empresa.logo} nome={empresa.name} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 16, lineHeight: 19, color: cores.texto }} numberOfLines={2}>{empresa.name}</Text>
        <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{meta}</Text>
      </View>
    </Pressable>
  );
}

/** Resultado da busca de desenvolvedoras. Sem texto, mostra as que a pessoa segue. */
export function BuscaEmpresas({ texto }) {
  const { cores } = useTheme();
  const q = texto.trim();
  const buscando = q.length >= 2;
  const [seguidas, setSeguidas] = useState([]);
  const [estado, setEstado] = useState({ q: '', itens: [], erro: null });

  useEffect(() => {
    let vale = true;
    minhasEmpresas().then((l) => vale && setSeguidas(l));
    return () => {
      vale = false;
    };
  }, []);

  useEffect(() => {
    if (!buscando) return undefined;
    let vale = true;
    const t = setTimeout(async () => {
      const r = await buscarEmpresas(q);
      if (vale) setEstado({ q, itens: r.itens, erro: r.erro || null });
    }, 400);
    return () => {
      vale = false;
      clearTimeout(t);
    };
  }, [q, buscando]);

  if (!buscando) {
    if (!seguidas.length) return null;
    return (
      <View style={{ gap: 4 }}>
        <Rotulo>{tr('Você segue')}</Rotulo>
        {seguidas.map((e) => <LinhaEmpresa key={e.id} empresa={e} />)}
      </View>
    );
  }
  if (estado.q !== q) return <ActivityIndicator color={cores.link} style={{ marginTop: 12 }} accessibilityLabel={tr('Buscando')} />;
  if (estado.erro) return <Aviso>{estado.erro}</Aviso>;
  if (!estado.itens.length) return <Texto suave>{tr('Nenhuma desenvolvedora encontrada para “{0}”.', q)}</Texto>;
  return <View>{estado.itens.map((e) => <LinhaEmpresa key={e.id} empresa={e} />)}</View>;
}

function LinhaQuemFez({ rotulo, empresas }) {
  const { cores, fonts } = useTheme();
  if (!empresas.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 12 }}>
      <Text style={{ width: 118, paddingTop: 14, fontFamily: fonts.mono, fontSize: 12, lineHeight: 16, color: cores.textoSuave }}>{rotulo}</Text>
      <View style={{ flex: 1 }}>
        {empresas.map((e) => (
          <Pressable key={e.id} role="link" onPress={() => abrirEmpresa(e.id)} style={{ minHeight: ALVO_TOQUE, justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.corpoForte, fontSize: 16, lineHeight: 20, color: cores.link, textDecorationLine: 'underline' }}>{e.name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** "Quem fez", na aba Sobre da página do jogo. */
export function QuemFez({ empresas }) {
  const { cores, borda } = useTheme();
  if (!empresas?.length) return null;
  const dev = empresas.filter((e) => e.dev);
  const pub = empresas.filter((e) => e.pub);
  return (
    <View style={{ gap: 8 }}>
      <Rotulo>{tr('Quem fez')}</Rotulo>
      <View style={{ paddingVertical: 4, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 12, backgroundColor: cores.superficie }}>
        <LinhaQuemFez rotulo={dev.length > 1 ? tr('Desenvolvedoras') : tr('Desenvolvedora')} empresas={dev} />
        <LinhaQuemFez rotulo={pub.length > 1 ? tr('Publicadoras') : tr('Publicadora')} empresas={pub} />
      </View>
    </View>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import { Aviso, Botao, LinkTexto, Rotulo, Texto } from './ui';
import { BotaoPequeno } from './social';
import { precosDaLoja } from '../lib/igdb';
import { tempoRelativo } from '../lib/social';
import { useTheme } from '../theme';
import { LOCAL, tr } from '../lib/idioma';

// Consoles e PC que têm loja digital (ids do IGDB): Xbox 360, One e Series, PS4 e PS5, Switch 1 e 2
const COM_LOJA = [6, 12, 48, 49, 130, 167, 169, 508];
const CORES = { 6: '#000000', 12: '#107c10', 49: '#107c10', 169: '#107c10', 48: '#003791', 167: '#003791', 130: '#cc0011', 508: '#cc0011' };
// O aparelho novo também roda os jogos do anterior
const RODA_TAMBEM = { 167: 48, 169: 49, 508: 130 };

/** O jogo saiu em alguma plataforma com loja? (sem a lista de plataformas, tenta) */
export const temLoja = (jogo) => !jogo?.platform_ids?.length || jogo.platform_ids.some((p) => COM_LOJA.includes(p));

function dinheiro(valor, moeda) {
  if (valor === 0) return tr('Grátis');
  return Number(valor).toLocaleString(LOCAL, { style: 'currency', currency: moeda || 'BRL' });
}

function LinhaPreco({ item, nomeJogo }) {
  const { cores, fonts, borda } = useTheme();
  const noMenor = item.preco !== null && item.menor !== null && item.preco <= item.menor;
  return (
    <View
      style={{
        gap: 10,
        padding: 12,
        borderWidth: borda.largura,
        borderColor: cores.borda,
        borderRadius: 12,
        backgroundColor: cores.superficie,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <View style={{ maxWidth: '100%', borderWidth: 2, borderColor: cores.borda, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: CORES[item.plataformas[0]] || cores.primario }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 14, color: '#ffffff' }}>{tr(item.rotulo)}</Text>
          </View>
          {item.playAnywhere ? (
            <View style={{ borderWidth: 2, borderColor: cores.borda, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 3 }}>
              <Text style={{ fontFamily: fonts.monoMedia, fontSize: 11, color: cores.texto }}>Play Anywhere</Text>
            </View>
          ) : null}
        </View>
        <Text style={{ fontFamily: fonts.display, fontSize: item.preco === null ? 15 : 22, color: cores.texto }}>
          {item.preco === null ? tr('Sem oferta agora') : dinheiro(item.preco, item.moeda)}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ flex: 1, fontFamily: noMenor ? fonts.monoMedia : fonts.mono, fontSize: 12, color: noMenor ? cores.texto : cores.textoSuave }}>
          {noMenor ? tr('Menor preço já visto') : item.menor === null ? '' : tr('Menor já visto: {0}', dinheiro(item.menor, item.moeda))}
        </Text>
        <BotaoPequeno
          titulo={tr('Ver ofertas')}
          variante="destaque"
          accessibilityLabel={tr('Ver ofertas de {0} para {1} no GG.deals', nomeJogo, tr(item.rotulo))}
          onPress={() => Linking.openURL(item.url)}
        />
      </View>
    </View>
  );
}

/**
 * Aba "Loja" da página do jogo: o menor preço em loja oficial de cada plataforma, pelo GG.deals.
 * As plataformas da pessoa vêm primeiro. O GG.deals exige que os botões e o crédito levem ao site deles.
 * precos ({ itens, em }) fica na página, para trocar de aba sem consultar de novo.
 */
export function LojaJogo({ jogo, minhasPlataformas = [], precos, setPrecos }) {
  const { cores, fonts } = useTheme();
  const [erro, setErro] = useState(null);

  const buscar = useCallback(async () => {
    setErro(null);
    const r = await precosDaLoja(jogo.igdb_id);
    if (r.erro) setErro(r.erro);
    else setPrecos(r);
  }, [jogo.igdb_id, setPrecos]);

  useEffect(() => {
    if (!precos) buscar();
  }, [precos, buscar]);

  if (erro) {
    return (
      <View style={{ gap: 10 }}>
        <Aviso>{erro}</Aviso>
        <Botao titulo={tr('Tentar de novo')} onPress={buscar} />
      </View>
    );
  }
  if (!precos) return <ActivityIndicator color={cores.link} />;

  const { itens, em } = precos;
  const minhas = new Set(minhasPlataformas.flatMap((p) => [p, RODA_TAMBEM[p]]).filter(Boolean));
  const daPessoa = itens.filter((i) => i.plataformas.some((p) => minhas.has(p)));
  const outras = itens.filter((i) => !daPessoa.includes(i));
  const linha = (i) => <LinhaPreco key={i.url} item={i} nomeJogo={jogo.name} />;

  return (
    <View style={{ gap: 16 }}>
      {itens.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginVertical: -12 }}>
          <LinkTexto
            titulo={tr('Preços: GG.deals')}
            style={{ fontFamily: fonts.mono, fontSize: 12 }}
            onPress={() => Linking.openURL(itens[0].url)}
          />
          {em ? <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: cores.textoSuave }}>{tempoRelativo(em)}</Text> : null}
        </View>
      ) : (
        <Texto suave>{tr('Nenhum preço encontrado para este jogo.')}</Texto>
      )}
      {daPessoa.length ? (
        <View style={{ gap: 8 }}>
          <Rotulo>{tr('Suas plataformas')}</Rotulo>
          {daPessoa.map(linha)}
        </View>
      ) : null}
      {outras.length ? (
        <View style={{ gap: 8 }}>
          <Rotulo>{daPessoa.length ? tr('Outras plataformas') : tr('Plataformas')}</Rotulo>
          {outras.map(linha)}
        </View>
      ) : null}
    </View>
  );
}

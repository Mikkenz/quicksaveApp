import { forwardRef, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Tela } from '../../../components/ui';
import { Cabecalho } from '../../../components/Cabecalho';
import { Estrelas } from '../../../components/Estrelas';
import { useAuth } from '../../../lib/auth';
import { useCompartilharImagem } from '../../../lib/compartilharImagem';
import { useFundoDesfocado } from '../../../lib/fundoDesfocado';
import { urlCapa } from '../../../lib/igdb';
import { meuRegistro } from '../../../lib/registros';
import { useJogo } from '../../../lib/useJogo';
import { palette, useTheme } from '../../../theme';
import { tr } from '../../../lib/idioma';

// Tamanho lógico do cartão; a imagem sai em 1080 x 1920 (formato de stories)
const LARGURA = 300;
const ALTURA = 533;
const CAPA = 204;
const LOGO = require('../../../../assets/logo-pequeno.png');
const CHEIO = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 };

/** O cartão que vira imagem: a capa na frente e a arte do topo da página desfocada no fundo. nota: só de quem zerou. */
const CartaoImagem = forwardRef(function CartaoImagem({ jogo, nota, semCapa }, ref) {
  const { fonts } = useTheme();
  const arte = jogo.header_image_id ? urlCapa(jogo.header_image_id, 't_screenshot_med') : urlCapa(jogo.cover_image_id, 't_cover_big');
  const fundo = useFundoDesfocado(arte, ALTURA / LARGURA);
  const capa = semCapa ? null : urlCapa(jogo.cover_image_id, 't_1080p');
  const estudio = jogo.companies?.find((e) => e.dev)?.name || jogo.developer;
  const longo = jogo.name.length > 28;
  return (
    <View ref={ref} collapsable={false} style={{ width: LARGURA, height: ALTURA, backgroundColor: '#3a0a18', overflow: 'hidden' }}>
      {fundo.uri && !semCapa ? <Image source={{ uri: fundo.uri }} blurRadius={fundo.blurRadius} resizeMode="cover" style={CHEIO} /> : null}
      <View style={[CHEIO, { backgroundColor: 'rgba(11, 5, 16, 0.6)' }]} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingTop: 30, gap: 18 }}>
        <View style={{ width: CAPA, height: Math.round((CAPA * 4) / 3), borderWidth: 3, borderColor: palette.creme, borderRadius: 12, overflow: 'hidden', backgroundColor: '#5c1024', justifyContent: 'flex-end' }}>
          {capa ? (
            <Image source={{ uri: capa }} resizeMode="cover" style={CHEIO} />
          ) : (
            <Text numberOfLines={5} style={{ padding: 12, fontFamily: fonts.display, fontSize: 20, color: palette.creme }}>{jogo.name}</Text>
          )}
        </View>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Text numberOfLines={3} style={{ textAlign: 'center', fontFamily: fonts.display, fontSize: longo ? 19 : 25, lineHeight: longo ? 23 : 29, color: palette.creme }}>{jogo.name}</Text>
          {estudio ? <Text numberOfLines={1} style={{ textAlign: 'center', fontFamily: fonts.monoMedia, fontSize: 12, color: palette.creme }}>{estudio}</Text> : null}
        </View>
        {nota ? <Estrelas valor={nota} tamanho={28} cor={palette.creme} /> : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 40, marginBottom: 4 }}>
        <View style={{ flex: 1, height: 1.5, backgroundColor: palette.creme }} />
        <Image source={LOGO} resizeMode="contain" style={{ width: 34, height: 28 }} />
        <View style={{ flex: 1, height: 1.5, backgroundColor: palette.creme }} />
      </View>
      <Text style={{ textAlign: 'center', marginBottom: 26, fontFamily: fonts.display, fontSize: 17, color: palette.creme }}>Quicksave</Text>
    </View>
  );
});

export default function ImagemDoJogo() {
  const { id } = useLocalSearchParams();
  const { sessao, precisaAutorizacao } = useAuth();
  const userId = sessao?.user?.id;
  const { cores, borda } = useTheme();
  const { jogo, erro } = useJogo(id);
  const [registro, setRegistro] = useState(undefined);
  const share = useCompartilharImagem({ arquivo: 'quicksave-jogo.png', altura: 1920, titulo: jogo?.name || 'Quicksave' });

  useEffect(() => {
    let vale = true;
    if (userId) meuRegistro(userId, Number(id)).then((r) => vale && setRegistro(r || null));
    return () => {
      vale = false;
    };
  }, [userId, id]);

  const pronto = jogo && registro !== undefined;
  return (
    <Tela>
      <Cabecalho titulo={tr('Imagem para stories')} />
      {!pronto && !erro ? <ActivityIndicator color={cores.link} /> : null}
      {pronto ? (
        <>
          <View style={{ alignSelf: 'center', borderWidth: borda.largura, borderColor: cores.borda }}>
            <CartaoImagem ref={share.ref} jogo={jogo} nota={registro?.status === 'finished' ? registro.rating : null} semCapa={share.semCapa} />
          </View>
          {precisaAutorizacao ? (
            <Aviso tipo="info">{tr('Compartilhar fica liberado quando seu responsável autorizar.')}</Aviso>
          ) : (
            <Botao titulo={tr('Compartilhar imagem')} variante="destaque" onPress={share.compartilhar} carregando={share.enviando} />
          )}
          <Aviso tipo="sucesso">{share.mensagem}</Aviso>
        </>
      ) : null}
      <Aviso>{erro || share.erro}</Aviso>
    </Tela>
  );
}

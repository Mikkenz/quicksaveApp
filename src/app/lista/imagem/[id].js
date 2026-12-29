import { forwardRef, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Tela, Texto } from '../../../components/ui';
import { Cabecalho } from '../../../components/Cabecalho';
import { useAuth } from '../../../lib/auth';
import { useCompartilharImagem } from '../../../lib/compartilharImagem';
import { urlCapa } from '../../../lib/igdb';
import { listaAberta, quantosJogos } from '../../../lib/listas';
import { palette, useTheme } from '../../../theme';
import { tr } from '../../../lib/idioma';

// Tamanho lógico do cartão; a imagem sai em 1080 x 1920 (formato de stories)
const LARGURA = 300;
const ALTURA = 533;
const MARGEM = 18;
const VAO = 9;

/** Colunas conforme a quantidade de jogos: até 4 capas grandes, até 9 médias ou até 16 menores. A altura é quase a mesma. */
const colunasPara = (n) => (n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4);

/** O cartão que vira imagem: sempre nas cores claras, com até 16 capas. */
const CartaoImagem = forwardRef(function CartaoImagem({ lista, semCapa }, ref) {
  const { fonts } = useTheme();
  const colunas = colunasPara(lista.items.length);
  const mostrados = lista.items.slice(0, 16);
  // Um jogo só: a capa não ocupa a largura toda, para caber na altura
  const largura = colunas === 1 ? 220 : Math.floor((LARGURA - MARGEM * 2 - VAO * (colunas - 1)) / colunas);
  const altura = Math.round((largura * 4) / 3);
  const longo = lista.name.length > 30;
  const resto = lista.items.length - mostrados.length;
  return (
    <View ref={ref} collapsable={false} style={{ width: LARGURA, height: ALTURA, backgroundColor: palette.creme, paddingHorizontal: MARGEM, paddingVertical: 34, justifyContent: 'space-between' }}>
      <View style={{ gap: 3 }}>
        <Text numberOfLines={longo ? 3 : 2} style={{ fontFamily: fonts.display, fontSize: longo ? 19 : 24, lineHeight: longo ? 23 : 28, color: palette.tinta }}>{lista.name}</Text>
        <Text numberOfLines={1} style={{ fontFamily: fonts.monoMedia, fontSize: 12, color: palette.roxo }}>@{lista.username} · {quantosJogos(lista.items.length)}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: VAO, justifyContent: colunas === 1 ? 'center' : 'flex-start' }}>
        {mostrados.map((j, i) => {
          const capa = semCapa ? null : urlCapa(j.cover, 't_cover_big_2x');
          return (
            <View key={j.id} style={{ width: largura, height: altura, borderWidth: 3, borderColor: palette.tinta, borderRadius: 9, overflow: 'hidden', backgroundColor: '#5c1024', justifyContent: 'flex-end' }}>
              {capa ? (
                <Image source={{ uri: capa }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" />
              ) : (
                <Text numberOfLines={5} style={{ color: palette.creme, fontSize: 11, padding: 5, fontFamily: fonts.displayMedia }}>{j.name}</Text>
              )}
              {lista.numbered ? (
                <View style={{ position: 'absolute', top: 0, left: 0, minWidth: 22, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: palette.creme, borderRightWidth: 3, borderBottomWidth: 3, borderColor: palette.tinta, borderBottomRightRadius: 7, alignItems: 'center' }}>
                  <Text style={{ fontFamily: fonts.display, fontSize: 12, color: palette.tinta }}>{i + 1}</Text>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, color: palette.tinta }}>{resto > 0 ? tr('e mais {0}#lista', resto) : ''}</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 16, color: palette.vermelho }}>Quicksave</Text>
      </View>
    </View>
  );
});

export default function ImagemDaLista() {
  const { id } = useLocalSearchParams();
  const { precisaAutorizacao } = useAuth();
  const { cores, borda } = useTheme();
  const [lista, setLista] = useState(undefined);
  const [erro, setErro] = useState(null);
  const share = useCompartilharImagem({ arquivo: 'quicksave-lista.png', altura: 1920, titulo: tr('Lista no Quicksave') });

  useEffect(() => {
    listaAberta(String(id)).then((r) => {
      setErro(r.erro || null);
      setLista(r.dados || null);
    });
  }, [id]);

  return (
    <Tela>
      <Cabecalho titulo={tr('Compartilhar')} />
      {lista === undefined ? <ActivityIndicator color={cores.link} /> : null}
      {lista === null && !erro ? <Texto suave>{tr('Essa lista não está mais disponível.')}</Texto> : null}
      {lista ? (
        <>
          <View style={{ alignSelf: 'center', borderWidth: borda.largura, borderColor: cores.borda }}>
            <CartaoImagem ref={share.ref} lista={lista} semCapa={share.semCapa} />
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

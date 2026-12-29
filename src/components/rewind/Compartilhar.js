import { forwardRef } from 'react';
import { textoEstrelas } from '../../lib/registros';
import { Image, Text, View } from 'react-native';
import { useCompartilharImagem } from '../../lib/compartilharImagem';
import { urlCapa } from '../../lib/igdb';
import { nomeDoPeriodo, numero, perfilDeJogador } from '../../lib/rewind';
import { palette, useTheme } from '../../theme';
import { tr } from '../../lib/idioma';

// Tamanho lógico do cartão; a imagem sai em 1080 x 1920 (formato de stories)
export const LARGURA = 300;
export const ALTURA = 533;

function Numero({ valor, rotulo }) {
  const { fonts } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: palette.tinta }}>{numero(valor)}</Text>
      <Text style={{ fontFamily: fonts.monoMedia, fontSize: 9, letterSpacing: 1, textTransform: 'uppercase', color: palette.tinta }}>{rotulo}</Text>
    </View>
  );
}

/** Um jogo em destaque no cartão: capa, rótulo (maior nota, mais jogado), nome e detalhe. */
function Destaque({ jogo, semCapa }) {
  const { fonts } = useTheme();
  const capa = !semCapa ? urlCapa(jogo.cover, 't_cover_big') : null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={{ width: 56, height: 75, borderWidth: 3, borderColor: palette.tinta, borderRadius: 9, overflow: 'hidden', backgroundColor: '#5c1024', justifyContent: 'flex-end' }}>
        {capa ? (
          <Image source={{ uri: capa }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" />
        ) : (
          <Text numberOfLines={4} style={{ color: palette.creme, fontSize: 9, padding: 3, fontFamily: fonts.displayMedia }}>{jogo.name}</Text>
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 9, letterSpacing: 1.2, color: palette.lilas }}>{jogo.rotulo}</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 16, lineHeight: 19, color: palette.creme }} numberOfLines={2}>{jogo.name}</Text>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, color: palette.creme }}>{jogo.detalhe}</Text>
      </View>
    </View>
  );
}

/** O cartão que vira imagem. "semCapa" é usado na web se a capa não puder entrar na imagem. */
export const CartaoRewind = forwardRef(function CartaoRewind({ rewind, semCapa }, ref) {
  const { fonts } = useTheme();
  const d = rewind.data || {};
  const favorito = (d.top || [])[0];
  const perfil = perfilDeJogador(d, rewind.kind);
  const maisJogado = d.mais_jogado;
  // Maior nota e maior tempo jogado; se for o mesmo jogo, aparece uma vez só com os dois
  const destaques = [];
  if (favorito && maisJogado && favorito.id === maisJogado.id) {
    destaques.push({ ...favorito, rotulo: tr('MAIOR NOTA E MAIS JOGADO'), detalhe: `${textoEstrelas(favorito.rating, true)} · ${maisJogado.horas} h` });
  } else {
    if (favorito) destaques.push({ ...favorito, rotulo: tr('MAIOR NOTA'), detalhe: textoEstrelas(favorito.rating, true) });
    if (maisJogado) destaques.push({ ...maisJogado, rotulo: tr('MAIOR TEMPO JOGADO'), detalhe: `${maisJogado.horas} h` });
  }

  return (
    <View
      ref={ref}
      collapsable={false}
      style={{ width: LARGURA, height: ALTURA, backgroundColor: palette.roxo, padding: 18, justifyContent: 'space-between' }}
    >
      <View style={{ gap: 2 }}>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 11, letterSpacing: 2, color: palette.creme }}>QUICKSAVE REWIND</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 40, lineHeight: 42, color: palette.creme }}>{nomeDoPeriodo(rewind)}</Text>
        <Text style={{ fontFamily: fonts.displayMedia, fontSize: 16, color: palette.lilas }}>@{rewind.username}</Text>
      </View>

      <View style={{ backgroundColor: palette.creme, borderWidth: 3, borderColor: palette.tinta, borderRadius: 14, paddingVertical: 12, flexDirection: 'row', boxShadow: `5px 5px 0px ${palette.tinta}` }}>
        <Numero valor={d.jogos} rotulo={tr('Jogos')} />
        <Numero valor={d.zerados} rotulo={tr('Zerados')} />
        <Numero valor={d.horas} rotulo={tr('Horas')} />
      </View>

      {destaques.length ? (
        <View style={{ gap: 10 }}>
          {destaques.map((j) => (
            <Destaque key={j.rotulo} jogo={j} semCapa={semCapa} />
          ))}
        </View>
      ) : (
        <View />
      )}

      <View style={{ backgroundColor: palette.vermelho, borderWidth: 3, borderColor: palette.tinta, borderRadius: 14, padding: 12, gap: 2 }}>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 10, letterSpacing: 1.4, color: palette.creme }}>{tr('PERFIL DE JOGADOR')}</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 27, color: palette.creme }}>{perfil.titulo}</Text>
        <Text style={{ fontFamily: fonts.corpo, fontSize: 13, color: palette.creme }}>{perfil.descricao}</Text>
      </View>

      <Text style={{ fontFamily: fonts.monoMedia, fontSize: 10, letterSpacing: 1.2, color: palette.creme, textAlign: 'center' }}>
        QUICKSAVEGAMES.COM.BR
      </Text>
    </View>
  );
});

/** Gera a imagem do cartão e abre o compartilhar (celular) ou compartilha/baixa (web). */
export function useCompartilharRewind(rewind) {
  return useCompartilharImagem({
    arquivo: `quicksave-rewind-${rewind.id}.png`,
    altura: 1920,
    titulo: tr('Meu Rewind no Quicksave'),
    tituloCelular: tr('Compartilhar meu Rewind'),
  });
}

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
      <Text style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 37, color: palette.tinta }}>{numero(valor)}</Text>
      <Text style={{ fontFamily: fonts.monoMedia, fontSize: 9, lineHeight: 12, letterSpacing: 1, textTransform: 'uppercase', color: palette.tinta }}>{rotulo}</Text>
    </View>
  );
}

/** Um jogo em destaque no cartão: capa, rótulo (maior nota, mais jogado), nome e detalhe. */
function Destaque({ jogo, semCapa }) {
  const { fonts } = useTheme();
  const capa = !semCapa ? urlCapa(jogo.cover, 't_cover_big') : null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={{ width: 51, height: 68, borderWidth: 3, borderColor: palette.tinta, borderRadius: 9, overflow: 'hidden', backgroundColor: '#5c1024', justifyContent: 'flex-end' }}>
        {capa ? (
          <Image source={{ uri: capa }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" />
        ) : (
          <Text numberOfLines={4} style={{ color: palette.creme, fontSize: 9, padding: 3, fontFamily: fonts.displayMedia }}>{jogo.name}</Text>
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 9, lineHeight: 12, letterSpacing: 1.2, color: palette.creme }}>{jogo.rotulo}</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 15, lineHeight: 17, color: palette.creme }} numberOfLines={2}>{jogo.name}</Text>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 11, lineHeight: 14, color: palette.creme }}>{jogo.detalhe}</Text>
      </View>
    </View>
  );
}

/** Nome curto do gênero do IGDB: "Role-playing (RPG)" vira "Role-playing". */
const generoCurto = (g) => String(g).replace(/\s*\(.*\)$/, '');

/** Dois favoritos do período. Sem gênero ou plataforma, entram a nota média e as reviews. */
function favoritosDoPeriodo(d) {
  return [
    d.genero_favorito ? { rotulo: tr('GÊNERO FAVORITO'), valor: generoCurto(d.genero_favorito) } : null,
    d.plataforma_favorita ? { rotulo: tr('PLATAFORMA FAVORITA'), valor: d.plataforma_favorita } : null,
    d.media_notas ? { rotulo: tr('NOTA MÉDIA'), valor: textoEstrelas(d.media_notas, true) } : null,
    d.reviews ? { rotulo: tr('REVIEWS ESCRITAS'), valor: numero(d.reviews) } : null,
  ]
    .filter(Boolean)
    .slice(0, 2);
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

  // Sobrou lugar: entra o próximo mais bem avaliado
  const segundo = (d.top || []).find((j) => !destaques.some((x) => x.id === j.id));
  if (destaques.length === 1 && favorito && segundo) {
    destaques.push({ ...segundo, rotulo: tr('2ª MAIOR NOTA'), detalhe: textoEstrelas(segundo.rating, true) });
  }
  const favoritos = favoritosDoPeriodo(d);

  return (
    <View
      ref={ref}
      collapsable={false}
      style={{ width: LARGURA, height: ALTURA, backgroundColor: palette.roxo, paddingHorizontal: 18, paddingVertical: 16, justifyContent: 'space-between' }}
    >
      <View style={{ gap: 2 }}>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 11, lineHeight: 14, letterSpacing: 2, color: palette.creme }}>QUICKSAVE REWIND</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 38, lineHeight: 40, color: palette.creme }}>{nomeDoPeriodo(rewind)}</Text>
        <Text style={{ fontFamily: fonts.displayMedia, fontSize: 15, lineHeight: 18, color: palette.creme }}>@{rewind.username}</Text>
      </View>

      {/* A sombra é uma caixa atrás: na web, a captura desenha boxShadow por cima do conteúdo */}
      <View>
        <View style={{ position: 'absolute', top: 5, left: 5, right: -5, bottom: -5, borderRadius: 14, backgroundColor: palette.tinta }} />
        <View style={{ backgroundColor: palette.creme, borderWidth: 3, borderColor: palette.tinta, borderRadius: 14, paddingVertical: 8, flexDirection: 'row' }}>
          <Numero valor={d.jogos} rotulo={tr('Jogos')} />
          <Numero valor={d.zerados} rotulo={tr('Zerados')} />
          <Numero valor={d.horas} rotulo={tr('Horas')} />
        </View>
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

      {favoritos.length ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {favoritos.map((f) => (
            <View key={f.rotulo} style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: fonts.monoMedia, fontSize: 9, lineHeight: 13, letterSpacing: 0.6, color: palette.creme }}>{f.rotulo}</Text>
              <Text numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: 15, lineHeight: 19, color: palette.creme }}>{f.valor}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ backgroundColor: palette.vermelho, borderWidth: 3, borderColor: palette.tinta, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, gap: 2 }}>
        <Text style={{ fontFamily: fonts.monoMedia, fontSize: 10, lineHeight: 13, letterSpacing: 1.4, color: palette.creme }}>{tr('PERFIL DE JOGADOR')}</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 23, lineHeight: 26, color: palette.creme }}>{perfil.titulo}</Text>
        <Text style={{ fontFamily: fonts.corpo, fontSize: 12, lineHeight: 15, color: palette.creme }}>{perfil.descricao}</Text>
      </View>

      <Text style={{ fontFamily: fonts.monoMedia, fontSize: 10, lineHeight: 13, letterSpacing: 1.2, color: palette.creme, textAlign: 'center' }}>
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

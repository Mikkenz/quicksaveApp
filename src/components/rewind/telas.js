import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { textoEstrelas } from '../../lib/registros';
import { Estrelas } from '../Estrelas';
import { Capa } from '../jogos';
import { Aviso, Botao } from '../ui';
import { ALTURA, CartaoRewind, LARGURA } from './Compartilhar';
import { CORES_STORIES } from './Stories';
import { MESES, MESES_CURTOS, nomeDoPeriodo, numero, perfilDeJogador } from '../../lib/rewind';
import { fonts } from '../../theme';
import { tr } from '../../lib/idioma';

// Peças de texto das telas (as cores vêm de cada tela)
const Rotulo = ({ cor, children }) => (
  <Text style={{ fontFamily: fonts.monoMedia, fontSize: 13, letterSpacing: 2, textTransform: 'uppercase', color: cor }}>{children}</Text>
);
const Grande = ({ cor, children, tamanho = 44 }) => (
  <Text style={{ fontFamily: fonts.display, fontSize: tamanho, lineHeight: tamanho * 1.05, color: cor }}>{children}</Text>
);
const Corpo = ({ cor, children }) => (
  <Text style={{ fontFamily: fonts.corpo, fontSize: 18, lineHeight: 26, color: cor }}>{children}</Text>
);

function BlocoNumero({ valor, rotulo, cor }) {
  return (
    <View style={{ width: '50%', paddingVertical: 14 }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 56, lineHeight: 58, color: cor }}>{numero(valor)}</Text>
      <Text style={{ fontFamily: fonts.monoMedia, fontSize: 13, letterSpacing: 1.6, textTransform: 'uppercase', color: cor }}>{rotulo}</Text>
    </View>
  );
}

const naWeb = Platform.OS === 'web';

/** Mostra o cartão no maior tamanho que couber na tela, sem mudar a imagem que sai dele. */
function CartaoNaTela({ children }) {
  const [area, setArea] = useState({ width: LARGURA, height: ALTURA });
  const escala = Math.min(area.width / LARGURA, area.height / ALTURA);
  return (
    <View
      onLayout={(e) => setArea(e.nativeEvent.layout)}
      style={{ alignSelf: 'stretch', height: (ALTURA * area.width) / LARGURA, flexShrink: 1, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ width: LARGURA, height: ALTURA, transform: [{ scale: escala }] }}>{children}</View>
    </View>
  );
}

/**
 * Monta as telas do Rewind a partir dos dados salvos.
 * extras: { compartilhar, podeCompartilhar } vindos da tela.
 */
export function montarTelas(rewind, extras) {
  const d = rewind.data || {};
  const anual = rewind.kind === 'year';
  const nome = nomeDoPeriodo(rewind);
  const perfil = perfilDeJogador(d, rewind.kind);
  const pouco = (d.jogos || 0) < 3;
  const telas = [];
  const add = (id, corNome, rotulo, conteudo, interativa) => telas.push({ id, ...CORES_STORIES[corNome], rotulo, conteudo, interativa });

  // 1. Abertura
  add('abertura', 'roxo', tr('Rewind {0}. Seu {1} no Quicksave, @{2}.', nome, anual ? tr('ano') : tr('mês'), rewind.username), (
    <View style={{ gap: 12 }}>
      <Rotulo cor={CORES_STORIES.roxo.cor}>{tr('Quicksave Rewind')}</Rotulo>
      <Grande cor={CORES_STORIES.roxo.cor} tamanho={58}>{tr('Seu {0}', nome)}</Grande>
      <Corpo cor={CORES_STORIES.roxo.cor}>
        {anual ? tr('Um ano inteiro de jogos, notas e reviews.') : tr('O que você jogou em {0}.', nome)} {tr('Bora ver, @{0}?', rewind.username)}
      </Corpo>
    </View>
  ));

  // 2. Números
  const cN = CORES_STORIES.creme.cor;
  add(
    'numeros',
    'creme',
    tr('{0} jogos, {1} zerados, {2} horas e {3} reviews.', d.jogos, d.zerados, d.horas, d.reviews),
    <View style={{ gap: 8 }}>
      <Rotulo cor={cN}>{pouco ? tr('Seu {0} foi tranquilo por aqui', nome) : tr('Em números')}</Rotulo>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <BlocoNumero valor={d.jogos} rotulo={tr('Jogos')} cor={cN} />
        <BlocoNumero valor={d.zerados} rotulo={tr('Zerados')} cor={cN} />
        <BlocoNumero valor={d.horas} rotulo={tr('Horas')} cor={cN} />
        <BlocoNumero valor={d.reviews} rotulo={tr('Reviews')} cor={cN} />
      </View>
      {d.largados ? <Corpo cor={cN}>{d.largados === 1 ? tr('E 1 ficou pelo caminho. Acontece.') : tr('E {0} ficaram pelo caminho. Acontece.', d.largados)}</Corpo> : null}
      {pouco ? <Corpo cor={cN}>{tr('Registre mais jogos e o próximo Rewind fica bem mais recheado.')}</Corpo> : null}
    </View>
  );

  // 3. Maior nota e top 5
  const top = d.top || [];
  if (top.length) {
    const cV = CORES_STORIES.vermelho.cor;
    const [primeiro, ...resto] = top;
    add(
      'top',
      'vermelho',
      tr('Sua maior nota: {0}, {1}. {2}', primeiro.name, textoEstrelas(primeiro.rating), resto.map((j, i) => `${i + 2}. ${j.name}, ${textoEstrelas(j.rating)}`).join(', ')),
      <View style={{ gap: 16 }}>
        <Rotulo cor={cV}>{tr('Sua maior nota')}</Rotulo>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Capa imageId={primeiro.cover} nome={primeiro.name} largura={110} />
          <View style={{ flex: 1, gap: 6 }}>
            <Grande cor={cV} tamanho={28}>{primeiro.name}</Grande>
            <Estrelas valor={primeiro.rating} tamanho={26} cor={cV} />
          </View>
        </View>
        {resto.length ? (
          <View style={{ gap: 12 }}>
            {resto.map((j, i) => (
              <View key={j.id} style={{ gap: 3 }}>
                <Text style={{ fontFamily: fonts.displayMedia, fontSize: 18, lineHeight: 22, color: cV }} numberOfLines={2}>
                  {i + 2}. {j.name}
                </Text>
                <Estrelas valor={j.rating} tamanho={18} cor={cV} />
              </View>
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  // 4. Gosto
  if (d.genero_favorito || d.plataforma_favorita) {
    const cL = CORES_STORIES.lilas.cor;
    add(
      'gosto',
      'lilas',
      tr('Gênero favorito: {0}. Plataforma: {1}.', d.genero_favorito || tr('nenhum'), d.plataforma_favorita || tr('não informada')),
      <View style={{ gap: 18 }}>
        {d.genero_favorito ? (
          <View style={{ gap: 4 }}>
            <Rotulo cor={cL}>{tr('Gênero favorito')}</Rotulo>
            <Grande cor={cL}>{d.genero_favorito}</Grande>
            {d.generos_distintos > 1 ? <Corpo cor={cL}>{tr('Entre {0} gêneros diferentes.', d.generos_distintos)}</Corpo> : null}
          </View>
        ) : null}
        {d.plataforma_favorita ? (
          <View style={{ gap: 4 }}>
            <Rotulo cor={cL}>{tr('Onde você mais jogou')}</Rotulo>
            <Grande cor={cL}>{d.plataforma_favorita}</Grande>
          </View>
        ) : null}
      </View>
    );
  }

  // 5. Meses (só no anual)
  if (anual && Array.isArray(d.meses) && d.meses.some((n) => n > 0)) {
    const cT = CORES_STORIES.tinta.cor;
    const maior = Math.max(...d.meses);
    const mesTop = d.meses.indexOf(maior);
    add(
      'meses',
      'tinta',
      tr('Seu mês mais ativo foi {0}, com {1} jogos.', MESES[mesTop], maior),
      <View style={{ gap: 16 }}>
        <Rotulo cor={cT}>{tr('Mês mais ativo')}</Rotulo>
        <Grande cor={cT}>{MESES[mesTop]}</Grande>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 170 }}>
          {d.meses.map((n, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <View
                style={{
                  width: '100%',
                  height: Math.max(4, (n / (maior || 1)) * 140),
                  backgroundColor: i === mesTop ? '#c21808' : '#b79cce',
                  borderWidth: 2,
                  borderColor: cT,
                  borderRadius: 4,
                }}
              />
              <Text style={{ fontFamily: fonts.monoMedia, fontSize: 11, color: cT }}>{MESES_CURTOS[i]}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  // 6. Reviews
  if (d.reviews > 0) {
    const cC = CORES_STORIES.creme.cor;
    const rv = d.review_mais_curtida;
    add(
      'reviews',
      'creme',
      tr('{0} reviews escritas.{1}', d.reviews, rv ? tr(' A mais curtida foi sobre {0}, com {1} curtidas.', rv.name, rv.curtidas) : ''),
      <View style={{ gap: 14 }}>
        <Rotulo cor={cC}>{tr('Reviews')}</Rotulo>
        <Grande cor={cC}>{d.reviews} {d.reviews === 1 ? tr('review') : tr('reviews')}</Grande>
        {rv ? (
          <View style={{ gap: 6, borderWidth: 3, borderColor: cC, borderRadius: 14, padding: 14 }}>
            <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, letterSpacing: 1.2, color: cC }}>
              {tr('A MAIS CURTIDA')} · {rv.curtidas} {rv.curtidas === 1 ? tr('CURTIDA') : tr('CURTIDAS')}
            </Text>
            <Text style={{ fontFamily: fonts.display, fontSize: 20, color: cC }}>{rv.name}</Text>
            <Text style={{ fontFamily: fonts.corpoItalico, fontSize: 17, lineHeight: 24, color: cC }} numberOfLines={5}>
              {rv.spoiler ? tr('Esta review tem spoiler, então fica escondida aqui.') : `“${rv.trecho}${rv.trecho?.length >= 160 ? '...' : ''}”`}
            </Text>
          </View>
        ) : (
          <Corpo cor={cC}>{tr('Continue escrevendo: o pessoal lê.')}</Corpo>
        )}
      </View>
    );
  }

  // 7. Social
  const social = (d.reacoes_recebidas || 0) + (d.comentarios_recebidos || 0) + (d.novos_amigos || 0) + (d.topicos || 0) + (d.respostas || 0) + (d.curtidas_reviews || 0);
  if (social > 0) {
    const cR = CORES_STORIES.roxo.cor;
    const linhas = [
      d.novos_amigos ? `${d.novos_amigos} ${d.novos_amigos === 1 ? tr('amigo novo') : tr('amigos novos')}` : null,
      d.reacoes_recebidas ? tr('{0} reações recebidas', d.reacoes_recebidas) : null,
      d.comentarios_recebidos ? tr('{0} comentários recebidos', d.comentarios_recebidos) : null,
      d.curtidas_reviews ? tr('{0} curtidas nas suas reviews', d.curtidas_reviews) : null,
      d.topicos ? tr('{0} {1} nas comunidades', d.topicos, d.topicos === 1 ? tr('tópico criado') : tr('tópicos criados')) : null,
      d.respostas ? tr('{0} respostas nas comunidades', d.respostas) : null,
    ].filter(Boolean);
    add(
      'social',
      'roxo',
      linhas.join('. '),
      <View style={{ gap: 14 }}>
        <Rotulo cor={cR}>{tr('Você e a galera')}</Rotulo>
        {linhas.map((l) => (
          <Text key={l} style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: cR }}>{l}</Text>
        ))}
      </View>
    );
  }

  // 8. Comparação (só com gente suficiente para o número fazer sentido)
  if ((d.total_jogadores || 0) >= 5 && d.zerados > 0 && d.percentil_zerados > 0) {
    const cV = CORES_STORIES.vermelho.cor;
    add(
      'comparacao',
      'vermelho',
      tr('Você zerou mais jogos que {0}% dos jogadores do Quicksave.', d.percentil_zerados),
      <View style={{ gap: 10 }}>
        <Rotulo cor={cV}>{tr('Comparando')}</Rotulo>
        <Grande cor={cV} tamanho={96}>{d.percentil_zerados}%</Grande>
        <Corpo cor={cV}>{tr('Você zerou mais jogos que {0}% dos jogadores do Quicksave {1}.', d.percentil_zerados, anual ? tr('neste ano') : tr('neste mês'))}</Corpo>
      </View>
    );
  }

  // 9. Perfil de jogador
  const cT = CORES_STORIES.tinta.cor;
  add(
    'perfil',
    'tinta',
    tr('Seu perfil de jogador: {0}. {1}', perfil.titulo, perfil.descricao),
    <View style={{ gap: 14 }}>
      <Rotulo cor={cT}>{tr('Seu perfil de jogador')}</Rotulo>
      <View style={{ alignSelf: 'flex-start', backgroundColor: '#c21808', borderWidth: 3, borderColor: cT, borderRadius: 16, paddingHorizontal: 18, paddingVertical: 12, transform: [{ rotate: '-3deg' }] }}>
        <Grande cor="#ffeecc" tamanho={46}>{perfil.titulo}</Grande>
      </View>
      <Corpo cor={cT}>{perfil.descricao}</Corpo>
    </View>
  );

  // 10. Final com o cartão para compartilhar
  const cF = CORES_STORIES.creme.cor;
  add(
    'final',
    'creme',
    tr('Resumo do Rewind com o botão de compartilhar.'),
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingTop: 12 }}>
      <CartaoNaTela>
        <CartaoRewind ref={naWeb ? undefined : extras.ref} rewind={rewind} semCapa={extras.semCapa} />
      </CartaoNaTela>
      {/* Na web, a captura erra o texto de um cartão reduzido: a imagem sai desta cópia em tamanho normal, fora da tela */}
      {naWeb ? (
        <View aria-hidden style={{ position: 'absolute', left: -9999, top: 0 }}>
          <CartaoRewind ref={extras.ref} rewind={rewind} semCapa={extras.semCapa} />
        </View>
      ) : null}
      {extras.podeCompartilhar ? (
        <Botao titulo={tr('Compartilhar imagem')} variante="destaque" onPress={extras.compartilhar} carregando={extras.enviando} style={{ alignSelf: 'stretch' }} />
      ) : (
        <Text style={{ fontFamily: fonts.corpo, fontSize: 15, color: cF, textAlign: 'center' }}>
          {tr('Compartilhar fica liberado quando seu responsável autorizar.')}
        </Text>
      )}
      <Aviso tipo="sucesso">{extras.mensagem}</Aviso>
      <Aviso>{extras.erro}</Aviso>
    </View>,
    true
  );

  return telas;
}

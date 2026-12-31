import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Aviso, Rotulo, Titulo } from './ui';
import { AdicionarALista } from './AdicionarALista';
import { CompanhiaDoJogo } from './CompanhiaJogo';
import { Estrelas } from './Estrelas';
import { Gaveta } from './Gaveta';
import { IconeCoracao, IconeEditar, IconeEnviar, IconeImagem, IconeLink, IconeLista } from './icons';
import { compartilharLink, linkDoJogo } from '../lib/compartilharLink';
import { nomesPlataformas } from '../lib/plataformas';
import { STATUS } from '../lib/registros';
import { ALVO_TOQUE, sombra, useTheme } from '../theme';
import { tr } from '../lib/idioma';

const nomeStatus = (registro) => STATUS.find((s) => s.valor === registro?.status)?.longo;

function Linha({ Icone, titulo, onPress }) {
  const { cores, fonts } = useTheme();
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 2, borderColor: cores.divisor, opacity: pressed ? 0.6 : 1 })}
    >
      <Icone cor={cores.link} tamanho={22} />
      <Text style={{ flex: 1, fontFamily: fonts.displayMedia, fontSize: 16, color: cores.texto }}>{titulo}</Text>
    </Pressable>
  );
}

/**
 * Botão "Opções..." da página do jogo, com o seu registro à direita, e a gaveta que ele abre.
 * aoAbrir(true ou false): quando uma gaveta abre ou fecha, para a página desfocar.
 * favoritar: muda o favorito e devolve a mensagem de erro, se houver.
 */
export function OpcoesDoJogo({ jogo, registro, favorito, favoritar, companhia, podeCompartilhar, aoAbrir }) {
  const { cores, fonts, borda } = useTheme();
  const [aberta, setAberta] = useState(false);
  const [listas, setListas] = useState(false);
  const [aviso, setAviso] = useState(null);
  const status = nomeStatus(registro);

  const algumaAberta = aberta || listas;
  useEffect(() => {
    aoAbrir(algumaAberta);
  }, [algumaAberta, aoAbrir]);

  const fechar = () => setAberta(false);
  function ir(destino) {
    fechar();
    router.push(destino);
  }
  async function mudarFavorito() {
    setAviso(null);
    const erro = await favoritar();
    if (erro) setAviso({ texto: erro });
  }
  async function enviarLink() {
    setAviso(null);
    const r = await compartilharLink(linkDoJogo(jogo.igdb_id), jogo.name);
    if (r === 'copiado') setAviso({ texto: tr('Link copiado'), tipo: 'sucesso' });
    if (r === 'falhou') setAviso({ texto: tr('Não foi possível copiar o link. Tente de novo.') });
  }

  return (
    <>
      <Pressable
        role="button"
        aria-haspopup="dialog"
        onPress={() => setAberta(true)}
        style={({ pressed }) => [
          { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', justifyContent: status ? 'space-between' : 'center', gap: 12, paddingHorizontal: 14, borderWidth: borda.largura, borderColor: cores.borda, borderRadius: borda.raio, backgroundColor: cores.superficie },
          pressed ? { transform: [{ translateX: 2 }, { translateY: 2 }], ...sombra(cores, 1) } : sombra(cores, 3),
        ]}
      >
        <Text style={{ fontFamily: fonts.display, fontSize: 16, color: cores.texto }}>{tr('Opções...')}</Text>
        {status ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, color: cores.textoSuave }}>{status}</Text>
            <Estrelas valor={registro.rating} tamanho={14} />
          </View>
        ) : null}
      </Pressable>

      <Gaveta visivel={aberta} rotulo={tr('Opções de {0}', jogo.name)} onFechar={fechar} aoSumir={() => setAviso(null)}>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Titulo nivel={2} style={{ textAlign: 'center' }}>{jogo.name}</Titulo>
          {status ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Text style={{ fontFamily: fonts.mono, fontSize: 13, color: cores.textoSuave }}>
                {[status, nomesPlataformas(registro)].filter(Boolean).join(' · ')}
              </Text>
              <Estrelas valor={registro.rating} tamanho={15} />
            </View>
          ) : null}
        </View>

        <CompanhiaDoJogo gameId={jogo.igdb_id} status={registro?.status} companhia={companhia} aoSair={fechar} />
        <Aviso tipo={aviso?.tipo}>{aviso?.texto}</Aviso>

        <View>
          <Linha Icone={IconeEditar} titulo={registro ? tr('Editar seu status') : tr('Registrar este jogo')} onPress={() => ir(`/registro/${jogo.igdb_id}`)} />
          <Linha Icone={IconeCoracao} titulo={favorito ? tr('Tirar dos favoritos') : tr('Adicionar aos favoritos')} onPress={mudarFavorito} />
          <Linha
            Icone={IconeLista}
            titulo={tr('Adicionar a uma lista')}
            onPress={() => {
              fechar();
              setListas(true);
            }}
          />
        </View>

        <View>
          <Rotulo>{tr('Compartilhar')}</Rotulo>
          {podeCompartilhar ? (
            <>
              <Linha Icone={IconeEnviar} titulo={tr('Enviar para amigo ou grupo')} onPress={() => ir(`/indicar/${jogo.igdb_id}`)} />
              <Linha Icone={IconeLink} titulo={tr('Compartilhar link')} onPress={enviarLink} />
              <Linha Icone={IconeImagem} titulo={tr('Imagem para stories')} onPress={() => ir(`/jogo/imagem/${jogo.igdb_id}`)} />
            </>
          ) : (
            <View style={{ marginTop: 8 }}>
              <Aviso tipo="info">{tr('Compartilhar fica liberado quando seu responsável autorizar.')}</Aviso>
            </View>
          )}
        </View>
      </Gaveta>
      <AdicionarALista jogo={jogo} visivel={listas} onFechar={() => setListas(false)} />
    </>
  );
}

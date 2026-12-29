import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Aviso, Botao, EspacoDoTeclado, Rotulo, Texto, Titulo } from './ui';
import { Opcoes } from './jogos';
import { IconeBandeira } from './icons';
import { MOTIVOS_DENUNCIA, denunciar } from '../lib/comunidades';
import { ALVO_TOQUE, useTheme } from '../theme';
import { tr } from '../lib/idioma';

/**
 * Botão "Denunciar" que abre uma folha com o motivo.
 * tipo: post, reply, community, comment, review, profile, list. alvo: id (ou "dono:jogo" para review).
 */
export function Denunciar({ tipo, alvo, descricao = tr('este conteúdo'), compacto }) {
  const { cores, fonts, borda } = useTheme();
  const insets = useSafeAreaInsets();
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState(null);
  const [detalhes, setDetalhes] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const [enviado, setEnviado] = useState(false);

  function fechar() {
    setAberto(false);
    setMotivo(null);
    setDetalhes('');
    setErro(null);
    setEnviado(false);
  }

  async function enviar() {
    if (!motivo) return setErro(tr('Escolha um motivo.'));
    setErro(null);
    setEnviando(true);
    const r = await denunciar(tipo, alvo, motivo, detalhes.trim());
    setEnviando(false);
    if (r.erro) return setErro(r.erro);
    setEnviado(true);
  }

  return (
    <>
      <Pressable
        role="button"
        aria-label={tr('Denunciar {0}', descricao)}
        onPress={() => setAberto(true)}
        style={{ minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, paddingHorizontal: compacto ? 6 : 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }}
      >
        <IconeBandeira cor={cores.textoSuave} tamanho={17} />
        {compacto ? null : <Text style={{ fontFamily: fonts.monoMedia, fontSize: 12, color: cores.textoSuave }}>{tr('Denunciar')}</Text>}
      </Pressable>

      <Modal visible={aberto} transparent animationType="slide" onRequestClose={fechar} statusBarTranslucent>
        <EspacoDoTeclado style={{ justifyContent: 'flex-end', backgroundColor: cores.fundoMenu }}>
          <Pressable role="button" aria-label={tr('Fechar')} onPress={fechar} style={{ flex: 1 }} />
          <View
            role="dialog"
            aria-modal
            aria-label={tr('Denunciar')}
            style={{ maxHeight: '90%', backgroundColor: cores.fundo, borderTopWidth: borda.largura, borderColor: cores.borda, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingBottom: insets.bottom + 16 }}
          >
            <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
              <Titulo nivel={2}>{tr('Denunciar')}</Titulo>
              {enviado ? (
                <>
                  <Aviso tipo="sucesso">{tr('Denúncia enviada. A moderação vai analisar. Obrigado por ajudar a manter o Quicksave seguro.')}</Aviso>
                  <Botao titulo={tr('Fechar')} onPress={fechar} />
                </>
              ) : (
                <>
                  <Texto suave style={{ fontSize: 15 }}>{tr('Por que você está denunciando {0}?', descricao)}</Texto>
                  <Opcoes rotulo={tr('Motivo da denúncia')} opcoes={MOTIVOS_DENUNCIA} valor={motivo} onChange={setMotivo} colunas={1} />
                  <View style={{ gap: 6 }}>
                    <Rotulo>{tr('Detalhes (opcional)')}</Rotulo>
                    <TextInput
                      aria-label={tr('Detalhes da denúncia')}
                      value={detalhes}
                      onChangeText={setDetalhes}
                      maxLength={500}
                      multiline
                      placeholder={tr('Conte o que aconteceu')}
                      placeholderTextColor={cores.textoSuave}
                      style={{ minHeight: 80, textAlignVertical: 'top', borderWidth: borda.largura, borderColor: cores.borda, borderRadius: 12, backgroundColor: cores.superficie, padding: 12, fontFamily: fonts.corpo, fontSize: 16, color: cores.texto }}
                    />
                  </View>
                  <Aviso>{erro}</Aviso>
                  <Botao titulo={tr('Enviar denúncia')} variante="destaque" onPress={enviar} carregando={enviando} />
                  <Botao titulo={tr('Cancelar')} onPress={fechar} />
                </>
              )}
            </ScrollView>
          </View>
        </EspacoDoTeclado>
      </Modal>
    </>
  );
}

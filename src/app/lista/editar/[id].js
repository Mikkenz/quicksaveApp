import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Aviso, Botao, Tela, Texto } from '../../../components/ui';
import { Cabecalho } from '../../../components/Cabecalho';
import { EditorLista } from '../../../components/EditorLista';
import { apagarLista, listaAberta } from '../../../lib/listas';
import { useTheme } from '../../../theme';
import { tr } from '../../../lib/idioma';

export default function EditarLista() {
  const { id } = useLocalSearchParams();
  const { cores } = useTheme();
  const [lista, setLista] = useState(undefined);
  const [erro, setErro] = useState(null);
  const [confirmar, setConfirmar] = useState(false);

  useEffect(() => {
    listaAberta(String(id)).then((r) => {
      setErro(r.erro || null);
      setLista(r.dados?.mine ? r.dados : null);
    });
  }, [id]);

  async function apagar() {
    if (!confirmar) return setConfirmar(true);
    setErro(null);
    const r = await apagarLista(lista.id);
    if (r.erro) return setErro(r.erro);
    router.dismissTo('/perfil');
  }

  return (
    <Tela>
      <Cabecalho titulo={tr('Editar lista')} />
      {lista === undefined ? <ActivityIndicator color={cores.link} /> : null}
      {lista === null && !erro ? <Texto suave>{tr('Essa lista não está mais disponível.')}</Texto> : null}
      {lista ? (
        <EditorLista
          inicial={lista}
          aoSalvar={() => (router.canGoBack() ? router.back() : router.replace(`/lista/${lista.id}`))}
        />
      ) : null}
      <Aviso>{erro}</Aviso>
      {lista ? <Botao titulo={confirmar ? tr('Toque de novo para apagar') : tr('Apagar lista')} onPress={apagar} /> : null}
    </Tela>
  );
}

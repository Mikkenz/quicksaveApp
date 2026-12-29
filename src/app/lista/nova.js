import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Tela } from '../../components/ui';
import { Cabecalho } from '../../components/Cabecalho';
import { EditorLista } from '../../components/EditorLista';
import { tr } from '../../lib/idioma';

/** Lista nova. Da página de um jogo, já vem com ele: ?jogo=id&nome=...&capa=... */
export default function NovaLista() {
  const { jogo, nome, capa } = useLocalSearchParams();
  const [inicial] = useState(() => (Number(jogo) ? { items: [{ id: Number(jogo), name: String(nome || ''), cover: capa || null }] } : null));
  return (
    <Tela>
      <Cabecalho titulo={tr('Nova lista')} />
      <EditorLista inicial={inicial} aoSalvar={(id) => router.replace(`/lista/${id}`)} />
    </Tela>
  );
}

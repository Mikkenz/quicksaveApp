import { useCallback, useRef, useState } from 'react';
import { POR_PAGINA } from './social';

/** Identifica um item do feed: atividade ou lista de jogos nova. */
export const chaveItem = (i) => i.event_id || i.list_id;

const atividadesDe = (itens) => itens.filter((i) => i.event_id);

/**
 * Lista paginada de atividades. "buscar(antesDe, ate)" devolve uma página: o id e a data da última atividade mostrada.
 * As listas de jogos vêm encaixadas no meio e não contam para o tamanho da página.
 */
export function useFeed(buscar) {
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [temMais, setTemMais] = useState(false);
  const [carregou, setCarregou] = useState(false);
  const pedido = useRef(0);

  const recarregar = useCallback(async () => {
    const meu = ++pedido.current;
    setCarregando(true);
    const pagina = await buscar(null);
    if (meu !== pedido.current) return;
    setItens(pagina);
    setTemMais(atividadesDe(pagina).length === POR_PAGINA);
    setCarregando(false);
    setCarregou(true);
  }, [buscar]);

  const carregarMais = useCallback(async () => {
    const ultima = atividadesDe(itens).pop();
    if (carregando || !ultima) return;
    const meu = ++pedido.current;
    setCarregando(true);
    const pagina = await buscar(ultima.event_id, ultima.created_at);
    if (meu !== pedido.current) return;
    setItens((atual) => [...atual, ...pagina.filter((p) => !atual.some((a) => chaveItem(a) === chaveItem(p)))]);
    setTemMais(atividadesDe(pagina).length === POR_PAGINA);
    setCarregando(false);
  }, [buscar, carregando, itens]);

  return { itens, setItens, carregando, temMais, carregou, recarregar, carregarMais };
}

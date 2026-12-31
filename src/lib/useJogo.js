import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { carregarJogo } from './igdb';
import { tr } from './idioma';

// Jogos lidos antes de a página abrir
const adiantados = new Map();

/** Lê do banco o jogo que a pessoa pode abrir em seguida. */
export async function adiantarJogo(id) {
  if (adiantados.has(id)) return;
  const { data } = await supabase.from('games').select('*').eq('igdb_id', id).maybeSingle();
  if (data) adiantados.set(id, data);
}

/**
 * Carrega um jogo: primeiro o que já está no banco (rápido), depois a ficha completa
 * pela função "igdb" se ainda não tiver (resumo etc.).
 */
export function useJogo(id) {
  const [estado, setEstado] = useState({ jogo: adiantados.get(Number(id)) ?? null, carregando: true, erro: null });

  useEffect(() => {
    let ativo = true;
    const gameId = Number(id);
    if (!Number.isInteger(gameId)) {
      setEstado({ jogo: null, carregando: false, erro: tr('Jogo não encontrado.') });
      return;
    }
    (async () => {
      const { data: salvo } = await supabase.from('games').select('*').eq('igdb_id', gameId).maybeSingle();
      if (!ativo) return;
      // Ficha completa e já com plataformas (ids), arte do topo, trailer e empresas: não precisa da função
      const completo =
        salvo?.detailed &&
        !(salvo.platforms?.length && !salvo.platform_ids?.length) &&
        salvo.header_image_id != null &&
        salvo.trailer_youtube_id != null &&
        salvo.companies !== null;
      if (salvo) setEstado({ jogo: salvo, carregando: !salvo.detailed, erro: null });
      if (completo) return;
      const r = await carregarJogo(gameId);
      if (!ativo) return;
      if (r.jogo) setEstado({ jogo: r.jogo, carregando: false, erro: null });
      else setEstado({ jogo: salvo || null, carregando: false, erro: salvo ? null : r.erro || tr('Jogo não encontrado.') });
    })();
    return () => {
      ativo = false;
    };
  }, [id]);

  return estado;
}

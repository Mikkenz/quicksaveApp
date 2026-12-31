// Desenvolvedoras e publicadoras (supabase/migrations/035_desenvolvedoras.sql e a função "igdb").
import { supabase } from './supabase';
import { chamar } from './igdb';
import { nomeDoPais } from './paises';
import { tr } from './idioma';

/** Ficha, resumo e a primeira página de jogos de cada papel ('dev' = desenvolveu, 'pub' = publicou). */
export const carregarEmpresa = (id) => chamar({ acao: 'empresa', id: Number(id) });

export const jogosDaEmpresa = (id, { papel, ordem, inicio = 0 }) => chamar({ acao: 'empresa_jogos', id: Number(id), papel, ordem, inicio });

export async function buscarEmpresas(q) {
  const r = await chamar({ acao: 'buscar_empresas', q });
  return r.erro ? { erro: r.erro, itens: [] } : { itens: r.itens || [] };
}

/** As que a pessoa segue, em ordem alfabética. */
export async function minhasEmpresas() {
  const { data, error } = await supabase.rpc('my_companies');
  if (error) console.warn('my_companies:', error.message);
  return data || [];
}

export async function seguirEmpresa(id, seguir) {
  const { data, error } = await supabase.rpc('follow_company', { p_company: Number(id), p_on: seguir });
  if (!error) return { seguindo: data };
  if (error.message?.includes('limite_seguindo')) return { erro: tr('Você já segue 200 empresas, que é o máximo.') };
  console.warn('follow_company:', error.message);
  return { erro: tr('Não foi possível fazer isso agora. Tente de novo.') };
}

export const paisDaEmpresa = nomeDoPais;
export const urlLogo = (imageId) => (imageId ? `https://images.igdb.com/igdb/image/upload/t_logo_med/${imageId}.png` : null);

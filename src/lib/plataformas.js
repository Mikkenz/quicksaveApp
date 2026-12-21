// Plataformas (lista do IGDB guardada no banco) e as plataformas de cada pessoa.
import { supabase } from './supabase';
import { sincronizarPlataformas } from './igdb';
import { tr } from './idioma';

// As quatro da geração atual, sempre à mostra, com a cor de cada marca.
// O nome é o mesmo do IGDB; o id vem da tabela platforms.
export const PRINCIPAIS = [
  { nome: 'PC (Microsoft Windows)', rotulo: 'PC', cor: '#000000' },
  { nome: 'Xbox Series X|S', rotulo: 'Xbox Series', cor: '#107c10' },
  { nome: 'PlayStation 5', rotulo: 'PlayStation 5', cor: '#003791' },
  // Vermelho da Nintendo um pouco mais escuro para o texto branco ter contraste AA
  { nome: 'Nintendo Switch 2', rotulo: 'Switch 2', cor: '#cc0011' },
];

export const corDaMarca = (nome) => PRINCIPAIS.find((p) => p.nome === nome)?.cor || null;

/** Nome curto para os botões: "PS4" em vez de "PlayStation 4". */
export function rotuloPlataforma(p) {
  const principal = PRINCIPAIS.find((x) => x.nome === p?.name);
  if (principal) return principal.rotulo;
  return p?.abbreviation || p?.name || '';
}

let lista = null;

/** Todas as plataformas, em ordem: geração mais nova primeiro, depois nome. */
export async function listarPlataformas() {
  if (lista) return lista;
  const ler = () =>
    supabase.from('platforms').select('igdb_id, name, abbreviation, generation, platform_type').order('name');
  let { data } = await ler();
  if (!data?.length) {
    // Primeira vez: a função copia a lista do IGDB
    await sincronizarPlataformas();
    ({ data } = await ler());
  }
  if (!data?.length) return [];
  lista = [...data].sort((a, b) => (b.generation || 0) - (a.generation || 0) || a.name.localeCompare(b.name));
  return lista;
}

export async function minhasPlataformas(userId) {
  const { data } = await supabase.from('profiles').select('platforms').eq('id', userId).maybeSingle();
  return data?.platforms || [];
}

export async function salvarMinhasPlataformas(userId, ids) {
  const { error } = await supabase.from('profiles').update({ platforms: ids.slice(0, 30) }).eq('id', userId);
  if (error) {
    console.warn('salvarMinhasPlataformas:', error.message);
    return { erro: tr('Não foi possível salvar suas plataformas agora. Tente de novo.') };
  }
  return {};
}

/** Tira acentos e caixa para a busca ("playstation" acha "PlayStation"). */
export const normalizar = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

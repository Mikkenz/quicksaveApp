// Plataformas (lista do IGDB guardada no banco) e as plataformas de cada pessoa.
import { supabase } from './supabase';
import { sincronizarPlataformas } from './igdb';
import { tr } from './idioma';

// As quatro da geração atual, sempre à mostra, com a cor de cada marca.
// O nome e o id são os do IGDB.
export const PRINCIPAIS = [
  { id: 6, nome: 'PC (Microsoft Windows)', rotulo: 'PC', cor: '#000000' },
  { id: 169, nome: 'Xbox Series X|S', rotulo: 'Xbox Series', cor: '#107c10' },
  { id: 167, nome: 'PlayStation 5', rotulo: 'PlayStation 5', cor: '#003791' },
  // Vermelho da Nintendo um pouco mais escuro para o texto branco ter contraste AA
  { id: 508, nome: 'Nintendo Switch 2', rotulo: 'Switch 2', cor: '#cc0011' },
];

export const corDaMarca = (nome) => PRINCIPAIS.find((p) => p.nome === nome)?.cor || null;

export const corDaPlataforma = (id) => PRINCIPAIS.find((p) => p.id === id)?.cor || null;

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

// ---------------------------------------------------------------
// Plataformas de um registro: [{ id, name, hours }]. A primeira é a principal.
// No banco, a lista (platform_hours) só existe com duas ou mais; com uma, valem as colunas de sempre.
// ---------------------------------------------------------------
export const MAX_PLATAFORMAS = 10;

export function plataformasDoRegistro(r) {
  if (r?.platform_hours?.length) return r.platform_hours;
  if (!r || (!r.platform && r.hours_played == null)) return [];
  return [{ id: r.platform_id ?? null, name: r.platform || null, hours: r.hours_played ?? null }];
}

/** "Switch 2 + Xbox Series" */
export const nomesPlataformas = (r) => plataformasDoRegistro(r).map((p) => p.name).filter(Boolean).join(' + ');

/** Soma das horas, ou null se nenhuma plataforma tem horas. */
export const somaHoras = (lista) => (lista.some((p) => p.hours != null) ? lista.reduce((t, p) => t + (p.hours || 0), 0) : null);

/** Colunas do registro para salvar. tinhaLista: o registro já tinha duas ou mais plataformas. */
export function camposPlataformas(lista, tinhaLista) {
  const campos = {
    platform: lista[0]?.name ?? null,
    platform_id: lista[0]?.id ?? null,
    hours_played: somaHoras(lista),
  };
  if (lista.length > 1) campos.platform_hours = lista.map(({ id, name, hours }) => ({ id, name, hours }));
  else if (tinhaLista) campos.platform_hours = null;
  return campos;
}

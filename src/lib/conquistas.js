// Conquistas do app, missões da semana e moedas (supabase/migrations/038_conquistas.sql).
// Quem confere e paga é o banco; aqui só mostramos.
import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { ingles, tr } from './idioma';

export const MAX_DESTAQUES = 3;

export const CATEGORIAS = [
  { valor: 'registrar', rotulo: tr('Registrar jogos') },
  { valor: 'zerar', rotulo: tr('Zerar jogos') },
  { valor: 'horas', rotulo: tr('Horas jogadas') },
  { valor: 'variedade', rotulo: tr('Variedade') },
  { valor: 'reviews', rotulo: tr('Reviews') },
  { valor: 'social', rotulo: tr('Social') },
];

// Os textos vêm do banco nos dois idiomas. Secreta ainda não liberada vem sem nome.
const traduzir = (a) => ({
  ...a,
  nome: (ingles ? a.name_en : a.name_pt) || tr('Conquista secreta'),
  descricao: (ingles ? a.description_en : a.description_pt) || null,
});

let atual = null; // { moedas, primeira, conquistas, missoes }
const ouvintes = new Set();

function guardar(novo) {
  atual = novo;
  ouvintes.forEach((f) => f(atual));
}

/** Pede ao banco para conferir o que foi liberado. Sem resposta, fica como estava. */
export async function conferirConquistas() {
  const { data, error } = await supabase.rpc('my_achievements');
  if (error || !data) {
    if (error) console.warn('my_achievements:', error.message);
    return;
  }
  guardar({
    moedas: data.coins,
    primeira: data.first,
    conquistas: data.achievements.map(traduzir),
    missoes: data.missions.map(traduzir),
  });
}

// Várias ações seguidas (salvar a semana, pôr jogos numa lista) viram uma conferência só
let espera = null;
export function conferirDepois() {
  clearTimeout(espera);
  espera = setTimeout(conferirConquistas, 700);
}

/** Saiu da conta: a próxima pessoa não pode ver as conquistas desta. */
export function esquecerConquistas() {
  clearTimeout(espera);
  guardar(null);
}

/** As suas conquistas, ou null enquanto não chegaram. */
export function useConquistas() {
  const [valor, setValor] = useState(atual);
  useEffect(() => {
    setValor(atual);
    ouvintes.add(setValor);
    return () => ouvintes.delete(setValor);
  }, []);
  return valor;
}

export async function marcarVistas(ids) {
  if (atual) {
    guardar({ ...atual, primeira: false, conquistas: atual.conquistas.map((c) => (ids.includes(c.id) ? { ...c, new: false } : c)) });
  }
  const { error } = await supabase.rpc('see_achievements', { p_ids: ids });
  if (error) console.warn('see_achievements:', error.message);
}

/** As destacadas, na ordem; sem nenhuma, as três mais recentes. */
export function destaques(conquistas) {
  const liberadas = conquistas.filter((c) => c.unlocked_at);
  const fixas = liberadas.filter((c) => c.pin).sort((a, b) => a.pin - b.pin);
  if (fixas.length) return fixas;
  return [...liberadas].sort((a, b) => String(b.unlocked_at).localeCompare(String(a.unlocked_at))).slice(0, MAX_DESTAQUES);
}

/** Destaca ou tira do destaque. Devolve { erro } se não der. */
export async function alternarDestaque(id) {
  if (!atual) return {};
  const antes = atual;
  const fixas = antes.conquistas.filter((c) => c.pin).sort((a, b) => a.pin - b.pin).map((c) => c.id);
  const ids = fixas.includes(id) ? fixas.filter((x) => x !== id) : [...fixas, id];
  if (ids.length > MAX_DESTAQUES) return { erro: tr('Dá para destacar até 3 conquistas.') };
  guardar({ ...antes, conquistas: antes.conquistas.map((c) => ({ ...c, pin: ids.indexOf(c.id) + 1 || null })) });
  const { error } = await supabase.rpc('pin_achievements', { p_ids: ids });
  if (error) {
    console.warn('pin_achievements:', error.message);
    await conferirConquistas();
    return { erro: tr('Não foi possível salvar agora. Tente de novo.') };
  }
  return {};
}

/** Conquistas liberadas de outra pessoa: { total, conquistas }, ou null se você não pode ver. */
export async function conquistasDaPessoa(userId) {
  const { data, error } = await supabase.rpc('person_achievements', { p_user: userId });
  if (error) console.warn('person_achievements:', error.message);
  if (!data) return null;
  return { total: data.total, conquistas: data.achievements.map(traduzir) };
}

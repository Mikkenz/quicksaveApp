// Gêneros das comunidades. Os valores são os mesmos do banco (supabase/migrations/029_generos_comunidades.sql).
// Ícones: Tabler Icons, licença MIT, Copyright (c) 2020-2026 Paweł Kuna (https://tabler.io/icons).
import { normalizar } from './plataformas';
import { tr } from './idioma';

const circulo = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

export const GENEROS_COMUNIDADE = [
  { valor: 'terror', rotulo: tr('Terror'), tracos: 'M5 11a7 7 0 0 1 14 0v7a1.78 1.78 0 0 1 -3.1 1.4a1.65 1.65 0 0 0 -2.6 0a1.65 1.65 0 0 1 -2.6 0a1.65 1.65 0 0 0 -2.6 0a1.78 1.78 0 0 1 -3.1 -1.4v-7M10 10l.01 0M14 10l.01 0M10 14a3.5 3.5 0 0 0 4 0' },
  { valor: 'rpg', rotulo: tr('RPG'), tracos: 'M20 4v5l-9 7l-4 4l-3 -3l4 -4l7 -9l5 0M6.5 11.5l6 6' },
  { valor: 'acao', rotulo: tr('Ação'), tracos: 'M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11' },
  { valor: 'aventura', rotulo: tr('Aventura'), tracos: 'M3 7l6 -3l6 3l6 -3v13l-6 3l-6 -3l-6 3v-13M9 4v13M15 7v13' },
  { valor: 'tiro', rotulo: tr('Tiro'), tracos: circulo(12, 12, 1) + circulo(12, 12, 5) + circulo(12, 12, 9) },
  { valor: 'luta', rotulo: tr('Luta'), tracos: 'M3 9l4.5 1l3 2.5M13 21v-8l3 -5.5M8 4.5l4 2l4 1l4 3.5l-2 3.5' + circulo(17, 5, 2) },
  { valor: 'plataforma', rotulo: tr('Plataforma#genero'), tracos: 'M22 6h-5v5h-5v5h-5v5h-5M6 10v-7M3 6l3 -3l3 3' },
  { valor: 'corrida', rotulo: tr('Corrida'), tracos: circulo(12, 12, 9) + circulo(12, 12, 2) + 'M12 14l0 7M10 12l-6.75 -2M14 12l6.75 -2' },
  { valor: 'esporte', rotulo: tr('Esporte'), tracos: circulo(12, 12, 9) + 'M12 7l4.76 3.45l-1.76 5.55h-6l-1.76 -5.55l4.76 -3.45M12 7v-4m3 13l2.5 3m-.74 -8.55l3.74 -1.45m-11.44 7.05l-2.56 2.95m.74 -8.55l-3.74 -1.45' },
  { valor: 'estrategia', rotulo: tr('Estratégia'), tracos: 'M8 16l-1.447 .724a1 1 0 0 0 -.553 .894v2.382h12v-2.382a1 1 0 0 0 -.553 -.894l-1.447 -.724h-8M9 3l1 3l-3.491 2.148a1 1 0 0 0 .524 1.852h2.967l-2.073 6h7.961l.112 -5c0 -3 -1.09 -5.983 -4 -7c-1.94 -.678 -2.94 -1.011 -3 -1' },
  { valor: 'simulacao', rotulo: tr('Simulação'), tracos: 'M16 10h4a2 2 0 0 1 0 4h-4l-4 7h-3l2 -7h-4l-2 2h-3l2 -4l-2 -4h3l2 2h4l-2 -7h3l4 7' },
  { valor: 'puzzle', rotulo: tr('Puzzle'), tracos: 'M4 7h3a1 1 0 0 0 1 -1v-1a2 2 0 0 1 4 0v1a1 1 0 0 0 1 1h3a1 1 0 0 1 1 1v3a1 1 0 0 0 1 1h1a2 2 0 0 1 0 4h-1a1 1 0 0 0 -1 1v3a1 1 0 0 1 -1 1h-3a1 1 0 0 1 -1 -1v-1a2 2 0 0 0 -4 0v1a1 1 0 0 1 -1 1h-3a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1h1a2 2 0 0 0 0 -4h-1a1 1 0 0 1 -1 -1v-3a1 1 0 0 1 1 -1' },
  { valor: 'sobrevivencia', rotulo: tr('Sobrevivência'), tracos: 'M4 21l16 -4M20 21l-16 -4M12 15a4 4 0 0 0 4 -4c0 -3 -2 -3 -2 -8c-4 2 -6 5 -6 8a4 4 0 0 0 4 4' },
  { valor: 'roguelike', rotulo: tr('Roguelike'), tracos: 'M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14' + [[8.5, 8.5], [15.5, 8.5], [15.5, 15.5], [8.5, 15.5], [12, 12]].map(([x, y]) => circulo(x, y, 0.5)).join('') },
  { valor: 'metroidvania', rotulo: tr('Metroidvania'), tracos: 'M14 12v.01M3 21h18M6 21v-16a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v16' },
  { valor: 'ritmo', rotulo: tr('Ritmo'), tracos: circulo(6, 17, 3) + circulo(16, 17, 3) + 'M9 17v-13h10v13M9 8h10' },
  { valor: 'coop', rotulo: tr('Co-op'), tracos: circulo(9, 7, 4) + 'M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0 -3 -3.85' },
  { valor: 'multiplayer', rotulo: tr('Multiplayer'), tracos: circulo(12, 12, 9) + 'M3.6 9h16.8M3.6 15h16.8M11.5 3a17 17 0 0 0 0 18M12.5 3a17 17 0 0 1 0 18' },
  { valor: 'rankeado', rotulo: tr('Rankeado'), tracos: 'M8 21l8 0M12 17l0 4M7 4l10 0M17 4v8a5 5 0 0 1 -10 0v-8' + circulo(5, 9, 2) + circulo(19, 9, 2) },
  { valor: 'mmo', rotulo: tr('MMO'), tracos: 'M15 19v-2a3 3 0 0 0 -6 0v2a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-14h4v3h3v-3h4v3h3v-3h4v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1M3 11l18 0' },
  { valor: 'speedrun', rotulo: tr('Speedrun'), tracos: circulo(12, 13, 7) + 'M14.5 10.5l-2.5 2.5M17 8l1 -1M14 3h-4' },
  { valor: 'conquistas', rotulo: tr('Conquistas'), tracos: 'M12 4v3m-4 -3v6m8 -6v6M12 18.5l-3 1.5l.5 -3.5l-2 -2l3 -.5l1.5 -3l1.5 3l3 .5l-2 2l.5 3.5l-3 -1.5' },
  { valor: 'indie', rotulo: tr('Indie'), tracos: 'M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3M9.7 17l4.6 0' },
  { valor: 'geral', rotulo: tr('Geral#genero'), tracos: 'M21 14l-3 -3h-7a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1h9a1 1 0 0 1 1 1v10M14 15v2a1 1 0 0 1 -1 1h-7l-3 3v-10a1 1 0 0 1 1 -1h2' },
];

export const generoDe = (valor) => GENEROS_COMUNIDADE.find((g) => g.valor === valor) || null;

/** Gêneros com o texto no nome, sem contar acentos ("acao" acha "Ação"). */
export function filtrarGeneros(texto) {
  const termo = normalizar(texto.trim());
  return termo ? GENEROS_COMUNIDADE.filter((g) => normalizar(g.rotulo).includes(termo)) : GENEROS_COMUNIDADE;
}

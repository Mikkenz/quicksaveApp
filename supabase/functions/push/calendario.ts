// Uma vez por dia: refaz o calendário de lançamentos do app (tabela releases) com os dados do IGDB.
import { criarIgdb, ehAdulto, empresasDoJogo, TEMA_EROTICO, TIPOS_DLC } from '../_shared/igdb.ts';
import { diaDeHoje } from './lancamentos.ts';

const DIA = 86_400;
const DIAS_ANTES = 31;
const DIAS_DEPOIS = 190;
const POR_CONSULTA = 500; // máximo do IGDB
const MAX_CONSULTAS = 60;
const POR_GRAVACAO = 500;
// PC, PS4, PS5, Xbox One, Xbox Series, Switch e Switch 2
const PLATAFORMAS = [6, 48, 167, 49, 169, 130, 508];
// O mesmo jogo pode ter uma data por região: vale a primeira desta lista que existir
const REGIOES = ['worldwide', 'brazil', 'north_america', 'europe'];
// Teste fechado, beta, cancelado e fora do ar não são lançamento
const STATUS_FORA = /alpha|beta|cancel|offline/i;

const CAMPOS = `date, platform, game.name, game.cover.image_id, game.first_release_date, game.game_type, game.version_parent,
  game.hypes, game.genres.name, game.themes.id, game.themes.name, game.involved_companies.developer, game.involved_companies.publisher,
  game.involved_companies.porting, game.involved_companies.company.name`;
// Sem a classificação não dá para esconder os jogos 18+: se o IGDB a recusar, fica o calendário do dia anterior
const SO_CLASSIFICACAO = ', game.age_ratings.rating_category.rating';
const CAMPOS_EXTRAS = `${SO_CLASSIFICACAO}, status.name, release_region.region`;

const emData = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);

/** Junta as datas do IGDB em uma linha por jogo e por dia. */
export function montarLancamentos(datas: any[]) {
  const pesoRegiao = (d: any) => {
    const i = REGIOES.indexOf(String(d.release_region?.region ?? 'worldwide').toLowerCase());
    return i < 0 ? REGIOES.length : i;
  };
  // Uma data por jogo e plataforma
  const escolhidas = new Map<string, any>();
  for (const d of datas) {
    const g = d?.game;
    if (!g?.name || !Number.isInteger(g.id) || !Number.isInteger(d.platform) || typeof d.date !== 'number') continue;
    if (g.version_parent || STATUS_FORA.test(d.status?.name ?? '')) continue;
    if ((g.themes ?? []).some((t: any) => t.id === TEMA_EROTICO)) continue;
    const chave = `${g.id}|${d.platform}`;
    const atual = escolhidas.get(chave);
    if (!atual || pesoRegiao(d) < pesoRegiao(atual) || (pesoRegiao(d) === pesoRegiao(atual) && d.date < atual.date)) escolhidas.set(chave, d);
  }
  const linhas = new Map<string, any>();
  for (const d of escolhidas.values()) {
    const g = d.game;
    const day = emData(d.date);
    const chave = `${g.id}|${day}`;
    const linha = linhas.get(chave);
    if (linha) {
      linha.platform_ids.push(d.platform);
      continue;
    }
    const empresas = empresasDoJogo(g).sort((a, b) => Number(b.dev) - Number(a.dev));
    const genres = (g.genres ?? []).map((x: any) => x.name).filter(Boolean);
    linhas.set(chave, {
      game_id: g.id,
      day,
      name: String(g.name).slice(0, 200),
      cover_image_id: g.cover?.image_id ?? null,
      first_release: g.first_release_date ? emData(g.first_release_date) : null,
      platform_ids: [d.platform],
      genres: genres.slice(0, 6),
      tags: [...new Set([...genres, ...(g.themes ?? []).map((x: any) => x.name).filter(Boolean)])],
      developer: empresas[0]?.name ?? null,
      company_ids: empresas.map((e) => e.id),
      hypes: Number.isInteger(g.hypes) ? g.hypes : 0,
      dlc: TIPOS_DLC.has(g.game_type),
      adult: ehAdulto(g),
    });
  }
  return [...linhas.values()];
}

export async function atualizarCalendario(admin: any) {
  const { igdb } = criarIgdb(admin);
  const inicio = new Date().toISOString();
  const hoje = diaDeHoje();
  const resto = (i: number) =>
    `where date >= ${hoje - DIAS_ANTES * DIA} & date < ${hoje + DIAS_DEPOIS * DIA} & date_format = 0 & platform = (${PLATAFORMAS.join(',')}); sort id asc; limit ${POR_CONSULTA}; offset ${i * POR_CONSULTA};`;

  let extras = CAMPOS_EXTRAS;
  const datas: any[] = [];
  let completo = false;
  for (let i = 0; i < MAX_CONSULTAS && !completo; i++) {
    let pagina: any[];
    try {
      pagina = await igdb('release_dates', `fields ${CAMPOS}${extras}; ${resto(i)}`);
    } catch (e) {
      if (extras === SO_CLASSIFICACAO || !String((e as Error).message).includes('400')) throw e;
      console.warn('calendário: status ou região recusados, buscando sem eles');
      extras = SO_CLASSIFICACAO;
      i--;
      continue;
    }
    datas.push(...pagina);
    completo = pagina.length < POR_CONSULTA;
  }

  const linhas = montarLancamentos(datas).map((l) => ({ ...l, synced_at: inicio }));
  for (let i = 0; i < linhas.length; i += POR_GRAVACAO) {
    const { error } = await admin.from('releases').upsert(linhas.slice(i, i + POR_GRAVACAO), { onConflict: 'game_id,day' });
    if (error) throw new Error(`releases: ${error.message}`);
  }
  // O que não veio desta vez mudou de data ou ficou velho. Só apaga se a lista veio inteira
  if (completo && linhas.length) {
    const { error } = await admin.from('releases').delete().lt('synced_at', inicio);
    if (error) throw new Error(`releases: apagar: ${error.message}`);
  } else console.warn(`calendário: lista incompleta (${datas.length} datas), nada foi apagado`);
  return linhas.length;
}

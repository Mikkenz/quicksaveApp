// Uma vez por dia: avisa quem marcou "Quero jogar" nos jogos que saíram, e quem segue a desenvolvedora ou a publicadora.
import { criarIgdb, ehAdulto, ehJogoValido, empresasDoJogo, formatar } from '../_shared/igdb.ts';

const DIA = 86_400;
const EMPRESAS_POR_CONSULTA = 200;
const DATA_EXATA = 0; // no IGDB, date_format 0 = dia, mês e ano; os outros são só mês, trimestre ou ano

/** O começo do dia de hoje em Brasília, do jeito que o IGDB guarda as datas (meia-noite UTC). */
export function diaDeHoje(agora = new Date()) {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
  return Date.parse(`${hoje}T00:00:00Z`) / 1000;
}

/** Só jogos com o dia certo do primeiro lançamento: "2026" fica guardado como 31/12/2026 e não pode virar aviso. */
export function saiuMesmo(x: any): boolean {
  return (x.release_dates ?? []).some((d: any) => d?.date === x.first_release_date && d.date_format === DATA_EXATA);
}

/** Quem marcou "Quero jogar" primeiro; quem também segue a empresa não recebe de novo. */
export async function avisarLancamentos(admin: any) {
  const { data: daLista, error } = await admin.rpc('notify_wishlist_releases');
  if (error) console.error('notify_wishlist_releases:', error.message);
  return Number(daLista ?? 0) + (await avisarSeguidores(admin));
}

async function avisarSeguidores(admin: any) {
  const { data: seguidas, error } = await admin.rpc('followed_companies');
  if (error) throw new Error(`followed_companies: ${error.message}`);
  const ids: number[] = seguidas ?? [];
  if (!ids.length) return 0;

  const { consultarJogos } = criarIgdb(admin);
  // Hoje e ontem: se a chamada de um dia falhar, a do dia seguinte recupera. Ninguém recebe o mesmo jogo duas vezes
  const hoje = diaDeHoje();
  const jogos = new Map<number, any>();
  for (let i = 0; i < ids.length; i += EMPRESAS_POR_CONSULTA) {
    const lote = ids.slice(i, i + EMPRESAS_POR_CONSULTA).join(',');
    const brutos = await consultarJogos(
      ', release_dates.date, release_dates.date_format',
      `where first_release_date >= ${hoje - DIA} & first_release_date < ${hoje + DIA} & involved_companies.company = (${lote}) & version_parent = null; limit 500;`,
    );
    brutos.filter((x) => ehJogoValido(x) && saiuMesmo(x)).forEach((x) => jogos.set(x.id, x));
  }
  if (!jogos.size) return 0;

  const lista = [...jogos.values()];
  const { error: erroJogos } = await admin.from('games').upsert(lista.map((x) => formatar(x, false)), { onConflict: 'igdb_id' });
  if (erroJogos) throw new Error(`games: ${erroJogos.message}`);
  // Desenvolvedora antes da publicadora: quem segue as duas recebe um aviso só, em nome de quem fez o jogo
  const itens = lista.flatMap((x) =>
    empresasDoJogo(x).map((e) => ({ game_id: x.id, company_id: e.id, rank: e.dev ? 1 : 2, adult: ehAdulto(x) })),
  );
  const { data: criados, error: erroAvisos } = await admin.rpc('notify_company_releases', { p_items: itens });
  if (erroAvisos) throw new Error(`notify_company_releases: ${erroAvisos.message}`);
  return Number(criados ?? 0);
}

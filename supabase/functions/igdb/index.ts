// Edge Function "igdb": única porta do app para o IGDB.
// - Só aceita quem está logado (verify_jwt ligado + conferência do usuário).
// - Guarda o token da Twitch, as buscas (24 h) e os jogos (tabela games).
// - Limita as buscas por pessoa e tenta de novo se o IGDB pedir para esperar.
// - Guarda as plataformas do IGDB e escolhe a sugestão do dia ("O que jogar hoje").
// - Escolhe os jogos de "O que jogar" pelas respostas da pessoa (jogar.ts).
// - Consulta os preços da aba "Loja" no GG.deals (loja.ts).
// - Escolhe os jogos de "Parecidos com esse", na página do jogo (parecidos.ts).
// - Monta a página e a busca de desenvolvedoras e publicadoras (empresas.ts).
// Segredos necessários (Supabase > Edge Functions > Secrets): TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET e GGDEALS_API_KEY.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { criarConsulta, descobrirPaginas, idsDaSteam, precosDasPaginas, versoesDoJogo } from './loja.ts';
import { type Candidato, escolher, filtroIgdb, horasDoTempo, lerPedido } from './jogar.ts';
import { escolherParecidos } from './parecidos.ts';
import { criarIgdb, ehAdulto, ehJogoValido, formatar, resultadosDaBusca } from '../_shared/igdb.ts';
import { CAMPOS_EMPRESA, type JogoDaEmpresa, jogoDaEmpresa, montarEmpresa, ordenarEmpresas, paginaDeJogos } from './empresas.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const BUSCAS_POR_MINUTO = 30;
const CACHE_BUSCA_MS = 24 * 60 * 60 * 1000;
const CACHE_JOGO_MS = 7 * 24 * 60 * 60 * 1000;

function chaveSecreta(): string {
  try {
    const chaves = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    if (chaves.default) return chaves.default;
  } catch {
    /* usa a chave antiga abaixo */
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, chaveSecreta(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { igdb, consultarJogos } = criarIgdb(admin);

function resposta(dados: unknown, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

const limpar = (s: string) => s.replace(/\\/g, ' ').replace(/"/g, ' ').replace(/[;\r\n]/g, ' ').trim();

/** A maior arte oficial; sem arte, a primeira captura de tela. */
function arteDoTopo(x: any): string {
  const valida = (i: any) => typeof i?.image_id === 'string' && /^[a-z0-9]{1,40}$/.test(i.image_id);
  const artes = (x.artworks ?? []).filter(valida);
  if (artes.length) {
    const area = (a: any) => (a.width ?? 0) * (a.height ?? 0);
    return [...artes].sort((a, b) => area(b) - area(a))[0].image_id;
  }
  return (x.screenshots ?? []).find(valida)?.image_id ?? '';
}

/** O vídeo chamado "Trailer" (o oficial, de preferência); senão, o primeiro da lista. */
function trailerDoJogo(x: any): string {
  const videos = (x.videos ?? []).filter((v: any) => typeof v?.video_id === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(v.video_id));
  const nome = (v: any) => String(v.name ?? '').toLowerCase();
  const escolhido =
    videos.find((v: any) => nome(v) === 'trailer') ??
    videos.find((v: any) => nome(v).includes('launch trailer')) ??
    videos.find((v: any) => nome(v).includes('trailer')) ??
    videos[0];
  return escolhido?.video_id ?? '';
}

// ---------- ações ----------
// Muda quando o filtro da busca muda, para não usar as listas guardadas com a regra antiga
const VERSAO_BUSCA = 'v2:';

async function buscar(qBruto: string, userId: string) {
  const q = limpar(String(qBruto ?? '')).toLowerCase().slice(0, 60);
  if (q.length < 2) return { itens: [] };

  const chave = VERSAO_BUSCA + q;
  const { data: cache } = await admin.from('igdb_search_cache').select('results, fetched_at').eq('q', chave).maybeSingle();
  if (cache && Date.now() - new Date(cache.fetched_at).getTime() < CACHE_BUSCA_MS) {
    return { itens: cache.results, cache: true };
  }

  const { data: dentro } = await admin.rpc('igdb_rate_hit', { p_user: userId, p_max: BUSCAS_POR_MINUTO });
  if (dentro === false) return { erro: 'limite', mensagem: 'Muitas buscas em pouco tempo. Espere um minuto.' };

  const brutos = await consultarJogos(', version_parent', `search "${q}"; limit 30;`);
  const itens = resultadosDaBusca(brutos).slice(0, 20).map((x) => formatar(x, false));

  if (itens.length) {
    // Grava os jogos (sem apagar a ficha completa de quem já tinha)
    await admin.from('games').upsert(itens, { onConflict: 'igdb_id', ignoreDuplicates: false });
  }
  await admin.from('igdb_search_cache').upsert({ q: chave, results: itens, fetched_at: new Date().toISOString() });
  return { itens };
}

async function jogo(idBruto: unknown, userId: string) {
  const id = Number(idBruto);
  if (!Number.isInteger(id) || id <= 0) return { erro: 'id_invalido' };

  const { data: salvo } = await admin.from('games').select('*').eq('igdb_id', id).maybeSingle();
  // Fichas guardadas antes da 0.2.0 não têm os ids das plataformas: essas buscam de novo
  const semIds = salvo?.platforms?.length && !salvo?.platform_ids?.length;
  // E as de antes da etapa 5 não têm a arte do topo nem o trailer
  const semTopo = salvo?.header_image_id === null || salvo?.trailer_youtube_id === null;
  // As de antes da 035 não têm as empresas (undefined = a 035 ainda não rodou)
  const semEmpresas = salvo?.companies === null;
  if (salvo?.detailed && !semIds && !semTopo && !semEmpresas && Date.now() - new Date(salvo.fetched_at).getTime() < CACHE_JOGO_MS) {
    return { jogo: salvo };
  }

  const { data: dentro } = await admin.rpc('igdb_rate_hit', { p_user: userId, p_max: BUSCAS_POR_MINUTO });
  if (dentro === false) {
    return salvo ? { jogo: salvo } : { erro: 'limite', mensagem: 'Muitos pedidos em pouco tempo. Espere um minuto.' };
  }

  const [x] = await consultarJogos(
    ', summary, similar_games, artworks.image_id, artworks.width, artworks.height, screenshots.image_id, videos.video_id, videos.name',
    `where id = ${id}; limit 1;`,
  );
  if (!x) return salvo ? { jogo: salvo } : { erro: 'nao_encontrado' };
  // Arte do topo e trailer só vêm aqui, na ficha da página do jogo ('' = o IGDB não tem)
  const linha = { ...formatar(x, true), header_image_id: arteDoTopo(x), trailer_youtube_id: trailerDoJogo(x) };
  const { data } = await admin.from('games').upsert(linha, { onConflict: 'igdb_id' }).select('*').single();
  return { jogo: data ?? linha };
}

// ---------- capas (artes oficiais, para a capa pessoal do registro) ----------
async function capas(idBruto: unknown, userId: string) {
  const id = Number(idBruto);
  if (!Number.isInteger(id) || id <= 0) return { erro: 'id_invalido' };
  const { data: dentro } = await admin.rpc('igdb_rate_hit', { p_user: userId, p_max: BUSCAS_POR_MINUTO });
  if (dentro === false) return { erro: 'limite', mensagem: 'Muitos pedidos em pouco tempo. Espere um minuto.' };
  const brutos = await igdb('artworks', `fields image_id, width, height; where game = ${id}; limit 12;`);
  // As maiores primeiro (ficam melhores cortadas no formato da capa)
  const ids = brutos
    .filter((a: any) => typeof a.image_id === 'string' && /^[a-z0-9]{1,40}$/.test(a.image_id))
    .sort((a: any, b: any) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0))
    .map((a: any) => a.image_id)
    .slice(0, 4);
  return { capas: ids };
}

// ---------- parecidos (página do jogo) ----------
const COLUNAS_PARECIDOS = 'igdb_id, name, cover_image_id, genres, total_rating, adult';

async function parecidos(idBruto: unknown, userId: string) {
  const id = Number(idBruto);
  if (!Number.isInteger(id) || id <= 0) return { erro: 'id_invalido' };
  const [{ data: g, error: e1 }, { data: privado, error: e2 }] = await Promise.all([
    admin.from('games').select('genres, similar_ids').eq('igdb_id', id).maybeSingle(),
    admin.from('profile_private').select('birth_date').eq('id', userId).maybeSingle(),
  ]);
  // Sem a data de nascimento não dá para esconder os jogos adultos: melhor não mostrar nada
  const erro = e1 ?? e2;
  if (erro) {
    console.error('parecidos:', erro.message);
    return { itens: [] };
  }
  const ids: number[] = (g?.similar_ids ?? []).filter((n: number) => n !== id);
  if (!ids.length) return { itens: [] };

  const { data: salvos } = await admin.from('games').select(COLUNAS_PARECIDOS).in('igdb_id', ids);
  const mapa = new Map<number, any>((salvos ?? []).map((x: any) => [x.igdb_id, x]));
  const faltam = ids.filter((n) => !mapa.has(n));
  if (faltam.length) {
    const { data: dentro } = await admin.rpc('igdb_rate_hit', { p_user: userId, p_max: BUSCAS_POR_MINUTO });
    if (dentro !== false) {
      const brutos = await consultarJogos('', `where id = (${faltam.join(',')}); limit ${faltam.length};`);
      const itens = brutos.filter(ehJogoValido).map((x) => formatar(x, false));
      if (itens.length) await admin.from('games').upsert(itens, { onConflict: 'igdb_id' });
      itens.forEach((x) => mapa.set(x.igdb_id, x));
      // DLCs e afins não são gravados: saem da lista para não consultar o IGDB a cada visita
      if (itens.length < faltam.length) {
        await admin.from('games').update({ similar_ids: ids.filter((n) => mapa.has(n)) }).eq('igdb_id', id);
      }
    }
  }
  const lista = ids.map((n) => mapa.get(n)).filter(Boolean);
  return { itens: escolherParecidos(g?.genres ?? [], lista, menorDeIdade(privado?.birth_date)) };
}

// ---------- desenvolvedoras e publicadoras ----------
const EMPRESA_VALIDADE_MS = 7 * 24 * 60 * 60 * 1000;
const JOGOS_POR_CONSULTA = 500; // máximo do IGDB
const MAX_CONSULTAS_JOGOS = 5;

/** A empresa guardada no banco; sem ela (ou com mais de 7 dias), busca no IGDB com todos os jogos. */
async function carregarEmpresa(id: number, userId: string) {
  const { data: salva, error } = await admin.from('companies').select('*').eq('igdb_id', id).maybeSingle();
  if (error) throw new Error(`banco: companies: ${error.message}`);
  if (salva && Date.now() - new Date(salva.fetched_at).getTime() < EMPRESA_VALIDADE_MS) return salva;

  const { data: dentro } = await admin.rpc('igdb_rate_hit', { p_user: userId, p_max: BUSCAS_POR_MINUTO });
  if (dentro === false) return salva ?? { limite: true };
  try {
    const [x] = await igdb('companies', `fields ${CAMPOS_EMPRESA}; where id = ${id}; limit 1;`);
    if (!x?.name) return salva ?? null;
    const jogos: JogoDaEmpresa[] = [];
    for (let i = 0; i < MAX_CONSULTAS_JOGOS; i++) {
      const brutos = await consultarJogos(
        ', total_rating_count, hypes, release_dates.date, release_dates.date_format',
        `where involved_companies.company = (${id}) & version_parent = null; sort id asc; limit ${JOGOS_POR_CONSULTA}; offset ${i * JOGOS_POR_CONSULTA};`,
      );
      jogos.push(...brutos.filter(ehJogoValido).map((b) => jogoDaEmpresa(b, id, ehAdulto(b))).filter((j) => j !== null));
      if (brutos.length < JOGOS_POR_CONSULTA) break;
    }
    const linha = {
      ...montarEmpresa(x),
      games: jogos,
      developed: jogos.filter((j) => j.dev).map((j) => j.id),
      published: jogos.filter((j) => j.pub).map((j) => j.id),
      fetched_at: new Date().toISOString(),
    };
    const { error: erroGravar } = await admin.from('companies').upsert(linha, { onConflict: 'igdb_id' });
    if (erroGravar) console.error('empresa: gravar:', erroGravar.message);
    console.log(`empresa: ${id}, ${jogos.length} jogos`);
    return linha;
  } catch (e) {
    if (!salva) throw e;
    console.warn('empresa: IGDB falhou, usando a guardada:', (e as Error).message);
    return salva;
  }
}

/** Menores não veem jogos adultos. Sem conseguir ler a data de nascimento, esconde também. */
async function escondeAdultos(userId: string) {
  const { data, error } = await admin.from('profile_private').select('birth_date').eq('id', userId).maybeSingle();
  if (error) console.error('empresa: idade:', error.message);
  return !!error || menorDeIdade(data?.birth_date);
}

async function empresa(idBruto: unknown, userId: string) {
  const id = Number(idBruto);
  if (!Number.isInteger(id) || id <= 0) return { erro: 'id_invalido' };
  const [e, semAdultos] = await Promise.all([carregarEmpresa(id, userId), escondeAdultos(userId)]);
  if (!e) return { erro: 'nao_encontrado', mensagem: 'Desenvolvedora não encontrada.' };
  if (e.limite) return { erro: 'limite', mensagem: 'Muitos pedidos em pouco tempo. Espere um minuto.' };
  const { data: resumo, error } = await admin.rpc('company_summary', { p_company: id, p_user: userId });
  if (error) console.error('empresa: resumo:', error.message);
  const { games, developed: _d, published: _p, fetched_at: _f, ...ficha } = e;
  const abre = (papel: 'dev' | 'pub') => paginaDeJogos(games, { papel, ordem: 'populares', inicio: 0, semAdultos });
  return { empresa: ficha, resumo: resumo ?? {}, dev: abre('dev'), pub: abre('pub') };
}

async function empresaJogos(corpo: any, userId: string) {
  const id = Number(corpo.id);
  if (!Number.isInteger(id) || id <= 0) return { erro: 'id_invalido' };
  const [e, semAdultos] = await Promise.all([carregarEmpresa(id, userId), escondeAdultos(userId)]);
  if (!e || e.limite) return { erro: 'limite', mensagem: 'Muitos pedidos em pouco tempo. Espere um minuto.' };
  return paginaDeJogos(e.games, { papel: corpo.papel === 'pub' ? 'pub' : 'dev', ordem: String(corpo.ordem), inicio: Number(corpo.inicio) || 0, semAdultos });
}

async function buscarEmpresas(qBruto: string, userId: string) {
  // O "*" é o curinga do IGDB
  const q = limpar(String(qBruto ?? '').replace(/\*/g, ' ')).toLowerCase().slice(0, 60);
  if (q.length < 2) return { itens: [] };
  // Em maiúsculas para nunca bater com uma busca de jogo, que é sempre em minúsculas
  const chave = `EMPRESA:${q}`;
  const { data: cache } = await admin.from('igdb_search_cache').select('results, fetched_at').eq('q', chave).maybeSingle();
  if (cache && Date.now() - new Date(cache.fetched_at).getTime() < CACHE_BUSCA_MS) return { itens: cache.results };

  const { data: dentro } = await admin.rpc('igdb_rate_hit', { p_user: userId, p_max: BUSCAS_POR_MINUTO });
  if (dentro === false) return { erro: 'limite', mensagem: 'Muitas buscas em pouco tempo. Espere um minuto.' };
  const brutos = await igdb('companies', `fields name, country, logo.image_id, developed, published; where name ~ *"${q}"*; limit 500;`);
  const itens = ordenarEmpresas(brutos, q);
  await admin.from('igdb_search_cache').upsert({ q: chave, results: itens, fetched_at: new Date().toISOString() });
  return { itens };
}

// ---------- loja (preços do GG.deals) ----------
const LOJA_VALIDADE_MS = 30 * 24 * 60 * 60 * 1000; // procura de novo as páginas do jogo a cada 30 dias
const LOJA_VAZIA_MS = 3 * 24 * 60 * 60 * 1000; // sem nenhuma página: tenta de novo em 3 dias
const PRECO_VALIDADE_MS = 4 * 60 * 60 * 1000; // o último preço vale 4 horas

/** O último preço do jogo, se tiver menos de 4 horas. Se a tabela falhar, consulta o GG.deals normalmente. */
async function precoGuardado(id: number) {
  const { data, error } = await admin.from('store_prices').select('items, fetched_at').eq('game_id', id).maybeSingle();
  if (error) console.warn('loja: ler preço guardado:', error.message);
  if (!data || !Array.isArray(data.items) || Date.now() - new Date(data.fetched_at).getTime() >= PRECO_VALIDADE_MS) return null;
  return { itens: data.items, em: data.fetched_at };
}

/** Troca o preço guardado pelo de agora (uma linha por jogo, sem histórico). */
async function guardarPreco(id: number, itens: unknown[]) {
  const em = new Date().toISOString();
  const { error } = await admin.from('store_prices').upsert({ game_id: id, items: itens, fetched_at: em });
  if (error) console.warn('loja: guardar preço:', error.message);
  return { itens, em };
}

/** As outras fichas do mesmo jogo no IGDB (ports e remasterizações com o mesmo nome). */
async function versoesDaLoja(id: number, nome: string) {
  const campos = 'fields name, game_type, platforms, ports, remasters, parent_game, version_parent;';
  // Aspas e barras quebrariam a consulta: nesses nomes, vale só a própria ficha
  const onde = /["\\]/.test(nome) ? `id = ${id}` : `id = ${id} | name ~ "${nome}"`;
  const fichas = await igdb('games', `${campos} where ${onde}; limit 50;`);
  const versoes = versoesDoJogo(id, fichas);
  if (fichas.length > 1) {
    console.log(`loja: versões de ${id}: ${versoes.map((v) => v.id)} de ${fichas.map((f) => `${f.id}/${f.game_type}`)}`);
  }
  return versoes;
}

async function loja(idBruto: unknown, userId: string) {
  const id = Number(idBruto);
  if (!Number.isInteger(id) || id <= 0) return { erro: 'id_invalido' };
  const chave = Deno.env.get('GGDEALS_API_KEY');
  if (!chave) {
    console.error('loja: falta o segredo GGDEALS_API_KEY');
    return { erro: 'loja', mensagem: 'Os preços não estão disponíveis agora.' };
  }
  const { data: dentro } = await admin.rpc('igdb_rate_hit', { p_user: userId, p_max: BUSCAS_POR_MINUTO });
  if (dentro === false) return { erro: 'limite', mensagem: 'Muitos pedidos em pouco tempo. Espere um minuto.' };

  const { data: g, error } = await admin
    .from('games')
    .select('name, slug, platform_ids, steam_app_id, store_slugs, store_checked_at')
    .eq('igdb_id', id)
    .maybeSingle();
  if (error) throw new Error(`loja: ${error.message}`);
  if (!g) return { erro: 'nao_encontrado', mensagem: 'Jogo não encontrado.' };

  const consultar = criarConsulta(chave);
  try {
    const paginas = Array.isArray(g.store_slugs) ? g.store_slugs : [];
    const idadeMs = g.store_checked_at ? Date.now() - new Date(g.store_checked_at).getTime() : Infinity;
    if (idadeMs < (paginas.length ? LOJA_VALIDADE_MS : LOJA_VAZIA_MS)) {
      if (!paginas.length) return { itens: [] };
      return (await precoGuardado(id)) ?? (await guardarPreco(id, await precosDasPaginas(paginas, consultar)));
    }

    // Sem resposta do IGDB, tenta só pelo nome e não grava, para procurar direito na próxima vez
    let steam: number[] | null = null;
    let plataformas: number[] = g.platform_ids ?? [];
    try {
      const versoes = await versoesDaLoja(id, g.name);
      plataformas = [...new Set([...plataformas, ...versoes.flatMap((v) => v.platforms ?? [])])];
      const ids = [...new Set([id, ...versoes.map((v) => v.id)])];
      steam = idsDaSteam(await igdb('external_games', `fields uid, url, external_game_source; where game = (${ids.join(',')}); limit 200;`));
    } catch (e) {
      console.warn('loja: IGDB:', (e as Error).message);
    }
    const r = await descobrirPaginas({ nome: g.name, slug: g.slug, plataformas, steam: steam ?? [] }, consultar);
    if (steam) {
      const { error: erroGravar } = await admin
        .from('games')
        .update({ steam_app_id: r.steam ?? steam[0] ?? null, store_slugs: r.paginas, store_checked_at: new Date().toISOString() })
        .eq('igdb_id', id);
      if (erroGravar) console.error('loja: gravar:', erroGravar.message);
    }
    console.log(`loja: jogo ${id}, ${r.paginas.length} páginas`);
    // Sem o IGDB a lista pode estar incompleta: mostra, mas não guarda
    return steam ? await guardarPreco(id, r.itens) : { itens: r.itens, em: new Date().toISOString() };
  } catch (e) {
    const msg = (e as Error).message;
    console.error('loja:', msg);
    return msg === 'ggdeals_limite'
      ? { erro: 'limite', mensagem: 'Muita gente vendo preços agora. Tente de novo em um minuto.' }
      : { erro: 'loja', mensagem: 'Não foi possível buscar os preços agora. Tente de novo.' };
  }
}

// ---------- plataformas ----------
const PLATAFORMAS_VALIDADE_MS = 30 * 24 * 60 * 60 * 1000;

/** Copia a lista de plataformas do IGDB para a tabela platforms (uma vez por mês). */
async function plataformas() {
  const { data: maisAntiga } = await admin
    .from('platforms')
    .select('synced_at')
    .order('synced_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (maisAntiga && Date.now() - new Date(maisAntiga.synced_at).getTime() < PLATAFORMAS_VALIDADE_MS) {
    return { ok: true };
  }
  const brutos = await igdb('platforms', 'fields name, abbreviation, slug, generation, platform_type; limit 500;');
  const linhas = brutos
    .filter((p) => Number.isInteger(p.id) && p.name)
    .map((p) => ({
      igdb_id: p.id,
      name: String(p.name).slice(0, 120),
      abbreviation: p.abbreviation ? String(p.abbreviation).slice(0, 40) : null,
      slug: p.slug ?? null,
      generation: Number.isInteger(p.generation) ? p.generation : null,
      platform_type: Number.isInteger(p.platform_type) ? p.platform_type : null,
      synced_at: new Date().toISOString(),
    }));
  if (linhas.length) await admin.from('platforms').upsert(linhas, { onConflict: 'igdb_id' });
  return { ok: true };
}

// Jogos da geração anterior que rodam na atual entram na sugestão
const COMPATIVEIS: Record<string, string[]> = {
  'PlayStation 5': ['PlayStation 4'],
  'Xbox Series X|S': ['Xbox One'],
  'Nintendo Switch 2': ['Nintendo Switch'],
};

async function expandirPlataformas(ids: number[]): Promise<Set<number>> {
  const todas = new Set(ids);
  const { data: minhas } = await admin.from('platforms').select('name').in('igdb_id', ids);
  const nomes = (minhas ?? []).flatMap((p) => COMPATIVEIS[p.name] ?? []);
  if (nomes.length) {
    const { data: extras } = await admin.from('platforms').select('igdb_id').in('name', nomes);
    (extras ?? []).forEach((p) => todas.add(p.igdb_id));
  }
  return todas;
}

// ---------- sugestão do dia ----------
const TROCAS_POR_DIA = 3;
const POOL_VALIDADE_MS = 7 * 24 * 60 * 60 * 1000;
const POOL_PLATAFORMAS_POR_VEZ = 6;

type Jogo = { igdb_id: number; name: string; cover_image_id: string | null; platform_ids: number[]; adult: boolean };
const COLUNAS_JOGO = 'igdb_id, name, cover_image_id, first_release, platform_ids, adult';

const hojeNoBrasil = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const sortear = <T,>(lista: T[]): T | null => (lista.length ? lista[Math.floor(Math.random() * lista.length)] : null);

function menorDeIdade(nascimento: string | null | undefined): boolean {
  if (!nascimento) return false;
  const [a, m, d] = nascimento.split('-').map(Number);
  const hoje = new Date();
  let anos = hoje.getFullYear() - a;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) anos--;
  return anos < 18;
}

/** Lista de jogos bem avaliados de cada plataforma, refeita uma vez por semana. */
async function garantirPool(plataformasIds: number[]) {
  const { data: metas } = await admin.from('suggestion_pool_meta').select('platform_id, built_at').in('platform_id', plataformasIds);
  const prontas = new Map<number, number>((metas ?? []).map((m: any) => [m.platform_id, new Date(m.built_at).getTime()]));
  const velhas = plataformasIds
    .filter((id) => !prontas.has(id) || Date.now() - prontas.get(id)! > POOL_VALIDADE_MS)
    .slice(0, POOL_PLATAFORMAS_POR_VEZ);

  // Até 3 plataformas ao mesmo tempo (o IGDB aceita 4 pedidos por segundo)
  for (let i = 0; i < velhas.length; i += 3) {
    await Promise.all(velhas.slice(i, i + 3).map(montarPool));
  }
}

async function montarPool(id: number) {
  const inicio = Date.now();
  const brutos = await consultarJogos(
    '',
    `where platforms = (${id}) & total_rating >= 78 & total_rating_count >= 20; sort total_rating_count desc; limit 150;`,
  );
  const itens = brutos.filter(ehJogoValido).map((x) => formatar(x, false));
  if (itens.length) {
    const { error: e1 } = await admin.from('games').upsert(itens, { onConflict: 'igdb_id' });
    if (e1) console.error('pool: games', id, e1.message);
    await admin.from('suggestion_pool').delete().eq('platform_id', id);
    const { error: e2 } = await admin.from('suggestion_pool').insert(itens.map((g) => ({ platform_id: id, game_id: g.igdb_id })));
    if (e2) console.error('pool: lista', id, e2.message);
  }
  await admin.from('suggestion_pool_meta').upsert({ platform_id: id, built_at: new Date().toISOString() });
  console.log(`pool: plataforma ${id}, ${itens.length} jogos, ${Date.now() - inicio} ms`);
}

/** Jogos com a ficha mínima para filtrar; busca no IGDB os que ainda não temos. */
async function jogosPorId(ids: number[]): Promise<Map<number, Jogo>> {
  const mapa = new Map<number, Jogo>();
  if (!ids.length) return mapa;
  const { data } = await admin.from('games').select(COLUNAS_JOGO).in('igdb_id', ids);
  (data ?? []).forEach((g) => mapa.set(g.igdb_id, g));
  // Jogos guardados antes da 0.2.0 não têm platform_ids: busca de novo
  const faltam = ids.filter((id) => !mapa.get(id)?.platform_ids?.length).slice(0, 50);
  if (faltam.length) {
    const brutos = await consultarJogos('', `where id = (${faltam.join(',')}); limit ${faltam.length};`);
    const itens = brutos.filter(ehJogoValido).map((x) => formatar(x, false));
    if (itens.length) {
      await admin.from('games').upsert(itens, { onConflict: 'igdb_id' });
      itens.forEach((g) => mapa.set(g.igdb_id, g as Jogo));
    }
  }
  return mapa;
}

/** Sugestão a partir dos jogos parecidos com o que a pessoa joga ou avaliou bem. */
async function porHistorico(sementes: number[], serve: (g?: Jogo) => boolean): Promise<{ jogo: Jogo; motivo: number } | null> {
  const { data: salvos } = await admin.from('games').select('igdb_id, name, similar_ids').in('igdb_id', sementes);
  const fichas = new Map<number, any>((salvos ?? []).map((g: any) => [g.igdb_id, g]));
  const semParecidos = sementes.filter((id) => !Array.isArray(fichas.get(id)?.similar_ids));
  if (semParecidos.length) {
    const brutos = await consultarJogos(', summary, similar_games', `where id = (${semParecidos.join(',')}); limit ${semParecidos.length};`);
    const linhas = brutos.filter((x) => x?.name).map((x) => formatar(x, true));
    if (linhas.length) {
      await admin.from('games').upsert(linhas, { onConflict: 'igdb_id' });
      linhas.forEach((g) => fichas.set(g.igdb_id, { igdb_id: g.igdb_id, name: g.name, similar_ids: g.similar_ids }));
    }
  }

  // Candidatos na ordem das sementes (o que está jogando vem primeiro)
  const motivoDe = new Map<number, number>();
  for (const id of sementes) {
    for (const parecido of fichas.get(id)?.similar_ids ?? []) {
      if (!motivoDe.has(parecido)) motivoDe.set(parecido, id);
    }
  }
  const jogos = await jogosPorId([...motivoDe.keys()]);
  const bons = [...motivoDe.keys()].map((id) => jogos.get(id)).filter(serve) as Jogo[];
  const escolha = sortear(bons);
  return escolha ? { jogo: escolha, motivo: motivoDe.get(escolha.igdb_id)! } : null;
}

async function doPool(plataformasIds: number[], serve: (g?: Jogo) => boolean): Promise<Jogo | null> {
  await garantirPool(plataformasIds);
  const { data } = await admin
    .from('suggestion_pool')
    .select(`game_id, games(${COLUNAS_JOGO})`)
    .in('platform_id', plataformasIds)
    .limit(3000);
  const vistos = new Set<number>();
  const bons = (data ?? [])
    .map((l: any) => l.games as Jogo)
    .filter((g) => g && !vistos.has(g.igdb_id) && vistos.add(g.igdb_id) && serve(g));
  return sortear(bons);
}

async function montar(linha: any, plataformasIds: Set<number>) {
  const ids = [linha.game_id, linha.reason_game_id].filter(Boolean);
  const { data: jogos } = await admin.from('games').select(COLUNAS_JOGO).in('igdb_id', ids);
  const jogo = (jogos ?? []).find((g) => g.igdb_id === linha.game_id);
  const motivo = (jogos ?? []).find((g) => g.igdb_id === linha.reason_game_id);
  const nas = (jogo?.platform_ids ?? []).filter((p: number) => plataformasIds.has(p));
  const { data: nomes } = nas.length
    ? await admin.from('platforms').select('igdb_id, name, abbreviation').in('igdb_id', nas)
    : { data: [] };
  return {
    sugestao: {
      dia: linha.day,
      jogo: jogo
        ? { igdb_id: jogo.igdb_id, name: jogo.name, cover_image_id: jogo.cover_image_id, first_release: jogo.first_release }
        : null,
      plataformas: (nomes ?? []).map((p) => ({ igdb_id: p.igdb_id, name: p.name, abbreviation: p.abbreviation })),
      motivo: motivo ? { igdb_id: motivo.igdb_id, name: motivo.name } : null,
      trocas_restantes: Math.max(0, TROCAS_POR_DIA - linha.swaps),
      dispensada: linha.dismissed,
    },
  };
}

async function sugestao(userId: string, trocar: boolean) {
  const hoje = hojeNoBrasil();
  const [{ data: perfil, error: erroPerfil }, { data: privado }, { data: atual }, { data: registros, error: erroRegistros }] = await Promise.all([
    admin.from('profiles').select('platforms').eq('id', userId).maybeSingle(),
    admin.from('profile_private').select('birth_date').eq('id', userId).maybeSingle(),
    admin.from('daily_suggestions').select('*').eq('user_id', userId).eq('day', hoje).maybeSingle(),
    admin.from('logs').select('game_id, status, rating, updated_at').eq('user_id', userId),
  ]);
  if (erroPerfil) console.error('sugestao: perfil', erroPerfil.message, erroPerfil.code);
  if (erroRegistros) console.error('sugestao: registros', erroRegistros.message);
  const minhas: number[] = perfil?.platforms ?? [];
  if (!minhas.length) return { precisa_plataformas: true };
  const plataformasIds = await expandirPlataformas(minhas);

  if (atual && !trocar) return montar(atual, plataformasIds);

  const registrados = new Set((registros ?? []).map((r) => r.game_id));
  let trocas = 0;
  if (atual) {
    // Se a pessoa já registrou o jogo sugerido ("Quero jogar" ou "Já joguei"), a próxima não conta como troca
    const gratis = registrados.has(atual.game_id);
    if (!gratis && atual.swaps >= TROCAS_POR_DIA) {
      return {
        ...(await montar(atual, plataformasIds)),
        erro: 'limite_trocas',
        mensagem: 'Você já trocou 3 vezes hoje. Amanhã tem outra sugestão.',
      };
    }
    trocas = atual.swaps + (gratis ? 0 : 1);
  }

  const { data: dentro } = await admin.rpc('igdb_rate_hit', { p_user: userId, p_max: BUSCAS_POR_MINUTO });
  if (dentro === false) return { erro: 'limite', mensagem: 'Muitos pedidos em pouco tempo. Espere um minuto.' };

  const menor = menorDeIdade(privado?.birth_date);
  const { data: vistosLinhas } = await admin.from('suggestion_seen').select('game_id').eq('user_id', userId);
  const vistos = new Set((vistosLinhas ?? []).map((v) => v.game_id));
  if (atual) vistos.add(atual.game_id);
  const serveCom = (ignorarVistos: boolean) => (g?: Jogo) =>
    Boolean(g) &&
    !registrados.has(g!.igdb_id) &&
    (ignorarVistos || !vistos.has(g!.igdb_id)) &&
    !(menor && g!.adult) &&
    (g!.platform_ids ?? []).some((p) => plataformasIds.has(p));

  // Sementes: o que está jogando primeiro, depois o que zerou com nota boa (7+)
  const sementes = (registros ?? [])
    .filter((r) => r.status === 'playing' || (r.status === 'finished' && (r.rating == null || r.rating >= 7)))
    .sort((a, b) => (a.status === b.status ? b.updated_at.localeCompare(a.updated_at) : a.status === 'playing' ? -1 : 1))
    .slice(0, 5)
    .map((r) => r.game_id);

  let escolha: Jogo | null = null;
  let motivo: number | null = null;
  if (sementes.length) {
    const r = await porHistorico(sementes, serveCom(false));
    if (r) {
      escolha = r.jogo;
      motivo = r.motivo;
    }
  }
  const lista = [...plataformasIds];
  if (!escolha) escolha = await doPool(lista, serveCom(false));
  if (!escolha && vistos.size) {
    // Já viu tudo: recomeça a lista
    await admin.from('suggestion_seen').delete().eq('user_id', userId);
    escolha = await doPool(lista, serveCom(true));
  }
  if (!escolha) return { vazio: true };

  const linha = {
    user_id: userId,
    day: hoje,
    game_id: escolha.igdb_id,
    reason_game_id: motivo,
    swaps: trocas,
    dismissed: false,
    updated_at: new Date().toISOString(),
  };
  const { error: erroLinha } = await admin.from('daily_suggestions').upsert(linha, { onConflict: 'user_id,day' });
  if (erroLinha) console.error('sugestao: salvar', erroLinha.message);
  await admin.from('suggestion_seen').upsert({ user_id: userId, game_id: escolha.igdb_id }, { onConflict: 'user_id,game_id' });
  return montar(linha, plataformasIds);
}

async function dispensar(userId: string) {
  await admin.from('daily_suggestions').update({ dismissed: true }).eq('user_id', userId).eq('day', hojeNoBrasil());
  return { ok: true };
}

// ---------- o que jogar ----------
const PASSADOS_MS = 30 * 24 * 60 * 60 * 1000;
const RECENTES_MS = 30 * 24 * 60 * 60 * 1000;
const EXTRAS_JOGAR = ', total_rating_count, game_modes, player_perspectives, similar_games';

const inteiros = (v: any): number[] => (v ?? []).map((x: any) => (typeof x === 'object' ? x?.id : x)).filter(Number.isInteger);

function candidato(x: any, naLista: boolean): Candidato {
  return {
    id: x.id,
    nome: String(x.name).slice(0, 200),
    generos: inteiros(x.genres),
    temas: inteiros(x.themes),
    modos: inteiros(x.game_modes),
    visoes: inteiros(x.player_perspectives),
    plataformas: inteiros(x.platforms),
    parecidos: inteiros(x.similar_games),
    ano: x.first_release_date ? new Date(x.first_release_date * 1000).getUTCFullYear() : null,
    nota: typeof x.total_rating === 'number' ? x.total_rating : null,
    avaliacoes: x.total_rating_count ?? 0,
    adulto: ehAdulto(x),
    horas: null,
    naLista,
  };
}

const jogosDoIgdb = (ids: number[]) =>
  ids.length ? consultarJogos(EXTRAS_JOGAR, `where id = (${ids.join(',')}); limit ${ids.length};`) : Promise.resolve([]);

/** Uma rodada de até 5 jogos, conforme as respostas da pessoa. */
async function jogar(corpo: any, userId: string) {
  const pedido = lerPedido(corpo);
  if (!pedido.plataformas.length) return { precisa_plataformas: true };
  const { data: dentro } = await admin.rpc('igdb_rate_hit', { p_user: userId, p_max: BUSCAS_POR_MINUTO });
  if (dentro === false) return { erro: 'limite', mensagem: 'Muitos pedidos em pouco tempo. Espere um minuto.' };

  const validade = new Date(Date.now() - PASSADOS_MS).toISOString();
  // Depois de 30 dias, o jogo pode aparecer de novo e a linha não serve mais
  await admin.from('suggestion_passes').delete().eq('user_id', userId).lt('passed_at', validade);
  const [{ data: registros, error: e1 }, { data: privado, error: e2 }, { data: passados, error: e3 }, alcance] = await Promise.all([
    admin.from('logs').select('game_id, status, rating, updated_at').eq('user_id', userId).order('updated_at', { ascending: false }).limit(1000),
    admin.from('profile_private').select('birth_date').eq('id', userId).maybeSingle(),
    admin.from('suggestion_passes').select('game_id').eq('user_id', userId),
    expandirPlataformas(pedido.plataformas),
  ]);
  const erro = e1 ?? e2;
  if (erro) throw new Error(`banco: ${erro.message}`);
  // Sem a tabela dos passados (SQL 022), a rodada segue: só pode repetir jogos já recusados
  if (e3) console.error('jogar: suggestion_passes:', e3.message, e3.code);

  const menor = menorDeIdade(privado?.birth_date);
  const lista = (registros ?? []).filter((r) => r.status === 'wishlist').map((r) => r.game_id);
  const naLista = new Set<number>(lista);
  const jaRegistrados = new Set<number>((registros ?? []).filter((r) => r.status !== 'wishlist').map((r) => r.game_id));
  const jaPassados = new Set<number>((passados ?? []).map((v) => v.game_id));
  const fora = new Set(pedido.fora);
  // O que ela tem jogado: "Jogando" primeiro, depois o que zerou no último mês com nota boa
  const sementes = (registros ?? [])
    .filter(
      (r) =>
        r.status === 'playing' ||
        (r.status === 'finished' && (r.rating == null || r.rating >= 7) && Date.now() - new Date(r.updated_at).getTime() < RECENTES_MS),
    )
    .sort((a, b) => Number(b.status === 'playing') - Number(a.status === 'playing'))
    .slice(0, 3)
    .map((r) => r.game_id);

  const plataformasIds = [...alcance];
  const comNovos = pedido.origem !== 'lista';
  const buscarNovos = (largo: boolean) =>
    consultarJogos(EXTRAS_JOGAR, `where ${filtroIgdb(pedido, plataformasIds, largo)}; sort total_rating_count desc; limit 400;`);
  const conhecidos = [
    ...new Set([
      ...sementes,
      ...(pedido.parecido ? [pedido.parecido] : []),
      ...pedido.recusados,
      ...(pedido.origem === 'novos' ? [] : lista.filter((id) => !fora.has(id)).slice(0, 400)),
    ]),
  ].slice(0, 500);
  const [fichas, novos] = await Promise.all([jogosDoIgdb(conhecidos), comNovos ? buscarNovos(false) : Promise.resolve([])]);

  const brutos = new Map<number, any>([...novos, ...fichas].map((x) => [x.id, x]));
  const ficha = (id: number | null) => (id && brutos.has(id) ? candidato(brutos.get(id), naLista.has(id)) : null);
  const dasSementes = sementes.map(ficha).filter((x): x is Candidato => x !== null);
  const parecido = ficha(pedido.parecido);

  const serve = (x: any) =>
    x?.name &&
    !fora.has(x.id) &&
    !jaRegistrados.has(x.id) &&
    x.id !== pedido.parecido &&
    (naLista.has(x.id) ? pedido.origem !== 'novos' : comNovos && !jaPassados.has(x.id) && ehJogoValido(x)) &&
    !(menor && ehAdulto(x)) &&
    inteiros(x.platforms).some((p) => alcance.has(p));

  if (comNovos) {
    const daBase = [...(parecido ? [parecido] : []), ...(pedido.recente === 'mais' ? dasSementes : [])].flatMap((s) => s.parecidos);
    const faltam = [...new Set(daBase)].filter((id) => !brutos.has(id)).slice(0, 60);
    const [parecidos, largos] = await Promise.all([
      jogosDoIgdb(faltam),
      // Respostas muito específicas: abre a busca, e os pontos cuidam da ordem
      [...brutos.values()].filter(serve).length < 20 ? buscarNovos(true) : Promise.resolve([]),
    ]);
    [...parecidos, ...largos].forEach((x) => brutos.has(x.id) || brutos.set(x.id, x));
  }

  const candidatos = [...brutos.values()].filter(serve).map((x) => candidato(x, naLista.has(x.id)));
  if (!candidatos.length) return { jogos: [] };

  // Duração: nem todo jogo tem. Sem ela, ou se o IGDB falhar aqui, a rodada segue sem esse ponto
  try {
    const horas = new Map<number, number | null>();
    const ids = candidatos.map((x) => x.id);
    for (let i = 0; i < ids.length; i += 500) {
      const tempos = await igdb('game_time_to_beats', `fields game_id, hastily, normally, completely; where game_id = (${ids.slice(i, i + 500).join(',')}); limit 500;`);
      tempos.forEach((t) => horas.set(t.game_id, horasDoTempo(t)));
    }
    candidatos.forEach((x) => (x.horas = horas.get(x.id) ?? null));
    console.log(`jogar: ${candidatos.length} candidatos, ${horas.size} com duração`);
  } catch (e) {
    console.warn('jogar: duração:', (e as Error).message);
  }

  const escolhidos = escolher(candidatos, pedido, {
    sementes: dasSementes,
    parecido,
    recusados: pedido.recusados.map(ficha).filter((x): x is Candidato => x !== null),
    anoAtual: new Date().getFullYear(),
  });

  // Os 5 precisam estar na tabela games para entrar em "Quero jogar" ou nos passados
  const linhas = escolhidos.map(({ jogo }) => {
    const { fetched_at: _, ...linha } = formatar(brutos.get(jogo.id), false);
    return linha;
  });
  const { error: erroJogos } = await admin.from('games').upsert(linhas, { onConflict: 'igdb_id' });
  if (erroJogos) throw new Error(`banco: games: ${erroJogos.message}`);

  return {
    jogos: escolhidos.map(({ jogo, motivo }, i) => ({
      igdb_id: jogo.id,
      name: jogo.nome,
      cover_image_id: linhas[i].cover_image_id,
      first_release: linhas[i].first_release,
      plataformas: jogo.plataformas.filter((p) => alcance.has(p)),
      horas: jogo.horas,
      na_lista: jogo.naLista,
      motivo,
    })),
  };
}

// ---------- entrada ----------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return resposta({ erro: 'metodo' }, 405);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: usuario } = await admin.auth.getUser(token);
  if (!usuario?.user) return resposta({ erro: 'login' }, 401);

  try {
    const corpo = await req.json().catch(() => ({}));
    if (corpo.acao === 'buscar') return resposta(await buscar(corpo.q, usuario.user.id));
    if (corpo.acao === 'jogo') return resposta(await jogo(corpo.id, usuario.user.id));
    if (corpo.acao === 'plataformas') return resposta(await plataformas());
    if (corpo.acao === 'capas') return resposta(await capas(corpo.id, usuario.user.id));
    if (corpo.acao === 'parecidos') return resposta(await parecidos(corpo.id, usuario.user.id));
    if (corpo.acao === 'loja') return resposta(await loja(corpo.id, usuario.user.id));
    if (corpo.acao === 'empresa') return resposta(await empresa(corpo.id, usuario.user.id));
    if (corpo.acao === 'empresa_jogos') return resposta(await empresaJogos(corpo, usuario.user.id));
    if (corpo.acao === 'buscar_empresas') return resposta(await buscarEmpresas(corpo.q, usuario.user.id));
    if (corpo.acao === 'sugestao') {
      const inicio = Date.now();
      const r: any = await sugestao(usuario.user.id, corpo.trocar === true);
      const tipo = r.precisa_plataformas ? 'sem plataformas' : r.vazio ? 'vazia' : r.erro ? `erro ${r.erro}` : `jogo ${r.sugestao?.jogo?.igdb_id}`;
      console.log(`sugestao: ${tipo}, ${Date.now() - inicio} ms`);
      return resposta(r);
    }
    if (corpo.acao === 'jogar') {
      const inicio = Date.now();
      const r: any = await jogar(corpo, usuario.user.id).catch((e) => {
        const msg = String((e as Error).message);
        // Falha do IGDB ou da Twitch cai no aviso do IGDB, lá embaixo; as outras não são culpa dele
        if (/IGDB|Twitch|TWITCH/.test(msg)) throw e;
        console.error('jogar:', msg);
        return { erro: 'jogar', mensagem: 'Não foi possível buscar os jogos agora. Tente de novo.' };
      });
      console.log(`jogar: ${r.erro ?? `${r.jogos?.length ?? 0} jogos`}, ${Date.now() - inicio} ms`);
      return resposta(r);
    }
    if (corpo.acao === 'dispensar') return resposta(await dispensar(usuario.user.id));
    return resposta({ erro: 'acao' }, 400);
  } catch (e) {
    console.error('igdb:', (e as Error).message);
    return resposta({ erro: 'igdb', mensagem: 'Não foi possível falar com o IGDB agora. Tente de novo.' }, 502);
  }
});

// Leitura das páginas do epic7rtastats.com.
// O site é Next.js: os dados vêm embutidos no HTML, nos blocos self.__next_f.push([1, "..."]).
// Este arquivo não depende do Node (só de fetch), então também roda no navegador.

export const RTA_SITE = "https://www.epic7rtastats.com";

const PUSH_RE = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;

/** Junta o payload RSC do HTML e devolve a lista de valores JSON de cada linha. */
export function rscValues(html) {
  let s = "";
  for (const m of html.matchAll(PUSH_RE)) s += JSON.parse(`"${m[1]}"`);
  const out = [];
  for (const line of s.split("\n")) {
    const i = line.indexOf(":");
    if (i < 1) continue;
    const body = line.slice(i + 1);
    if (body[0] !== "[" && body[0] !== "{") continue;
    try {
      out.push(JSON.parse(body));
    } catch {
      /* linha que não é JSON puro */
    }
  }
  return out;
}

/** Procura em toda a árvore o primeiro objeto que satisfaz `test`. */
export function findObject(values, test) {
  const stack = [...values];
  while (stack.length) {
    const v = stack.pop();
    if (!v || typeof v !== "object") continue;
    if (!Array.isArray(v) && test(v)) return v;
    for (const k in v) if (v[k] && typeof v[k] === "object") stack.push(v[k]);
  }
  return null;
}

const wl = (r) => [Number(r.total_wins) || 0, Number(r.total_losses) || 0];

/** Página /heroes: temporadas, total de partidas, estatísticas gerais e lista completa de heróis. */
export function parseHeroesPage(html) {
  const values = rscValues(html);
  const table = findObject(values, (o) => Array.isArray(o.data) && o.data[0]?.total_prebans !== undefined && o.gamesCount);
  if (!table) throw new Error("não achei a tabela de heróis na página");
  const seasonsObj = findObject(values, (o) => Array.isArray(o.seasons) && o.seasons[0]?.code);
  const listObj = findObject(values, (o) => {
    const arr = Object.values(o).find((x) => Array.isArray(x) && x.length > 50 && x[0]?.code && x[0]?.element && x[0]?.class);
    return Boolean(arr);
  });
  const allHeroes = listObj ? Object.values(listObj).find((x) => Array.isArray(x) && x[0]?.code && x[0]?.element) : [];
  return {
    season: table.data[0]?.season_code ?? null,
    gamesCount: Number(table.gamesCount),
    seasons: (seasonsObj?.seasons || []).map((s) => ({ code: s.code, name: s.name, start: s.start_date, updated: s.last_updated })),
    heroes: table.data.map((d) => {
      const [wins, losses] = wl(d);
      return {
        code: d.hero_code,
        name: d.hero_name,
        appearances: Number(d.total_games) || 0,
        wins,
        losses,
        postbans: Number(d.total_bans) || 0,
        prebans: Number(d.total_prebans) || 0,
      };
    }),
    allHeroes: allHeroes.map((h) => ({ code: h.code, name: h.name, element: h.element, cls: h.class })),
  };
}

/** Página /heroes/<code>: parceiros, confrontos e ordem de pick. */
export function parseHeroPage(html) {
  const values = rscValues(html);
  const p = findObject(values, (o) => Array.isArray(o.pairedWithStats) && Array.isArray(o.playedAgainstStats));
  if (!p) throw new Error("não achei as estatísticas do herói na página");
  const paired: Record<string, any> = {};
  for (const r of p.pairedWithStats) paired[r.paired_with_hero_code] = wl(r);
  const against: Record<string, any> = {};
  for (const r of p.playedAgainstStats) against[r.played_against_hero_code] = wl(r);
  const pickOrder: Record<string, any> = {};
  for (const r of p.pickOrderStats || []) pickOrder[r.pick_order] = [...wl(r), Number(r.total_bans) || 0];
  return { paired, against, pickOrder };
}

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "en-US,en;q=0.9",
};

export async function fetchHtml(url, fetchImpl = fetch) {
  const r = await fetchImpl(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.text();
}

/**
 * Baixa tudo de uma temporada (season = null usa a atual).
 * onProgress(feitos, total, nome) é chamado a cada herói.
 */
export async function scrapeSeason(
  season,
  { onProgress = (_done: number, _total: number, _name?: string) => {}, concurrency = 3, delayMs = 250, fetchImpl = fetch }: any = {},
) {
  const q = season ? `?season=${encodeURIComponent(season)}` : "";
  const list = parseHeroesPage(await fetchHtml(`${RTA_SITE}/heroes${q}`, fetchImpl));
  const seasonCode = list.season || season;
  const sq = `?season=${encodeURIComponent(seasonCode)}`;
  const details: Record<string, any> = {};
  const errors = [];
  let done = 0;
  const queue = [...list.heroes];
  async function worker() {
    while (queue.length) {
      const h = queue.shift();
      try {
        details[h.code] = parseHeroPage(await fetchHtml(`${RTA_SITE}/heroes/${h.code}${sq}`, fetchImpl));
      } catch (e) {
        errors.push(`${h.name}: ${e.message}`);
      }
      onProgress(++done, list.heroes.length, h.name);
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return {
    source: RTA_SITE,
    season: seasonCode,
    seasonName: list.seasons.find((s) => s.code === seasonCode)?.name ?? seasonCode,
    fetchedAt: new Date().toISOString(),
    gamesCount: list.gamesCount,
    seasons: list.seasons,
    allHeroes: list.allHeroes,
    heroes: list.heroes.map((h) => ({ ...h, ...(details[h.code] || { paired: {}, against: {}, pickOrder: {} }) })),
    errors,
  };
}

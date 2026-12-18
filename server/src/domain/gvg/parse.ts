// Leitura das páginas do E7GW (HTML renderizado no servidor) e do JSON de relatos do EpicSevenBuilds.
// Só usa texto (sem DOM) para rodar igual no Node e no navegador.

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decode = (s) =>
  String(s ?? "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, k) => ENT[k.toLowerCase()] ?? m);
const text = (html) =>
  decode(String(html).replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
const num = (s) => Number(String(s).replace(/[^\d.]/g, ""));
const team = (attr) =>
  decode(attr)
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** "Dec 6" ou "Dec 3, 2026" -> "2026-12-06". Sem ano, usa o ano de `now` (ou o anterior se cair no futuro). */
export function isoDay(s, now = new Date()) {
  const m = /([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,\s*(\d{4}))?/.exec(s || "");
  if (!m || !MONTHS[m[1].toLowerCase()]) return null;
  const mo = MONTHS[m[1].toLowerCase()];
  let y = m[3] ? +m[3] : now.getUTCFullYear();
  if (!m[3] && Date.UTC(y, mo - 1, +m[2]) > now.getTime() + 2 * 864e5) y -= 1;
  return `${y}-${String(mo).padStart(2, "0")}-${String(+m[2]).padStart(2, "0")}`;
}

function rowsOf(html, attr) {
  const out = [];
  const re = new RegExp(`<tr[^>]*\\b${attr}="([^"]*)"[^>]*>([\\s\\S]*?)</tr>`, "g");
  let m;
  while ((m = re.exec(html))) out.push({ team: team(m[1]), body: m[2] });
  return out;
}
const cells = (body) => [...body.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g)].map((m) => ({ attrs: m[1], html: m[2], text: text(m[2]) }));

/** Página /defenses: top 50 (com lutas e % que segurou) e as outras defesas rastreadas. */
export function parseDefenses(html, now?) {
  const cut = html.search(/Other tracked defenses/i);
  const topHtml = cut > 0 ? html.slice(0, cut) : html;
  const restHtml = cut > 0 ? html.slice(cut) : "";
  const top = rowsOf(topHtml, "data-def-team")
    .map(({ team, body }) => {
      const c = cells(body);
      const nums = c.filter((x) => /^[\d,]+$/.test(x.text)).map((x) => num(x.text));
      const hold = c.find((x) => /data-v=/.test(x.attrs) && /%/.test(x.text));
      // Colunas: # | defesa | lutas | vitórias | derrotas | % segurou | soluções
      return { rank: nums[0], heroes: team, battles: nums[1], holds: nums[2], losses: nums[3], holdPct: hold ? num(hold.text) : null };
    })
    .filter((d) => d.heroes.length === 3 && d.rank && d.battles);
  const others = rowsOf(restHtml, "data-def-team")
    .map(({ team, body }) => {
      const c = cells(body).map((x) => x.text);
      // Colunas: defesa | times | batalhas dos ataques | melhor % | link
      const nums = c.filter((t) => /^[\d,.]+%?$/.test(t));
      return { heroes: team, teams: num(nums[0] ?? 0), solutionBattles: num(nums[1] ?? 0), bestRate: nums[2] ? num(nums[2]) / 100 : null };
    })
    .filter((d) => d.heroes.length === 3);
  const rep = /Stats from the ([A-Za-z]{3,9}\.? \d{1,2}(?:, \d{4})?) top-50 report/i.exec(html);
  return { report: rep ? isoDay(rep[1], now) : null, top, others };
}

/** Uma linha de herói dentro de uma solução da comunidade. */
function parseHeroLine(seg) {
  const name = /<span[^>]*min-w-36[^>]*>([^<]+)<\/span>/.exec(seg)?.[1];
  const pos = /<span[^>]*\bchip\b[^>]*>\s*(Front|Back|Top|Bottom|Left|Right|Center)\s*<\/span>/i.exec(seg)?.[1] || null;
  const art = /data-artifact-tip="([^"]+)"[\s\S]*?<b[^>]*>([^<]+)<\/b>\s*(?:<span[^>]*>\s*\+?(\d+)\s*<\/span>)?/.exec(seg);
  const spd = /Spd\s*<span[^>]*>([\d,]+)<\/span>/.exec(seg)?.[1];
  const sets = [...seg.matchAll(/\/img\/sets\/[^"]+"[^>]*\balt="([^"]+)"/g)].map((m) => decode(m[1]));
  return {
    name: name ? decode(name).trim() : null,
    position: pos,
    artifact: art ? { code: art[1], name: decode(art[2]).trim(), level: art[3] ? +art[3] : null } : null,
    spd: spd ? num(spd) : null,
    sets,
  };
}

/** Uma solução da comunidade (<div id="build-N" data-filter-team=...>). */
function parseBuild(id, teamAttr, html) {
  const loadout = html.search(/<summary[^>]*>\s*Defense loadout/i);
  const main = loadout > 0 ? html.slice(0, loadout) : html;
  const after = loadout > 0 ? html.slice(html.indexOf("</details>", loadout) + 10) : "";
  const parts = main.split(/data-hero-tip="(?=[a-z0-9][a-z0-9-]*")/i).slice(1);
  const heroes = parts.map(parseHeroLine).filter((h) => h.name);
  const comments = after.search(/<details/i);
  const authorBlock = comments > 0 ? after.slice(0, comments) : after;
  const tip = /<p[^>]*>([\s\S]*?)<\/p>/.exec(authorBlock)?.[1];
  const author = /<span[^>]*>\s*<span[^>]*>([^<]+)<\/span>/.exec(authorBlock)?.[1];
  const when = /·\s*([A-Z][a-z]{2} \d{1,2}, \d{4})/.exec(text(authorBlock))?.[1];
  const votes = /title="(\d+) up · (\d+) down"/.exec(html);
  return {
    id: `e7gw-${id}`,
    heroes: team(teamAttr),
    loadout: heroes,
    tip: tip ? text(tip) : "",
    author: author ? decode(author).trim() : null,
    date: when ? isoDay(when) : null,
    up: votes ? +votes[1] : 0,
    down: votes ? +votes[2] : 0,
  };
}

/** Página /counters?d1..d3: times com placar (aba Data Driven) e soluções da comunidade. */
export function parseCounters(html, now?) {
  const commIdx = html.search(/data-tab-panel="community"/);
  const dataHtml = commIdx > 0 ? html.slice(0, commIdx) : html;
  const counters = rowsOf(dataHtml, "data-filter-team")
    .map(({ team, body }) => {
      const c = cells(body)
        .filter((x) => /^[\d,]+$/.test(x.text))
        .map((x) => num(x.text));
      // Colunas: # | time | lutas | vitórias | derrotas | %
      const [, battles, w, l] = c;
      return { heroes: team, w: w ?? 0, l: l ?? Math.max(0, (battles ?? 0) - (w ?? 0)) };
    })
    .filter((c) => c.heroes.length === 3 && c.w + c.l > 0);
  const community = [];
  if (commIdx > 0) {
    const comm = html.slice(commIdx);
    const re = /<div[^>]*\bid="build-(\d+)"[^>]*\bdata-filter-team="([^"]*)"[^>]*>/g;
    const marks = [...comm.matchAll(re)];
    marks.forEach((m, i) => {
      const end = i + 1 < marks.length ? marks[i + 1].index : comm.length;
      community.push(parseBuild(m[1], m[2], comm.slice(m.index, end)));
    });
  }
  const cap = /data-captured[^>]*>([^<]*)</.exec(html)?.[1];
  const traps = [...html.matchAll(/data-trap[^>]*>([\s\S]*?)<\/[a-z]+>/g)].map((m) => text(m[1])).filter(Boolean);
  return { captured: cap ? isoDay(cap, now) : null, counters, community, traps };
}

/** JSON de /api/gvg/defesas do EpicSevenBuilds (relatos de quem jogou). */
export function parseTakinha(json) {
  const list = Array.isArray(json?.defesas) ? json.defesas : [];
  return list
    .map((d) => ({
      heroes: (d.heroes || []).map(String),
      reports: (d.counters || [])
        .map((c) => ({
          heroes: (c.heroes || []).map(String),
          w: Number(c.wins) || 0,
          l: Number(c.losses) || 0,
          notes: /registrada automaticamente/i.test(c.notes || "") ? "" : String(c.notes || ""),
        }))
        .filter((c) => c.heroes.length === 3),
    }))
    .filter((d) => d.heroes.length === 3 && d.reports.length);
}

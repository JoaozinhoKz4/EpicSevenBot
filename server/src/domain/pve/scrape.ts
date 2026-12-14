// Estatísticas de uso em PVE: em cada estágio, a % de vitórias registradas que usaram cada herói.
// As páginas de times de PVE trazem os dados no payload RSC (self.__next_f.push) como um
// objeto {"mode": "...", "groups": [{label, stages: [{key, sub, heroes: [[código, posição, %]]}]}]}.
// Este arquivo só depende de fetch.

export const PVE_SOURCE = "https://www.hideoutgacha.com/games/epic-seven";
const PUSH_RE = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

/** Modos lidos e como aparecem na tela. */
export const MODES = {
  expedition: { page: "expedition", label: "Expedição" },
  abyss: { page: "abyss", label: "Abismo" },
  hunt: { page: "hunts", label: "Caçadas" },
};

/** Recorta o objeto JSON que começa em `start` (conta chaves, respeitando strings). */
function sliceObject(s, start) {
  let depth = 0;
  let inStr = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return s.slice(start, i + 1);
  }
  throw new Error("objeto incompleto");
}

/** HTML da página -> {mode, from, to, stages: [{label, heroes: [[código, %]]}]} */
export function parsePvePage(html) {
  let s = "";
  for (const m of html.matchAll(PUSH_RE)) s += JSON.parse(`"${m[1]}"`);
  const at = s.indexOf('{"mode":"');
  if (at < 0) throw new Error("dados de times não encontrados");
  const d = JSON.parse(sliceObject(s, at));
  const stages = (d.groups || []).flatMap((g) =>
    (g.stages || []).map((st) => ({
      label: d.mode === "abyss" ? st.sub : `${g.label} · ${st.sub}`,
      heroes: (st.heroes || []).map((h) => [h[0], Number(h[2]) || 0]),
    })),
  );
  if (!stages.length) throw new Error("nenhum estágio");
  return {
    mode: d.mode,
    from: s.match(/"from":"([^"]+)"/)?.[1] || null,
    to: s.match(/"to":"([^"]+)"/)?.[1] || null,
    stages,
  };
}

/**
 * Resumo por herói: [média em todos os estágios, maior %, nº de estágios em que aparece, estágio da maior %].
 * Herói fora da lista de um estágio conta 0 nele.
 */
export function aggregate(page) {
  const H: Record<string, any> = {};
  for (const st of page.stages) {
    for (const [code, v] of st.heroes) {
      const h = (H[code] ||= { sum: 0, max: 0, n: 0, best: "" });
      h.sum += v;
      h.n++;
      if (v > h.max) Object.assign(h, { max: v, best: st.label });
    }
  }
  const n = page.stages.length;
  const heroes: Record<string, any> = {};
  for (const [c, h] of Object.entries(H)) heroes[c] = [Math.round((h.sum / n) * 100) / 100, h.max, h.n, h.best];
  return { from: page.from, to: page.to, stages: n, heroes };
}

/** Baixa e resume todos os modos. */
export async function scrapePve() {
  const modes: Record<string, any> = {};
  const errors = [];
  for (const [key, m] of Object.entries(MODES)) {
    try {
      const r = await fetch(`${PVE_SOURCE}/${m.page}`, { headers: { "User-Agent": UA, Accept: "text/html" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      modes[key] = aggregate(parsePvePage(await r.text()));
    } catch (e) {
      errors.push(`${key}: ${e.message}`);
    }
  }
  return { source: "web", fetchedAt: new Date().toISOString(), modes, errors };
}

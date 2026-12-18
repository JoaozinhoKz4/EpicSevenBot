// Provação das Constelações (Trial of the Constellations): não há estatística pública de uso,
// então a lista abaixo foi montada a partir de guias e times da comunidade (dez/2026),
// cruzando várias fontes. Peso por herói em cada chefe:
//   1.0 = essencial (aparece como peça central em quase todas as fontes)
//   0.8 = titular do time mais usado em Perdição/Pesadelo
//   0.6 = titular em parte das fontes
//   0.35 = alternativa citada
// Para atualizar numa nova temporada, troque os chefes e os nomes (nomes em inglês, como no jogo).

export const CONSTELLATION = {
  updated: "2026-12",
  label: "Provação das Constelações",
  bosses: [
    {
      name: "Magnar",
      team: "Gelo",
      heroes: {
        Fenne: 1,
        Brieg: 0.8,
        Tywin: 0.8,
        "Taranor Guard": 0.6,
        Clarissa: 0.35,
        "Seaside Bellona": 0.35,
        Sigret: 0.35,
        Montmorancy: 0.35,
        Angelica: 0.35,
      },
    },
    {
      name: "Aquina",
      team: "Terra",
      heroes: {
        Roana: 1,
        Charles: 1,
        "Young Senya": 0.8,
        Ervalen: 0.6,
        Estelle: 0.6,
        "Command Model Laika": 0.6,
        Violet: 0.6,
        Vivian: 0.35,
        Bernard: 0.35,
        Fenris: 0.35,
        Senya: 0.35,
        Ray: 0.35,
      },
    },
    {
      name: "Herais",
      team: "Fogo",
      heroes: {
        "Researcher Carrot": 1,
        Tamarinne: 0.8,
        "Mascot Hazel": 0.8,
        Robin: 0.6,
        "Holiday Yufine": 0.6,
        Schuri: 0.6,
        Tieria: 0.35,
        Aramintha: 0.35,
        Beehoo: 0.35,
        Achates: 0.35,
      },
    },
    {
      name: "Ethel",
      team: "Trevas",
      heroes: {
        "Shadow Knight Pyllis": 1,
        "All-Rounder Wanda": 1,
        "Assassin Cartuja": 0.8,
        "Commander Lorina": 0.6,
        "Remnant Violet": 0.6,
        "Dark Corvus": 0.35,
        "New Kid Adin": 0.35,
        Eligos: 0.35,
        "Lone Crescent Bellona": 0.35,
        "Challenger Dominiel": 0.35,
      },
    },
    {
      name: "Rahel",
      team: "Luz",
      heroes: {
        "Infinite Horizon Achates": 1,
        "Lady of the Scales": 0.8,
        "Watcher Schuri": 0.8,
        "Genesis Ras": 0.8,
        "Ambitious Tywin": 0.6,
        "Maid Chloe": 0.6,
        "General Purrgis": 0.35,
        "Dragon King Sharun": 0.35,
        "Specimen Sez": 0.35,
        Schniel: 0.35,
        "Spirit Eye Celine": 0.35,
        "Sage Baal & Sezan": 0.35,
      },
    },
  ],
};

const ROLE_PT = (w) => (w >= 1 ? "peça-chave" : w >= 0.6 ? "titular" : "alternativa");

/**
 * Nota por herói (código -> {score, bosses: [{name, team, w, role}]}).
 * Nota = maior peso × 100, +10 por chefe extra em que aparece (até 100).
 */
export function constellationScores(catalog) {
  const byName = new Map<any, any>(Object.values(catalog).map((h) => [h.name.toLowerCase(), h.code]));
  const out = new Map<any, any>();
  const missing = [];
  for (const b of CONSTELLATION.bosses) {
    for (const [name, w] of Object.entries(b.heroes)) {
      const code = byName.get(name.toLowerCase());
      if (!code) {
        missing.push(name);
        continue;
      }
      const e = out.get(code) || { bosses: [] };
      e.bosses.push({ name: b.name, team: b.team, w, role: ROLE_PT(w) });
      out.set(code, e);
    }
  }
  for (const e of out.values()) {
    e.bosses.sort((a, b) => b.w - a.w);
    e.score = Math.round(Math.min(100, 100 * e.bosses[0].w + 10 * (e.bosses.length - 1)));
  }
  return { scores: out, missing };
}

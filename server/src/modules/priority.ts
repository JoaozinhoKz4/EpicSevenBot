// Prioridade de build (RTA + PVE) com os heróis e o gear da conta.
import { Controller, Get, Post, Query } from "@nestjs/common";
import { loadHeroes } from "../domain/data.js";
import { extrasBonus, extrasLabel, heroBase, loadExtras } from "../domain/extras.js";
import { loadGvg } from "../domain/gvg/index.js";
import { MANUAL_PREFIX } from "../domain/manualGear.js";
import { FOCUS, TIERS, buildPriority } from "../domain/priority.js";
import { CONSTELLATION } from "../domain/pve/constellation.js";
import { MODES as PVE_MODES } from "../domain/pve/scrape.js";
import { loadPve, pveStatus, startPveUpdate } from "../domain/pve/store.js";
import { loadSeason, status as rtaStatus } from "../domain/rta/store.js";
import { compute, derived } from "../domain/stats.js";
import { suggestUpgrades } from "../domain/upgrade.js";
import { State } from "../common/auth.js";
import type { UserState } from "../common/user-state.service.js";

/**
 * Status atuais de cada herói com o equipamento que está nele
 * (base + itens + sets + artefato/imprint/EE salvos pela conta; o gear.txt não traz esses três).
 * Com cópias repetidas do mesmo herói, vale a que tem mais itens.
 */
function currentBuilds(s: UserState, catalog: any) {
  const st = s.gear.state;
  const byId = new Map<string, any[]>();
  for (const it of st.items) {
    if (!it.equippedId) continue;
    if (!byId.has(it.equippedId)) byId.set(it.equippedId, []);
    byId.get(it.equippedId)!.push(it);
  }
  const out: Record<string, any> = {};
  const extras = loadExtras();
  for (const [id, items] of byId) {
    const code = st.heroCodeById?.[id];
    const base = (extras[code]?.stars === 5 && heroBase(code, 5)) || catalog[code]?.base;
    if (!code || !base || (out[code] && out[code].items.length >= items.length && !id.startsWith(MANUAL_PREFIX))) continue;
    const sel = extras[code] || null;
    const stats = compute(base, items, extrasBonus(code, sel) || {});
    const d = derived(stats);
    out[code] = {
      extras: sel,
      extrasLabel: extrasLabel(sel),
      stats: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, Math.round(v as number)])),
      ehp: Math.round(d.ehp),
      dmg: Math.round(d.dmg),
      items: items.map((it) => ({ slot: it.slot, set: it.set, enhance: it.enhance })),
    };
  }
  return out;
}

@Controller("api")
export class PriorityController {
  /**
   * Sugestão de upgrade de gear: o que aprimorar, reforjar e vender pensando nos heróis prioritários.
   * `?heroes=c1,c2` escolhe os heróis; sem isso, usa os 5 de maior nota na aba Prioridades.
   */
  @Get("upgrade")
  upgrade(@State() s: UserState, @Query("heroes") heroes?: string) {
    let codes = String(heroes || "")
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean)
      .slice(0, 8);
    if (!codes.length) {
      let gvg = null;
      try {
        gvg = loadGvg();
      } catch {
        /* sem dados de GvG */
      }
      const list: any[] = buildPriority({
        owned: s.gear.state.owned,
        geared: s.gear.state.geared,
        catalog: loadHeroes(),
        rta: loadSeason(null),
        pve: loadPve(),
        gvg,
      });
      codes = list
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map((h) => h.code);
    }
    return suggestUpgrades(s.gear.state.items || [], { heroes: codes });
  }

  @Get("priority")
  priority(@State() s: UserState) {
    const rta = loadSeason(null);
    const pve = loadPve();
    const catalog = loadHeroes();
    let gvg = null;
    try {
      gvg = loadGvg();
    } catch {
      /* sem dados de GvG */
    }
    const heroes: any[] = buildPriority({ owned: s.gear.state.owned, geared: s.gear.state.geared, catalog, rta, pve, gvg });
    const builds = currentBuilds(s, catalog);
    for (const h of heroes) h.build = builds[h.code] || null;
    return {
      tiers: TIERS,
      focus: FOCUS,
      heroes,
      gvg: gvg ? { label: gvg.label, report: gvg.report, syncedAt: gvg.syncedAt, defenses: gvg.defenses.length } : null,
      rta: rta ? { seasonName: rta.seasonName, fetchedAt: rta.fetchedAt, games: rta.gamesCount } : null,
      pve: {
        ...pveStatus(),
        modes: Object.fromEntries(
          Object.entries(PVE_MODES).map(([k, m]: [string, any]) => {
            const d = pve?.modes?.[k];
            return [k, { label: m.label, stages: d?.stages || 0, from: d?.from || null, to: d?.to || null }];
          }),
        ),
        constellation: { label: CONSTELLATION.label, bosses: CONSTELLATION.bosses.length, updated: CONSTELLATION.updated },
      },
      rtaJob: rtaStatus().job,
    };
  }

  @Post("pve/update")
  pveUpdate() {
    return { started: startPveUpdate(), status: pveStatus() };
  }
}

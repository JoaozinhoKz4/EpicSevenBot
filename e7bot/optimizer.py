"""Otimizador de builds.

Ideia: para cada herói temos um alvo (sets, mains de colar/anel/bota, status de referência ou pesos
manuais e mínimos). Selecionamos os melhores itens de cada slot por uma nota linear, combinamos as
duas metades (arma+elmo+armadura x colar+anel+bota) em lote com numpy, filtramos as que respeitam
sets e mínimos e pontuamos. Depois um refinamento troca peça a peça usando o inventário todo.
"""
from __future__ import annotations

import itertools
import time

import numpy as np

from .gear import FOUR_PIECE, SLOTS, STATS, STAT_IDX, Item
from .stats import bonus_vector, base_vector, derived, item_vector, set_bonus_table

N = len(STATS)
# Quanto vale "um roll" de cada status, para comparar status diferentes.
UNIT_FLAT = {"spd": 4.0, "chc": 4.5, "chd": 6.0, "eff": 6.5, "efr": 6.5}
UNIT_PCT = {"atk": 0.065, "hp": 0.065, "def": 0.065}
OVER_BONUS = 0.3   # quanto vale passar do alvo (por unidade acima de 100%)
OVER_CAP = 0.5     # até 150% do alvo conta


class Scorer:
    def __init__(self, target: dict):
        self.base = target["base"]
        self.base_v = base_vector(self.base)
        self.fixed = self.base_v + bonus_vector(target.get("bonus") or {}, self.base)
        self.units = np.array([self.base[s] * UNIT_PCT[s] if s in UNIT_PCT else UNIT_FLAT[s] for s in STATS])
        ref = target.get("ref")
        self.mode = "ref" if ref else "weights"
        if ref:
            self.ref_v = np.array([float(ref.get(s, 0)) for s in STATS])
            ref_eff = self.ref_v.copy()
            ref_eff[STAT_IDX["chc"]] = min(ref_eff[STAT_IDX["chc"]], 100)
            gain = np.maximum(ref_eff - self.fixed, 0)
            rolls = gain / self.units
            rolls[rolls < 0.5] = 0  # status em que a referência não investiu
            self.gain_ref = np.where(gain > 0, gain, 1.0)
            w = rolls
        else:
            self.ref_v = None
            w = np.array([float((target.get("weights") or {}).get(s, 0)) for s in STATS])
            self.gain_ref = self.units.copy()
        if w.sum() <= 0:
            w = np.zeros(N)
            w[STAT_IDX["spd"]] = 1
        self.w = w / w.sum()
        self.min_v = np.array([float((target.get("min") or {}).get(s, -1e18) or -1e18) for s in STATS])
        self.max_v = np.array([float((target.get("max") or {}).get(s, 1e18) or 1e18) for s in STATS])
        self.has_min = bool(target.get("min")) and any(v not in (None, "") for v in target["min"].values())
        self.has_max = bool(target.get("max")) and any(v not in (None, "") for v in target["max"].values())

    def score(self, V: np.ndarray) -> np.ndarray:
        """V: (..., 8) status finais -> nota (0-~115, 100 = igual à referência)."""
        V = V.copy()
        V[..., STAT_IDX["chc"]] = np.minimum(V[..., STAT_IDX["chc"]], 100)
        x = (V - self.fixed) / self.gain_ref
        if self.mode == "ref":
            f = np.minimum(x, 1) + OVER_BONUS * np.clip(x - 1, 0, OVER_CAP)
        else:
            f = x
        return 100 * (f * self.w).sum(axis=-1)

    def item_proxy(self, contrib: np.ndarray) -> np.ndarray:
        x = contrib / self.gain_ref
        if self.mode == "ref":
            x = np.minimum(x, 1.0)
        return (x * self.w).sum(axis=-1)

    def ok(self, V: np.ndarray) -> np.ndarray:
        m = np.ones(V.shape[:-1], dtype=bool)
        if self.has_min:
            m &= (V >= self.min_v).all(axis=-1)
        if self.has_max:
            m &= (V <= self.max_v).all(axis=-1)
        return m


def _set_need(s: str) -> int:
    return 4 if s in FOUR_PIECE else 2


class HeroOptimizer:
    def __init__(self, target: dict, items: list[Item], options: dict | None = None):
        self.t = target
        self.opt = options or {}
        self.sc = Scorer(target)
        self.base = target["base"]
        self.reqs = [(r["set"], int(r["pieces"])) for r in (target.get("sets") or []) if r.get("set")]
        self.req_total = sum(p for _, p in self.reqs)
        self.force_sets = self.opt.get("force_sets", True) and bool(self.reqs)
        req_sets = {s for s, _ in self.reqs}
        mains = target.get("mains") or {}
        self.pool: dict[str, list[Item]] = {s: [] for s in SLOTS}
        for it in items:
            allowed = mains.get(it.slot)
            if allowed and it.main_type not in allowed:
                continue
            if self.force_sets and self.req_total >= 6 and it.set not in req_sets:
                continue
            self.pool[it.slot].append(it)
        self.vec = {it.id: item_vector(it, self.base) for s in SLOTS for it in self.pool[s]}
        self.table = set_bonus_table(self.base)

    # ---------- avaliação exata de uma build ----------
    def eval_build(self, build: list[Item]) -> tuple[np.ndarray, float, bool]:
        V = self.sc.fixed.copy()
        counts: dict[str, int] = {}
        for it in build:
            V += self.vec[it.id]
            counts[it.set] = counts.get(it.set, 0) + 1
        for s, c in counts.items():
            if s in self.table:
                V += self.table[s] * (c // _set_need(s))
        ok = bool(self.sc.ok(V))
        if self.force_sets:
            ok &= all(counts.get(s, 0) >= p for s, p in self.reqs)
        return V, float(self.sc.score(V)), ok

    # ---------- escolha de candidatos ----------
    def _candidates(self, slot: str, k: int) -> list[Item]:
        pool = self.pool[slot]
        if not pool:
            return []
        prox = self.sc.item_proxy(np.array([self.vec[it.id] for it in pool]))
        ranked = [pool[i] for i in np.argsort(-prox)]
        chosen: list[Item] = []
        if self.force_sets:
            # Garante peças de cada set exigido; o resto sai do ranking geral.
            per = max(2, k // (len(self.reqs) + 1))
            for s, _ in self.reqs:
                chosen += [it for it in ranked if it.set == s][:per]
        ids = {it.id for it in chosen}
        for it in ranked:
            if len(chosen) >= k:
                break
            if it.id not in ids:
                chosen.append(it)
                ids.add(it.id)
        return chosen

    def _half(self, slots: list[str], cands: dict[str, list[Item]], set_keys: list[str]):
        lists = [cands[s] for s in slots]
        combos = list(itertools.product(*lists))
        n = len(combos)
        vec = np.zeros((n, N), dtype=np.float64)
        cnt = np.zeros((n, len(set_keys)), dtype=np.int16)
        idx = {s: i for i, s in enumerate(set_keys)}
        for r, combo in enumerate(combos):
            for it in combo:
                vec[r] += self.vec[it.id]
                j = idx.get(it.set)
                if j is not None:
                    cnt[r, j] += 1
        return combos, vec, cnt

    def run(self, top: int = 5, k: int | None = None) -> dict:
        t0 = time.time()
        if any(not self.pool[s] for s in SLOTS):
            missing = [s for s in SLOTS if not self.pool[s]]
            return {"builds": [], "error": f"Sem itens válidos para: {', '.join(missing)}"}
        k = k or int(self.opt.get("k", 14))
        cands = {s: self._candidates(s, k) for s in SLOTS}
        present = {it.set for s in SLOTS for it in cands[s]}
        set_keys = sorted({s for s, _ in self.reqs} | (present & set(self.table)))
        need = np.array([_set_need(s) for s in set_keys], dtype=np.int16)
        tab = np.array([self.table.get(s, np.zeros(N)) for s in set_keys]).reshape(len(set_keys), N)
        req_idx = np.array([set_keys.index(s) for s, _ in self.reqs], dtype=int) if self.force_sets else np.array([], int)
        req_p = np.array([p for _, p in self.reqs], dtype=np.int16) if self.force_sets else np.array([], np.int16)

        A, Av, Ac = self._half(SLOTS[:3], cands, set_keys)
        B, Bv, Bc = self._half(SLOTS[3:], cands, set_keys)
        keep = max(top * 20, 100)
        best_s = np.full(0, -np.inf)
        best_ij = np.zeros((0, 2), dtype=np.int64)
        chunk = max(1, 1_500_000 // max(1, len(B)))
        for a0 in range(0, len(A), chunk):
            a1 = min(len(A), a0 + chunk)
            V = self.sc.fixed + Av[a0:a1, None, :] + Bv[None, :, :]
            C = Ac[a0:a1, None, :] + Bc[None, :, :]
            if len(set_keys):
                V = V + np.einsum("abm,mn->abn", (C // need).astype(np.float64), tab)
            mask = self.sc.ok(V)
            if len(req_idx):
                mask &= (C[..., req_idx] >= req_p).all(axis=-1)
            S = np.where(mask, self.sc.score(V), -np.inf)
            flat = S.ravel()
            m = min(keep, flat.size)
            part = np.argpartition(-flat, m - 1)[:m]
            part = part[np.isfinite(flat[part])]
            ai, bi = np.unravel_index(part, S.shape)
            best_s = np.concatenate([best_s, flat[part]])
            best_ij = np.concatenate([best_ij, np.stack([ai + a0, bi], axis=1)])
            if len(best_s) > keep * 3:
                o = np.argsort(-best_s)[:keep]
                best_s, best_ij = best_s[o], best_ij[o]
        o = np.argsort(-best_s)[:keep]
        builds = [list(A[i]) + list(B[j]) for i, j in best_ij[o]]
        if not builds:
            return {"builds": [], "error": "Nenhuma combinação atende aos sets e mínimos pedidos.",
                    "combos": len(A) * len(B), "seconds": round(time.time() - t0, 2)}
        # Refinamento: troca peça a peça com o inventário completo.
        refined = [self._refine(b) for b in builds[: max(top * 3, 15)]]
        uniq: dict[tuple, tuple] = {}
        for b in refined + builds:
            key = tuple(sorted(it.id for it in b))
            if key in uniq:
                continue
            V, s, ok = self.eval_build(b)
            if ok:
                uniq[key] = (s, b, V)
        ranked = sorted(uniq.values(), key=lambda x: -x[0])[:top]
        return {"builds": [self._describe(b, V, s) for s, b, V in ranked],
                "combos": len(A) * len(B), "seconds": round(time.time() - t0, 2)}

    def _refine(self, build: list[Item]) -> list[Item]:
        build = list(build)
        _, cur, ok = self.eval_build(build)
        if not ok:
            return build
        improved = True
        rounds = 0
        while improved and rounds < 4:
            improved = False
            rounds += 1
            for si, slot in enumerate(SLOTS):
                best_it, best_s = build[si], cur
                for it in self.pool[slot]:
                    if it.id == build[si].id:
                        continue
                    trial = build[:si] + [it] + build[si + 1:]
                    _, s, ok = self.eval_build(trial)
                    if ok and s > best_s + 1e-9:
                        best_it, best_s = it, s
                if best_it is not build[si]:
                    build[si] = best_it
                    cur = best_s
                    improved = True
        return build

    def _describe(self, build: list[Item], V: np.ndarray, score: float) -> dict:
        st = {s: round(float(V[i]), 1) for i, s in enumerate(STATS)}
        counts: dict[str, int] = {}
        for it in build:
            counts[it.set] = counts.get(it.set, 0) + 1
        active = [{"set": s, "count": c // _set_need(s)} for s, c in counts.items() if c >= _set_need(s)]
        pct = None
        if self.sc.ref_v is not None:
            pct = {s: (round(100 * float(V[i]) / float(self.sc.ref_v[i]), 1) if self.sc.ref_v[i] else None)
                   for i, s in enumerate(STATS)}
        return {
            "score": round(score, 1),
            "stats": st,
            "derived": {k: round(v) for k, v in derived(st).items()},
            "pct_of_ref": pct,
            "sets": active,
            "items": [it.to_json() for it in build],
        }


def optimize_many(targets: list[dict], items: list[Item], options: dict | None = None) -> list[dict]:
    """Otimiza os heróis na ordem dada; itens usados por um herói saem do inventário dos próximos."""
    options = options or {}
    min_enh = int(options.get("min_enhance", 15))
    used: set[str] = set()
    results = []
    for t in targets:
        avail = [it for it in items if it.id not in used and it.enhance >= min_enh]
        if t.get("base") is None:
            results.append({"code": t.get("code"), "name": t.get("name"), "builds": [],
                            "error": "Herói sem status base."})
            continue
        top = int(options.get("top", 5))
        res = HeroOptimizer(t, avail, options).run(top=top)
        warnings = []
        if not res.get("builds") and t.get("sets"):
            # Sem combinação com os sets da referência: tenta com sets livres.
            res = HeroOptimizer(t, avail, {**options, "force_sets": False}).run(top=top)
            warnings.append("Seu inventário não fecha os sets da referência; mostrando builds com sets livres.")
        if not res.get("builds") and t.get("mains"):
            res = HeroOptimizer({**t, "mains": {}}, avail, {**options, "force_sets": False}).run(top=top)
            warnings.append("Também liberei os status principais de colar/anel/bota.")
        res["warnings"] = warnings
        res.update({"code": t.get("code"), "name": t.get("name"), "target": {
            "sets": t.get("sets"), "mains": t.get("mains"), "ref": t.get("ref"),
            "source": t.get("source"), "artifact": t.get("artifact")}})
        if res.get("builds"):
            used.update(i["id"] for i in res["builds"][0]["items"])
        results.append(res)
    return results

"""Cálculo de status finais (mesma conta do Fribbels)."""
from __future__ import annotations

import numpy as np

from .gear import STATS, STAT_IDX, Item

N = len(STATS)


def base_vector(base: dict) -> np.ndarray:
    return np.array([float(base.get(s, 0)) for s in STATS], dtype=np.float64)


def item_vector(item: Item, base: dict) -> np.ndarray:
    """Quanto o item soma em cada status final, já convertendo % em valor sobre a base."""
    v = np.zeros(N)
    for k, val in item.stats().items():
        if k == "atk_pct":
            v[0] += val / 100 * base["atk"]
        elif k == "hp_pct":
            v[1] += val / 100 * base["hp"]
        elif k == "def_pct":
            v[2] += val / 100 * base["def"]
        else:
            v[STAT_IDX[k]] += val
    return v


# Bônus de set: (set, peças por ativação, função -> vetor).
def set_bonus_table(base: dict) -> dict[str, np.ndarray]:
    t = {}

    def vec(**kw):
        v = np.zeros(N)
        for k, val in kw.items():
            v[STAT_IDX[k]] = val
        return v

    t["health"] = vec(hp=0.20 * base["hp"])
    t["defense"] = vec(**{"def": 0.20 * base["def"]})
    t["attack"] = vec(atk=0.45 * base["atk"])
    t["speed"] = vec(spd=0.25 * base["spd"])
    t["critical"] = vec(chc=12)
    t["hit"] = vec(eff=20)
    t["destruction"] = vec(chd=60)
    t["resist"] = vec(efr=20)
    t["revenge"] = vec(spd=0.12 * base["spd"])
    t["torrent"] = vec(hp=-0.10 * base["hp"])
    t["warfare"] = vec(hp=0.20 * base["hp"])
    t["reversal"] = vec(spd=0.15 * base["spd"])
    t["weakening"] = vec(spd=0.15 * base["spd"])
    return t


def set_bonus(counts: dict[str, int], base: dict) -> np.ndarray:
    from .gear import FOUR_PIECE
    table = set_bonus_table(base)
    out = np.zeros(N)
    for s, c in counts.items():
        if s not in table:
            continue
        need = 4 if s in FOUR_PIECE else 2
        out += table[s] * (c // need)
    return out


def finalize(raw: np.ndarray, final_mult: np.ndarray | None = None) -> np.ndarray:
    """Aplica multiplicadores finais (ex.: passivas de ataque final)."""
    out = raw.copy()
    if final_mult is not None:
        out[..., :3] = out[..., :3] * final_mult[:3]
    return out


def bonus_vector(bonus: dict, base: dict) -> np.ndarray:
    """Bônus do herói fora do gear: artefato, imprint, EE, passivas.

    Chaves aceitas: atk, hp, def, spd, chc, chd, eff, efr (planos) e atk_pct, hp_pct, def_pct (sobre a base).
    """
    v = np.zeros(N)
    for k, val in (bonus or {}).items():
        if val is None:
            continue
        if k == "atk_pct":
            v[0] += float(val) / 100 * base["atk"]
        elif k == "hp_pct":
            v[1] += float(val) / 100 * base["hp"]
        elif k == "def_pct":
            v[2] += float(val) / 100 * base["def"]
        elif k in STAT_IDX:
            v[STAT_IDX[k]] += float(val)
    return v


def compute(base: dict, items: list[Item], bonus: dict | None = None) -> dict[str, float]:
    total = base_vector(base) + bonus_vector(bonus or {}, base)
    counts: dict[str, int] = {}
    for it in items:
        total += item_vector(it, base)
        counts[it.set] = counts.get(it.set, 0) + 1
    total += set_bonus(counts, base)
    return {s: float(total[i]) for i, s in enumerate(STATS)}


def derived(st: dict) -> dict[str, float]:
    """Métricas derivadas no estilo do Fribbels."""
    cr = min(st["chc"], 100) / 100
    cd = min(st["chd"], 350) / 100
    ehp = st["hp"] * (st["def"] / 300 + 1)
    dmg = cr * st["atk"] * cd + (1 - cr) * st["atk"]
    return {
        "ehp": ehp,
        "dmg": dmg,
        "mcdmg": st["atk"] * cd,
        "dmgps": dmg * st["spd"] / 1000,
        "ehpps": ehp * st["spd"] / 1000,
    }

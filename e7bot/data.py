"""Dados de heróis (Fribbels) e builds de referência (Samuh / takinhaflix)."""
from __future__ import annotations

import json
import urllib.request
from functools import lru_cache
from pathlib import Path

from .gear import norm_set, norm_slot, norm_stat, FOUR_PIECE

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
HERO_URL = "http://e7-optimizer-game-data.s3-accelerate.amazonaws.com/herodata.json"
SAMUH_URL = "https://epicseven.takinhaflix.com/static/samuh-builds.json"


def download(url: str, dest: Path) -> None:
    req = urllib.request.Request(url, headers={"User-Agent": "e7-gear-bot/0.1"})
    with urllib.request.urlopen(req, timeout=60) as r:
        dest.write_bytes(r.read())


def update_data() -> dict:
    """Baixa de novo os dados de heróis e as builds do Samuh."""
    DATA_DIR.mkdir(exist_ok=True)
    result = {}
    for name, url in (("herodata.json", HERO_URL), ("samuh-builds.json", SAMUH_URL)):
        try:
            download(url, DATA_DIR / name)
            result[name] = "ok"
        except Exception as e:  # noqa: BLE001
            result[name] = f"erro: {e}"
    load_heroes.cache_clear()
    load_samuh.cache_clear()
    return result


def ensure_data() -> None:
    """Na primeira execução baixa os dados que faltarem."""
    DATA_DIR.mkdir(exist_ok=True)
    for name, url in (("herodata.json", HERO_URL), ("samuh-builds.json", SAMUH_URL)):
        if not (DATA_DIR / name).exists():
            print(f"Baixando {name}...")
            download(url, DATA_DIR / name)


@lru_cache(maxsize=1)
def load_heroes() -> dict[str, dict]:
    """code -> {code, name, base, rarity, role, attribute, icon}"""
    raw = json.loads((DATA_DIR / "herodata.json").read_text(encoding="utf-8"))
    out = {}
    for name, h in raw.items():
        st = (h.get("calculatedStatus") or {}).get("lv60SixStarFullyAwakened")
        if not st or not h.get("code"):
            continue
        base = {
            "atk": st["atk"], "hp": st["hp"], "def": st["def"], "spd": st["spd"],
            "chc": round(st["chc"] * 100, 2), "chd": round(st["chd"] * 100, 2),
            "eff": round(st["eff"] * 100, 2), "efr": round(st["efr"] * 100, 2),
        }
        out[h["code"]] = {
            "code": h["code"], "name": h.get("name", name), "base": base,
            "rarity": h.get("rarity"), "role": h.get("role"), "attribute": h.get("attribute"),
            "icon": (h.get("assets") or {}).get("icon"),
        }
    return out


@lru_cache(maxsize=1)
def load_samuh() -> dict[str, dict]:
    path = DATA_DIR / "samuh-builds.json"
    if not path.exists():
        return {}
    raw = json.loads(path.read_text(encoding="utf-8"))
    return raw.get("personagens", {})


def _sum_bonus(copy: dict) -> dict:
    bonus: dict[str, float] = {}
    for key in ("bonus_artefato", "bonus_imprint", "bonus_exclusivo"):
        for k, v in (copy.get(key) or {}).items():
            k = {"chc": "chc", "chd": "chd", "eff": "eff", "efr": "efr"}.get(k, k)
            bonus[k] = bonus.get(k, 0) + float(v)
    return bonus


def reference_target(code: str, copy_index: int = 0) -> dict | None:
    """Converte a build do Samuh num alvo: sets, mains, status de referência e bônus."""
    p = load_samuh().get(code)
    if not p or not p.get("copias"):
        return None
    copies = sorted(p["copias"], key=lambda c: (not c.get("completa"), c.get("copia", 0)))
    c = copies[min(copy_index, len(copies) - 1)]
    sets = []
    for s in c.get("conjuntos") or []:
        if s.get("ativos", 0) >= 1:
            try:
                key = norm_set(s["chave"])
            except KeyError:
                continue
            need = 4 if key in FOUR_PIECE else 2
            sets.append({"set": key, "pieces": need * int(s["ativos"])})
    mains = {}
    pieces = []
    for pc in c.get("pecas") or []:
        try:
            slot = norm_slot(pc["slot"])
            mt = norm_stat(pc["main_stat"]["type"])
        except KeyError:
            continue
        if slot in ("necklace", "ring", "boots"):
            mains[slot] = [mt]
        pieces.append({"slot": slot, "set": norm_set(pc["set"]), "main": mt,
                       "main_value": pc["main_stat"]["value"],
                       "subs": [{"type": norm_stat(s["type"]), "value": s["value"]} for s in pc.get("substats", [])]})
    art = (c.get("artefatos") or [{}])[0] if c.get("artefatos") else {}
    return {
        "source": "samuh",
        "complete": bool(c.get("completa")),
        "copies": len(p["copias"]),
        "sets": sets,
        "mains": mains,
        "ref": c.get("atributos_referencia"),
        "base": c.get("atributos_base"),
        "bonus": _sum_bonus(c),
        "artifact": art.get("nome"),
        "pieces": pieces,
    }


def hero_list() -> list[dict]:
    heroes = load_heroes()
    samuh = load_samuh()
    out = []
    for code, h in heroes.items():
        out.append({"code": code, "name": h["name"], "rarity": h["rarity"], "role": h["role"],
                    "attribute": h["attribute"], "icon": h["icon"], "has_ref": code in samuh})
    # Heróis que só existem na base do Samuh (mais novos que os dados do Fribbels).
    for code, p in samuh.items():
        if code not in heroes:
            out.append({"code": code, "name": p.get("nome", code), "rarity": None, "role": None,
                        "attribute": None, "icon": None, "has_ref": True})
    out.sort(key=lambda x: (not x["has_ref"], x["name"].lower()))
    return out


def default_target(code: str) -> dict:
    """Alvo inicial do herói: a build do Samuh se existir, senão um alvo vazio para editar."""
    h = load_heroes().get(code)
    ref = reference_target(code)
    base = (ref or {}).get("base") or (h or {}).get("base")
    if base:
        base = {k: float(base[k]) for k in ("atk", "hp", "def", "spd", "chc", "chd", "eff", "efr")}
    name = (h or {}).get("name") or (load_samuh().get(code) or {}).get("nome") or code
    if ref:
        return {"code": code, "name": name, "base": base, "bonus": ref["bonus"], "sets": ref["sets"],
                "mains": ref["mains"], "ref": ref["ref"], "artifact": ref["artifact"],
                "complete": ref["complete"], "source": "samuh", "min": {}, "max": {}, "weights": None}
    return {"code": code, "name": name, "base": base, "bonus": {}, "sets": [], "mains": {},
            "ref": None, "artifact": None, "complete": False, "source": "manual", "min": {}, "max": {},
            "weights": {"spd": 1.0}}

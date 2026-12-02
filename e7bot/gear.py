"""Leitura de arquivos de gear (export do Fribbels / scanner) para um formato único."""
from __future__ import annotations

import json
from dataclasses import dataclass, field

# Ordem do vetor de status usado em todo o projeto.
STATS = ["atk", "hp", "def", "spd", "chc", "chd", "eff", "efr"]
STAT_IDX = {s: i for i, s in enumerate(STATS)}

SLOTS = ["weapon", "helmet", "armor", "necklace", "ring", "boots"]

SLOT_ALIASES = {
    "weapon": "weapon", "helmet": "helmet", "helm": "helmet", "armor": "armor",
    "necklace": "necklace", "neck": "necklace", "ring": "ring", "boots": "boots", "boot": "boots",
}

# Tipos de status: nomes do Fribbels e nomes crus do jogo -> chave interna.
STAT_ALIASES = {
    "attack": "atk", "att": "atk",
    "attackpercent": "atk_pct", "att_rate": "atk_pct",
    "health": "hp", "max_hp": "hp",
    "healthpercent": "hp_pct", "max_hp_rate": "hp_pct",
    "defense": "def", "def": "def",
    "defensepercent": "def_pct", "def_rate": "def_pct",
    "speed": "spd",
    "criticalhitchancepercent": "chc", "cri": "chc",
    "criticalhitdamagepercent": "chd", "cri_dmg": "chd",
    "effectivenesspercent": "eff", "acc": "eff",
    "effectresistancepercent": "efr", "res": "efr",
}
PERCENT_KEYS = {"atk_pct", "hp_pct", "def_pct", "chc", "chd", "eff", "efr"}

SET_ALIASES = {
    "healthset": "health", "set_max_hp": "health",
    "defenseset": "defense", "set_def": "defense",
    "attackset": "attack", "set_att": "attack",
    "speedset": "speed", "set_speed": "speed",
    "criticalset": "critical", "set_cri": "critical",
    "hitset": "hit", "set_acc": "hit",
    "destructionset": "destruction", "set_cri_dmg": "destruction",
    "lifestealset": "lifesteal", "set_vampire": "lifesteal",
    "counterset": "counter", "set_counter": "counter",
    "resistset": "resist", "set_res": "resist",
    "unityset": "unity", "set_coop": "unity",
    "rageset": "rage", "set_rage": "rage",
    "immunityset": "immunity", "set_immune": "immunity",
    "penetrationset": "penetration", "set_penetrate": "penetration",
    "revengeset": "revenge", "set_revenge": "revenge",
    "injuryset": "injury", "set_scar": "injury",
    "protectionset": "protection", "set_shield": "protection",
    "torrentset": "torrent", "set_torrent": "torrent",
    "reversalset": "reversal", "set_revenant": "reversal",
    "riposteset": "riposte", "set_riposte": "riposte",
    "warfareset": "warfare", "set_warfare": "warfare", "set_opener": "warfare",
    "pursuitset": "pursuit", "set_pursuit": "pursuit", "set_chase": "pursuit",
    "weakeningset": "weakening", "set_weakening": "weakening",
    "fervorset": "fervor", "set_fervor": "fervor",
}

FOUR_PIECE = {"attack", "speed", "destruction", "lifesteal", "counter", "rage", "revenge",
              "injury", "protection", "reversal", "riposte", "warfare", "weakening"}

SET_NAMES_PT = {
    "health": "Vida", "defense": "Defesa", "attack": "Ataque", "speed": "Velocidade",
    "critical": "Crítico", "hit": "Eficácia", "destruction": "Destruição", "lifesteal": "Vampirismo",
    "counter": "Contra-ataque", "resist": "Resistência", "unity": "União", "rage": "Fúria",
    "immunity": "Imunidade", "penetration": "Penetração", "revenge": "Vingança", "injury": "Ferimento",
    "protection": "Proteção", "torrent": "Torrente", "reversal": "Reversão", "riposte": "Retaliação",
    "warfare": "Guerra", "pursuit": "Perseguição", "weakening": "Enfraquecimento", "fervor": "Fervor",
}

STAT_NAMES_PT = {
    "atk": "Ataque", "atk_pct": "Ataque %", "hp": "Vida", "hp_pct": "Vida %", "def": "Defesa",
    "def_pct": "Defesa %", "spd": "Velocidade", "chc": "Chance crít.", "chd": "Dano crít.",
    "eff": "Eficácia", "efr": "Resistência",
}


def norm_slot(s: str) -> str:
    return SLOT_ALIASES[str(s).strip().lower()]


def norm_stat(s: str) -> str:
    return STAT_ALIASES[str(s).strip().lower()]


def norm_set(s: str) -> str:
    return SET_ALIASES[str(s).strip().lower()]


def _norm_value(key: str, value) -> float:
    v = float(value)
    # Alguns exports trazem percentuais como fração (0.65 em vez de 65).
    if key in PERCENT_KEYS and 0 < v < 1.0:
        v *= 100
    return v


@dataclass
class Item:
    id: str
    slot: str
    set: str
    level: int
    enhance: int
    rank: str
    main_type: str
    main_value: float
    subs: dict[str, float] = field(default_factory=dict)
    equipped_by: str | None = None
    locked: bool = False

    def stats(self) -> dict[str, float]:
        out = dict(self.subs)
        out[self.main_type] = out.get(self.main_type, 0) + self.main_value
        return out

    def to_json(self) -> dict:
        return {
            "id": self.id, "slot": self.slot, "set": self.set, "level": self.level,
            "enhance": self.enhance, "rank": self.rank,
            "main": {"type": self.main_type, "value": self.main_value},
            "subs": [{"type": k, "value": v} for k, v in self.subs.items()],
            "equipped_by": self.equipped_by, "locked": self.locked,
        }


def _parse_item(raw: dict, idx: int, hero_names: dict | None = None) -> Item | None:
    slot_raw = raw.get("gear") or raw.get("slot") or raw.get("type")
    set_raw = raw.get("set") or raw.get("f")
    main = raw.get("main") or raw.get("main_stat") or raw.get("mainStat")
    if not slot_raw or not set_raw or not main:
        return None
    try:
        slot = norm_slot(slot_raw)
        set_ = norm_set(set_raw)
        mtype = norm_stat(main["type"])
    except KeyError:
        return None
    subs: dict[str, float] = {}
    for s in raw.get("substats") or raw.get("subs") or []:
        try:
            k = norm_stat(s["type"])
        except KeyError:
            continue
        subs[k] = subs.get(k, 0) + _norm_value(k, s.get("value", 0))
    item_id = str(raw.get("id") or raw.get("ingameId") or f"i{idx}")
    return Item(
        id=item_id, slot=slot, set=set_,
        level=int(raw.get("level") or 0), enhance=int(raw.get("enhance") or 0),
        rank=str(raw.get("rank") or raw.get("grade") or ""),
        main_type=mtype, main_value=_norm_value(mtype, main.get("value", 0)),
        subs=subs,
        equipped_by=_equipped(raw, hero_names or {}),
        locked=bool(raw.get("locked", raw.get("l", False))),
    )


def _equipped(raw: dict, hero_names: dict) -> str | None:
    if raw.get("equippedByName"):
        return raw["equippedByName"]
    eid = raw.get("ingameEquippedId") or raw.get("equippedById")
    if eid in (None, "", 0, "0", "undefined", "null"):
        return None
    return hero_names.get(str(eid)) or "outro herói"


def owned_heroes(text: str | bytes) -> list[str]:
    """Códigos (cXXXX) dos heróis que aparecem no export do scanner."""
    if isinstance(text, bytes):
        text = text.decode("utf-8-sig", errors="replace")
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return []
    if not isinstance(data, dict):
        return []
    return sorted({h["code"] for h in data.get("heroes") or [] if isinstance(h, dict) and h.get("code")})


def parse_gear(text: str | bytes) -> list[Item]:
    """Aceita o gear.txt do Fribbels, um save completo do Fribbels ou uma lista crua de itens."""
    if isinstance(text, bytes):
        text = text.decode("utf-8-sig", errors="replace")
    data = json.loads(text)
    raws: list[dict] = []
    if isinstance(data, list):
        raws = data
    elif isinstance(data, dict):
        if isinstance(data.get("items"), list):
            raws = data["items"]
        elif isinstance(data.get("equipamentos"), list):
            raws = data["equipamentos"]
        # Itens equipados que só aparecem dentro dos heróis (save do Fribbels).
        seen = {str(r.get("id")) for r in raws if r.get("id") is not None}
        for h in data.get("heroes") or []:
            for it in (h.get("equipment") or {}).values():
                if isinstance(it, dict) and str(it.get("id")) not in seen:
                    it = dict(it)
                    it.setdefault("equippedByName", h.get("name"))
                    raws.append(it)
    hero_names = {}
    if isinstance(data, dict):
        for h in data.get("heroes") or []:
            if isinstance(h, dict) and h.get("id") is not None and h.get("name"):
                hero_names[str(h["id"])] = h["name"]
    items = []
    for i, r in enumerate(raws):
        it = _parse_item(r, i, hero_names)
        if it is not None:
            items.append(it)
    # Garante ids únicos.
    seen_ids: set[str] = set()
    for i, it in enumerate(items):
        if it.id in seen_ids:
            it.id = f"{it.id}_{i}"
        seen_ids.add(it.id)
    return items

"""Baixa os dados do RePoE e grava os JSON enxutos que o site usa em site/data/<jogo>/."""
import datetime
import json
import re
import sys
import urllib.request
from pathlib import Path

SRC = {"poe1": "https://repoe-fork.github.io/", "poe2": "https://repoe-fork.github.io/poe2/"}
OUT = Path(__file__).parent / "site" / "data"

# Classes de item que fazem sentido craftar (armas, armaduras, joias).
CLASSES = {
    "poe1": {"Amulet", "Ring", "Belt", "Body Armour", "Boots", "Gloves", "Helmet", "Shield", "Quiver",
             "Bow", "Claw", "Dagger", "Rune Dagger", "One Hand Axe", "One Hand Mace", "One Hand Sword",
             "Thrusting One Hand Sword", "Sceptre", "Staff", "Warstaff", "Two Hand Axe", "Two Hand Mace",
             "Two Hand Sword", "Wand"},
    "poe2": {"Amulet", "Ring", "Belt", "Body Armour", "Boots", "Gloves", "Helmet", "Shield", "Buckler",
             "Focus", "Quiver", "Bow", "Crossbow", "Claw", "Dagger", "Flail", "Spear", "Quarterstaff",
             "One Hand Axe", "One Hand Mace", "One Hand Sword", "Two Hand Axe", "Two Hand Mace",
             "Two Hand Sword", "Sceptre", "Staff", "Wand", "Talisman"},
}

# shortcut: o RePoE não exporta as essências do PoE 2; tabela escrita à mão (família -> tipos de mod),
# rever a cada liga nova.
POE2_ESSENCES = {
    "the Body": ["IncreasedLife"],
    "the Mind": ["IncreasedMana"],
    "Enhancement": ["LocalPhysicalDamageReductionRatingPercent", "LocalEvasionRatingIncreasePercent",
                    "LocalEnergyShieldPercent", "LocalArmourAndEvasion", "LocalArmourAndEnergyShield",
                    "LocalEvasionAndEnergyShield"],
    "Abrasion": ["LocalPhysicalDamage", "PhysicalDamage"],
    "Flames": ["LocalFireDamage", "FireDamage", "FireResistance"],
    "Ice": ["LocalColdDamage", "ColdDamage", "ColdResistance"],
    "Electricity": ["LocalLightningDamage", "LightningDamage", "LightningResistance"],
    "Ruin": ["ChaosResistance"],
    "Battle": ["LocalAccuracyRating", "IncreasedAccuracy"],
    "Sorcery": ["SpellDamage"],
    "Haste": ["LocalIncreasedAttackSpeed", "IncreasedCastSpeed", "MovementVelocity"],
    "the Infinite": ["Strength", "Dexterity", "Intelligence"],
}

MARKUP = re.compile(r"\[(?:[^|\]]+\|)?([^\]]+)\]")


def fetch(game, name):
    with urllib.request.urlopen(f"{SRC[game]}{name}.min.json", timeout=120) as r:
        return json.load(r)


def clean(text):
    return MARKUP.sub(r"\1", text or "")


LICHES = ("Amanamu", "Kurgal", "Ulaman")


def lich_of(mod):
    return next((l for l in LICHES if l in mod["name"]), "")


def trim_mods(mods, domain="item"):
    """Só mods que podem cair num item (prefixo/sufixo com algum peso > 0).

    domain="desecrated" pega os mods de Abyss do PoE 2, que só entram pelos ossos abissais."""
    out = {}
    for mid, m in mods.items():
        if m["domain"] != domain or m["generation_type"] not in ("prefix", "suffix"):
            continue
        if not any(w["weight"] > 0 for w in m["spawn_weights"]):
            continue
        out[mid] = {
            # Tipo separado do mod normal: o de Abyss não sai em Exaltada nem Chaos.
            "type": f"Abyss:{m['type']}" if domain == "desecrated" else m["type"],
            "gen": m["generation_type"],
            "lvl": m["required_level"],
            "text": clean(m.get("text")),
            "tags": m["implicit_tags"],
            "weights": [[w["tag"], w["weight"]] for w in m["spawn_weights"]],
        }
        if domain == "desecrated":
            out[mid]["des"] = lich_of(m) or "Abyss"
    return out


def trim_bases(bases, classes, raw_mods, pt=None):
    out = []
    for bid, b in bases.items():
        if b.get("release_state") != "released" or b["item_class"] not in classes:
            continue
        row = {"id": bid, "name": b["name"], "cls": b["item_class"], "tags": b["tags"],
               "drop": b.get("drop_level", 1),
               # Implícito: mod fixo da base (ex.: +Strength no Amber Amulet), aparece no item final.
               "implicits": [clean(raw_mods[i].get("text")) for i in b["implicits"] if raw_mods.get(i, {}).get("text")]}
        if pt and bid in pt and pt[bid]["name"] != b["name"]:
            row["name_pt"] = pt[bid]["name"]
        out.append(row)
    # A mesma base às vezes aparece repetida (variações internas); fica a de menor drop level.
    seen = {}
    for row in sorted(out, key=lambda r: r["drop"]):
        seen.setdefault((row["name"], row["cls"]), row)
    return sorted(seen.values(), key=lambda r: (r["cls"], r["drop"]))


def build_poe1():
    raw_mods = fetch("poe1", "mods")
    data = {
        "mods": trim_mods(raw_mods),
        "bases": trim_bases(fetch("poe1", "base_items"), CLASSES["poe1"], raw_mods, fetch("poe1", "Portuguese/base_items")),
    }
    data["essences"] = [
        {"name": e["name"], "lvl": e.get("item_level_restriction") or 1,
         "mods": {cls: {"type": raw_mods[mid]["type"], "text": clean(raw_mods[mid].get("text"))}
                  for cls, mid in e["mods"].items() if mid in raw_mods}}
        for e in fetch("poe1", "essences").values() if e.get("mods") and not e.get("is_corruption_only")
    ]
    data["fossils"] = [
        {"name": f["name"],
         "pos": {w["tag"]: w["weight"] for w in f["positive_mod_weights"]},
         "neg": {w["tag"]: w["weight"] for w in f["negative_mod_weights"]}}
        for f in fetch("poe1", "fossils").values()
        # O arquivo traz também combinações internas sem nome; ficam só os fósseis de verdade.
        if f["name"].endswith("Fossil") and f["positive_mod_weights"] and not f["forced_mods"] and not f["added_mods"]
    ]
    bench = {}
    for opt in fetch("poe1", "crafting_bench_options"):
        mid = opt.get("actions", {}).get("add_explicit_mod")
        if mid not in raw_mods:
            continue
        m = raw_mods[mid]
        row = bench.setdefault(m["type"], {"text": "", "lvl": -1, "classes": []})
        if m["required_level"] >= row["lvl"]:  # guarda o melhor tier da bancada
            row.update(text=clean(m.get("text")), lvl=m["required_level"])
        row["classes"] = sorted(set(row["classes"]) | set(opt["item_classes"]))
    data["bench"] = bench
    return data


def build_poe2():
    raw = fetch("poe2", "mods")
    mods = trim_mods(raw)
    types = {m["type"] for m in mods.values()}
    missing = {t for ts in POE2_ESSENCES.values() for t in ts} - types
    if missing:
        print(f"aviso: tipos de essência do PoE 2 sem mod nos dados: {sorted(missing)}", file=sys.stderr)
    return {
        "mods": mods | trim_mods(raw, "desecrated"),
        "bases": trim_bases(fetch("poe2", "base_items"), CLASSES["poe2"], raw),
        "essences": [{"name": f"Essence of {fam}", "types": [t for t in ts if t in types]}
                     for fam, ts in POE2_ESSENCES.items()],
    }


def main():
    for game, fn in (("poe1", build_poe1), ("poe2", build_poe2)):
        data = fn()
        data["updated"] = datetime.date.today().isoformat()
        (OUT / game).mkdir(parents=True, exist_ok=True)
        (OUT / game / "data.json").write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
        print(f"{game}: {len(data['bases'])} bases, {len(data['mods'])} mods")


if __name__ == "__main__":
    main()

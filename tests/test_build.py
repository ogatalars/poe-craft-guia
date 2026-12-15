import unittest
from build import trim_mods, clean

def mod(**kw):
    base = {"domain": "item", "generation_type": "prefix", "required_level": 1, "text": "x",
            "implicit_tags": [], "type": "T", "name": "", "spawn_weights": [{"tag": "default", "weight": 100}]}
    return base | kw

class TrimMods(unittest.TestCase):
    def test_keeps_only_rollable_item_affixes(self):
        out = trim_mods({
            "ok": mod(),
            "monster": mod(domain="monster"),
            "unique": mod(generation_type="unique"),
            "zero": mod(spawn_weights=[{"tag": "default", "weight": 0}]),
        })
        self.assertEqual(list(out), ["ok"])

    def test_desecrated_gets_own_type_and_lich(self):
        out = trim_mods({"a": mod(domain="desecrated", name="of Kurgal"), "b": mod()}, "desecrated")
        self.assertEqual(out["a"]["type"], "Abyss:T")
        self.assertEqual(out["a"]["des"], "Kurgal")
        self.assertNotIn("b", out)

    def test_clean_removes_markup(self):
        self.assertEqual(clean("+5% to [Resistances|Fire Resistance] and [Spell]"), "+5% to Fire Resistance and Spell")

if __name__ == "__main__":
    unittest.main()

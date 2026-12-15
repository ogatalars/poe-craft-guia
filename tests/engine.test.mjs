import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modsForBase, recipe, presetTargets, simulate, addChance, norm, orbTier } from "../site/engine.js";

const load = (g) => JSON.parse(readFileSync(new URL(`../site/data/${g}/data.json`, import.meta.url)));
const p1 = load("poe1"), p2 = load("poe2");
const base = (d, name) => d.bases.find((b) => b.name === name);

test("anel do PoE 1 oferece as 3 resistências e não oferece dano físico local", () => {
  const types = modsForBase(p1.mods, base(p1, "Iron Ring"), 86).map((g) => g.type);
  for (const t of ["FireResistance", "ColdResistance", "LightningResistance"]) assert.ok(types.includes(t), t);
  assert.ok(!types.includes("LocalPhysicalDamagePercent"));
});

test("arma do PoE 1 não oferece vida", () => {
  const types = modsForBase(p1.mods, base(p1, "Jade Hatchet"), 86).map((g) => g.type);
  assert.ok(!types.includes("IncreasedLife"));
});

test("item level baixo esconde tiers altos", () => {
  const life = (ilvl) => modsForBase(p1.mods, base(p1, "Plate Vest"), ilvl).find((g) => g.type === "IncreasedLife");
  assert.ok(life(1).tiers.length < life(86).tiers.length);
});

test("mais de 3 sufixos dá erro, sem receita", () => {
  const r = recipe("poe1", p1, base(p1, "Iron Ring"), 86, ["FireResistance", "ColdResistance", "LightningResistance", "ChaosResistance"]);
  assert.match(r.error, /3 prefixos e 3 sufixos/);
});

test("receita das 3 resistências no anel: chance entre 0 e 1, com passos", () => {
  const r = recipe("poe1", p1, base(p1, "Iron Ring"), 86, ["FireResistance", "ColdResistance", "LightningResistance"]);
  assert.ok(r.options.length >= 2);
  for (const o of r.options) assert.ok(o.p >= 0 && o.p <= 1 && o.steps.length);
  assert.ok(r.options.some((o) => o.name === "Fósseis"));
});

test("mod forçado (essência) sai sempre", () => {
  const groups = modsForBase(p1.mods, base(p1, "Iron Ring"), 86);
  assert.equal(simulate(groups, { targets: ["FireResistance"], forced: ["FireResistance"], n: 200 }), 1);
});

test("montante do PoE 2: atalho de dano escolhe mods e a receita tem essência ou regal", () => {
  const b = p2.bases.find((x) => x.cls === "Two Hand Sword");
  const groups = modsForBase(p2.mods, b, 82);
  const t = presetTargets(groups, "fisico");
  assert.ok(t.length >= 2 && t.length <= 6);
  const r = recipe("poe2", p2, b, 82, t);
  assert.ok(!r.error, r.error);
  assert.match(r.options[0].steps[1].title, /Essence|Regal/);
});

test("busca em PT ignora acento", () => {
  assert.equal(norm("Anél de FERRO"), "anel de ferro");
  assert.ok(p1.bases.some((b) => b.name_pt && norm(b.name_pt) === "anel de ferro"));
});

const ring2 = () => p2.bases.find((b) => b.cls === "Ring");

test("PoE 2: anel oferece mods de Abyss, separados dos normais e fora dos atalhos", () => {
  const groups = modsForBase(p2.mods, ring2(), 82);
  const abyss = groups.filter((g) => g.des);
  assert.ok(abyss.length > 0);
  assert.ok(abyss.every((g) => g.type.startsWith("Abyss:")));
  for (const k of ["vida", "resist"]) assert.ok(presetTargets(groups, k).every((t) => !t.startsWith("Abyss:")));
});

test("PoE 2: mod de Abyss nunca sai de Exaltada", () => {
  const groups = modsForBase(p2.mods, ring2(), 82);
  const abyss = groups.filter((g) => g.des).map((g) => g.type);
  assert.equal(addChance(groups, [], abyss), 0);
});

test("PoE 2: receita com mod de Abyss usa Collarbone e revela no Well of Souls", () => {
  const groups = modsForBase(p2.mods, ring2(), 82);
  const a = groups.find((g) => g.des && g.gen === "suffix");
  const r = recipe("poe2", p2, ring2(), 82, ["FireResistance", a.type]);
  assert.ok(!r.error, r.error);
  const titles = r.options[0].steps.map((s) => s.title).join(" | ");
  assert.match(titles, /Preserved Collarbone com Omen of Dextral Necromancy/);
  assert.ok(r.options[0].steps.some((s) => s.title === "Revelar no Well of Souls"));
});

test("PoE 2: 2 mods de Abyss dá erro", () => {
  const groups = modsForBase(p2.mods, ring2(), 82);
  const two = groups.filter((g) => g.des).slice(0, 2).map((g) => g.type);
  assert.match(recipe("poe2", p2, ring2(), 82, two).error, /1 mod de Abyss/);
});

test("PoE 2: 3 resistências (todas sufixo) usam o omen Dextral na Exaltada", () => {
  const r = recipe("poe2", p2, ring2(), 82, ["FireResistance", "ColdResistance", "LightningResistance"]);
  const ex = r.options[0].steps.filter((s) => /Exalted Orb/.test(s.title));
  assert.ok(ex.length);
  assert.ok(ex.some((s) => s.title.includes("Dextral Exaltation")));
});

test("PoE 2 não mostra chance (os pesos dos dados são todos 1)", () => {
  const r = recipe("poe2", p2, ring2(), 82, ["FireResistance", "ColdResistance"]);
  assert.equal(r.noOdds, true);
  assert.equal(r.options[0].p, null);
  assert.ok(r.options[0].steps.every((s) => s.p === null));
});

test("bases trazem o implícito (Amber Amulet dá Strength nos dois jogos)", () => {
  for (const d of [p1, p2]) assert.match(base(d, "Amber Amulet").implicits.join(), /Strength/);
});

test("PoE 2 escolhe Greater/Perfect pelo item level e pelo tier do mod", () => {
  const g = (lvl) => ({ best: { lvl } });
  assert.equal(orbTier("trans", 82, [g(75)]).prefix, "Perfect ");
  assert.equal(orbTier("trans", 82, [g(60)]).prefix, "Greater ");
  assert.equal(orbTier("trans", 40, [g(75)]).prefix, ""); // item level 40 não aceita Greater (44)
  assert.equal(orbTier("add", 82, [g(75), g(20)]).prefix, ""); // Greater (35+) cortaria o mod de nível 20
  const titles = recipe("poe2", p2, ring2(), 82, ["FireResistance", "ColdResistance", "LightningResistance"]).options[0].steps.map((s) => s.title).join();
  assert.match(titles, /Perfect Orb of Transmutation/);
  assert.match(titles, /Perfect (Regal|Exalted) Orb/);
});

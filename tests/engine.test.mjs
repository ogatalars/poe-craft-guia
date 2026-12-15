import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modsForBase, recipe, presetTargets, simulate, norm } from "../site/engine.js";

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

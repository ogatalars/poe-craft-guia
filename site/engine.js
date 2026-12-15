// Lógica pura do guia: quais mods cabem numa base, chance de cada passo e a receita.

const RARE = [[4, 8 / 12], [5, 3 / 12], [6, 1 / 12]]; // quantos mods um item raro nasce com (aprox. comunitária)
const RESONATOR = ["", "Primitive Chaotic Resonator", "Potent Chaotic Resonator", "Powerful Chaotic Resonator", "Prime Chaotic Resonator"];

export const PRESETS = {
  fisico: { label: "Dano físico", tags: ["damage", "physical", "attack", "critical", "speed"] },
  elemental: { label: "Dano elemental", tags: ["damage", "elemental", "fire", "cold", "lightning", "attack", "critical", "speed"] },
  feitico: { label: "Dano de feitiço", tags: ["damage", "caster", "elemental", "critical", "speed", "gem"] },
  vida: { label: "Vida máxima", tags: ["life"] },
  resist: { label: "Resistências", tags: ["resistance"] },
  defesa: { label: "Defesa", tags: ["defences", "armour", "evasion", "energy_shield"] },
};

export const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function modWeight(mod, tags) {
  for (const [t, w] of mod.weights) if (tags.includes(t)) return w;
  return 0;
}

/** Grupos de mod (um por tipo) que podem cair na base com esse item level. */
export function modsForBase(mods, base, ilvl) {
  const groups = new Map();
  for (const [id, m] of Object.entries(mods)) {
    if (m.lvl > ilvl) continue;
    const w = modWeight(m, base.tags);
    if (!w) continue;
    const g = groups.get(m.type) ?? { type: m.type, gen: m.gen, des: m.des, tags: new Set(), w: 0, tiers: [] };
    if (g.gen !== m.gen) continue; // shortcut: tipo que existe como prefixo e sufixo fica só com o primeiro
    m.tags.forEach((t) => g.tags.add(t));
    g.w += w;
    g.tiers.push({ id, text: m.text, lvl: m.lvl, w });
    groups.set(m.type, g);
  }
  return [...groups.values()].map((g) => {
    g.tiers.sort((a, b) => b.lvl - a.lvl);
    return { ...g, tags: [...g.tags], best: g.tiers[0], topShare: g.tiers[0].w / g.w };
  });
}

function pick(cands, rnd) {
  let r = rnd() * cands.reduce((s, c) => s + c.w, 0);
  for (const c of cands) if ((r -= c.w) <= 0) return c;
  return cands[cands.length - 1];
}

/** Fração de rolagens que terminam com todos os `targets`. Monte Carlo com os pesos reais. */
export function simulate(groups, { targets, forced = [], count = RARE, maxPre = 3, maxSuf = 3, mult = () => 1, n = 20000, rnd = Math.random }) {
  const byType = new Map(groups.map((g) => [g.type, g]));
  const pool = groups.filter((g) => !g.des).map((g) => ({ g, w: g.w * mult(g) })).filter((c) => c.w > 0);
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const has = new Set(forced);
    let pre = forced.filter((t) => byType.get(t)?.gen === "prefix").length;
    let suf = forced.length - pre;
    let r = rnd(), total = count[count.length - 1][0];
    for (const [k, p] of count) if ((r -= p) <= 0) { total = k; break; }
    while (has.size < total) {
      const cands = pool.filter((c) => !has.has(c.g.type) && (c.g.gen === "prefix" ? pre < maxPre : suf < maxSuf));
      if (!cands.length) break;
      const c = pick(cands, rnd);
      has.add(c.g.type);
      c.g.gen === "prefix" ? pre++ : suf++;
    }
    if (targets.every((t) => has.has(t))) hits++;
  }
  return hits / n;
}

/** Chance exata de um orbe que adiciona 1 mod (Regal/Exalted) acertar um dos `wanted`.
 *  `side` = "prefix"/"suffix" quando um omen (Sinistral/Dextral) força o lado. */
export function addChance(groups, present, wanted, side) {
  const pre = groups.filter((g) => present.includes(g.type) && g.gen === "prefix").length;
  const suf = present.length - pre;
  const open = groups.filter((g) => !g.des && !present.includes(g.type) && (!side || g.gen === side) && (g.gen === "prefix" ? pre < 3 : suf < 3));
  const total = open.reduce((s, g) => s + g.w, 0);
  return total ? open.filter((g) => wanted.includes(g.type)).reduce((s, g) => s + g.w, 0) / total : 0;
}

/** Chance do mod `target` estar entre as `k` opções que o Well of Souls mostra (sorteio sem repetição). */
export function revealChance(pool, target, { k = 3, n = 20000, rnd = Math.random } = {}) {
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const left = pool.map((g) => ({ g, w: g.w }));
    for (let j = 0; j < k && left.length; j++) {
      const c = pick(left, rnd);
      if (c.g.type === target) { hits++; break; }
      left.splice(left.indexOf(c), 1);
    }
  }
  return hits / n;
}

const JEWELLERY = ["Amulet", "Ring", "Belt"];
const ARMOUR = ["Helmet", "Gloves", "Boots", "Body Armour", "Shield", "Buckler", "Focus"];
const LICH_OMEN = { Amanamu: "Omen of the Liege", Ulaman: "Omen of the Sovereign", Kurgal: "Omen of the Blackblooded" };

function desecrate(groups, base, ilvl, a) {
  const bone = JEWELLERY.includes(base.cls) ? "Collarbone" : ARMOUR.includes(base.cls) ? "Rib" : "Jawbone";
  const tier = ilvl <= 64 ? "Gnawed" : "Preserved";
  const side = a.gen === "prefix" ? "Sinistral" : "Dextral";
  // Omens de lich só valem em arma e joia.
  const lichOmen = !ARMOUR.includes(base.cls) && LICH_OMEN[a.des];
  const pool = groups.filter((g) => g.des && g.gen === a.gen && (!lichOmen || g.des === a.des));
  const p = revealChance(pool, a.type);
  const omens = [`Omen of ${side} Necromancy`, lichOmen].filter(Boolean).join(" + ");
  return [
    { title: `${tier} ${bone} com ${omens}`, detail: `O osso adiciona um mod de Abyss escondido. ${omens.includes("+") ? "Os omens forçam o lado e o lich" : "O omen força o lado"}. Precisa de espaço livre de ${a.gen === "prefix" ? "prefixo" : "sufixo"}; o item só aceita 1 mod de Abyss.${tier === "Preserved" ? " Ancient garante mod de nível 40+." : ""}`, p: 1 },
    { title: "Revelar no Well of Souls", detail: `Escolha “${a.best.text}” entre 3 opções. Com Omen of Abyssal Echoes você ganha uma segunda rodada de 3 opções.`, p },
  ];
}

const fossilMult = (fossils) => (g) =>
  fossils.reduce((f, fo) => g.tags.reduce((x, t) => x * ((fo.pos[t] ?? fo.neg[t] ?? 100) / 100), f), 1);

const names = (groups, types) => types.map((t) => `“${groups.find((g) => g.type === t).best.text}”`).join(", ");

function poe1(data, base, ilvl, groups, targets) {
  const byType = new Map(groups.map((g) => [g.type, g]));
  const rarest = [...targets].sort((a, b) => byType.get(a).w - byType.get(b).w);
  const bench = rarest.find((t) => data.bench[t]?.classes.includes(base.cls));
  const rest = rarest.filter((t) => t !== bench);
  const options = [];

  if (!rest.length) {
    options.push({ name: "Alquimia + bancada", p: 1, steps: [{ title: "Orb of Alchemy", detail: "Transforma a base em rara. Os mods que vierem não importam." }] });
  } else {
    options.push({
      name: "Chaos spam", p: simulate(groups, { targets: rest }),
      steps: [{ title: "Orb of Alchemy, depois Chaos Orb repetido", detail: `Repita o Chaos Orb até o item ter ${names(groups, rest)}.` }],
    });

    const ess = data.essences
      .filter((e) => e.lvl <= ilvl && rest.includes(e.mods[base.cls]?.type))
      .sort((a, b) => byType.get(a.mods[base.cls].type).w - byType.get(b.mods[base.cls].type).w || b.lvl - a.lvl)[0];
    if (ess) {
      const t = ess.mods[base.cls].type;
      options.push({
        name: "Essência", p: simulate(groups, { targets: rest, forced: [t] }),
        steps: [{ title: `${ess.name} repetida`, detail: `A essência deixa o item raro e garante “${ess.mods[base.cls].text}”. Repita até vir também ${names(groups, rest.filter((x) => x !== t)) || "o resto que quiser"}.` }],
      });
    }

    const wantTags = new Set(rest.flatMap((t) => byType.get(t).tags));
    const blocks = (fo) => rest.some((t) => byType.get(t).tags.some((tag) => fo.neg[tag] === 0));
    const cands = data.fossils.filter((fo) => Object.keys(fo.pos).some((t) => wantTags.has(t)) && !blocks(fo));
    let chosen = [], best = 0;
    for (let k = 0; k < 4; k++) {
      let top = null;
      for (const fo of cands) {
        if (chosen.includes(fo)) continue;
        const p = simulate(groups, { targets: rest, mult: fossilMult([...chosen, fo]), n: 3000 });
        if (p > best) [best, top] = [p, fo];
      }
      if (!top) break;
      chosen.push(top);
    }
    if (chosen.length) {
      options.push({
        name: "Fósseis", p: simulate(groups, { targets: rest, mult: fossilMult(chosen) }),
        steps: [{ title: `${RESONATOR[chosen.length]} com ${chosen.map((f) => f.name).join(" + ")}`, detail: `Os fósseis aumentam a chance dos mods certos e bloqueiam outros. Repita até ter ${names(groups, rest)}.` }],
      });
    }

    const gens = rest.map((t) => byType.get(t).gen);
    if (rest.length === 1 || (rest.length === 2 && gens[0] !== gens[1])) {
      options.push({
        name: "Alteração + Regal", p: simulate(groups, { targets: rest, count: [[2, 1]], maxPre: 1, maxSuf: 1 }),
        steps: [
          { title: "Orb of Transmutation, depois Orb of Alteration repetido", detail: `Use Orb of Augmentation quando vier só 1 mod. Pare quando tiver ${names(groups, rest)}.` },
          { title: "Regal Orb", detail: "Deixa o item raro e adiciona 1 mod aleatório." },
        ],
      });
    }
  }

  if (bench) {
    const b = data.bench[bench];
    for (const o of options) o.crafted = bench;
    for (const o of options) o.steps.push({ title: "Bancada de craft (Crafting Bench)", detail: `Craftar “${b.text}”. Precisa de um espaço livre de ${byType.get(bench).gen === "prefix" ? "prefixo" : "sufixo"}.`, p: 1 });
  }
  return options.sort((a, b) => b.p - a.p);
}

// Nível mínimo do mod que cada versão garante (poe2db.tw). Só dá para usar com item level >= esse mínimo.
const ORB_TIERS = { trans: [["Perfect", 70], ["Greater", 44]], add: [["Perfect", 50], ["Greater", 35]] };

/** Maior versão do orbe (Perfect/Greater/normal) que não corta o melhor tier dos mods que você quer. */
export function orbTier(kind, ilvl, wanted) {
  const cap = Math.min(ilvl, ...wanted.map((g) => g.best.lvl));
  const [tier, lvl] = ORB_TIERS[kind].find(([, l]) => l <= cap) ?? [];
  return tier ? { prefix: `${tier} `, note: ` Use a versão ${tier}: ela só rola mods de nível ${lvl}+, cortando os tiers baixos.` } : { prefix: "", note: "" };
}

function poe2(data, base, ilvl, groups, targets) {
  const byType = new Map(groups.map((g) => [g.type, g]));
  const abyss = targets.map((t) => byType.get(t)).find((g) => g.des);
  const rarest = targets.filter((t) => !byType.get(t).des).sort((a, b) => byType.get(a).w - byType.get(b).w);
  const magic = ["prefix", "suffix"].map((gen) => rarest.find((t) => byType.get(t).gen === gen)).filter(Boolean);
  const present = [...magic];
  const steps = [];
  if (!magic.length) {
    steps.push({ title: "Orb of Alchemy", detail: "Deixa a base rara. Os mods que vierem não importam.", p: 1 });
  } else {
    const o = orbTier("trans", ilvl, magic.map((t) => byType.get(t)));
    steps.push({
      title: `${o.prefix}Orb of Transmutation + ${o.prefix}Orb of Augmentation`,
      detail: `Item mágico com 1 prefixo e 1 sufixo. Quer ${names(groups, magic)}; se não vier, recomece em outra base normal.${o.note}`,
      p: simulate(groups, { targets: magic, count: [[2, 1]], maxPre: 1, maxSuf: 1 }),
    });
    const left = rarest.filter((t) => !present.includes(t));
    const ess = data.essences.find((e) => e.types.some((t) => left.includes(t)));
    if (ess) {
      const t = ess.types.find((x) => left.includes(x));
      steps.push({ title: ess.name, detail: `Deixa o item raro e garante ${names(groups, [t])}. Use a maior versão (Lesser → Perfect) que tiver.`, p: 1 });
      present.push(t);
    } else {
      const o = orbTier("add", ilvl, left.map((t) => byType.get(t)));
      steps.push({ title: `${o.prefix}Regal Orb`, detail: (left.length ? `Deixa o item raro e adiciona 1 mod. Chance de vir um que você quer: ${names(groups, left)}.` : "Deixa o item raro e adiciona 1 mod aleatório.") + (left.length ? o.note : ""), p: left.length ? addChance(groups, present, left) : 1 });
    }
  }
  if (abyss) {
    steps.push(...desecrate(groups, base, ilvl, abyss));
    present.push(abyss.type);
  }
  // Exaltadas: um lado por vez; o omen Sinistral/Dextral entra quando aumenta a chance.
  let left = rarest.filter((t) => !present.includes(t));
  while (left.length) {
    const gen = byType.get(left[0]).gen;
    const sideWant = left.filter((t) => byType.get(t).gen === gen);
    const plain = addChance(groups, present, left);
    const omen = addChance(groups, present, sideWant, gen);
    const useOmen = omen > plain;
    const o = orbTier("add", ilvl, (useOmen ? sideWant : left).map((t) => byType.get(t)));
    steps.push({
      title: `${useOmen ? `Omen of ${gen === "prefix" ? "Sinistral" : "Dextral"} Exaltation + ` : ""}${o.prefix}Exalted Orb`,
      detail: `Adiciona 1 ${useOmen ? (gen === "prefix" ? "prefixo" : "sufixo") : "mod"}. Quer: ${names(groups, useOmen ? sideWant : left)}.${o.note}`,
      p: useOmen ? omen : plain,
    });
    present.push(sideWant[0]);
    left = left.filter((t) => t !== sideWant[0]);
  }
  if (steps.some((x) => x.p < 1 || x.title.includes("Exalted"))) {
    steps.push({ title: "Se errar", detail: "Omen of Whittling + Chaos Orb troca o mod de menor nível do item. Sem omen, o Chaos Orb troca um mod aleatório e pode tirar um bom. Greater/Perfect Chaos Orb (mod novo de nível 35+/50+) evitam que o mod novo venha fraco.", p: null });
  }
  const route = [magic.length ? "Transmutação → Essência/Regal" : "Alquimia", abyss && "Abyss", steps.some((x) => x.title.includes("Exalted")) && "Exaltadas"];
  return [{ name: route.filter(Boolean).join(" → "), p: steps.reduce((s, x) => s * (x.p ?? 1), 1), steps }];
}

/** Receita para o jogo. `targets` são tipos de mod (group.type). */
export function recipe(game, data, base, ilvl, targets) {
  const groups = modsForBase(data.mods, base, ilvl);
  const sel = groups.filter((g) => targets.includes(g.type));
  if (!sel.length) return { error: "Escolha pelo menos um mod." };
  const pre = sel.filter((g) => g.gen === "prefix").length;
  if (pre > 3 || sel.length - pre > 3) return { error: `Um item raro tem no máximo 3 prefixos e 3 sufixos (você marcou ${pre} e ${sel.length - pre}).` };
  if (sel.filter((g) => g.des).length > 1) return { error: "O item só aceita 1 mod de Abyss (dessacralizado)." };
  const t = sel.map((g) => g.type);
  if (game === "poe1") return { options: poe1(data, base, ilvl, groups, t) };
  // Os dados do PoE 2 não trazem os pesos reais (vêm todos 1): os passos valem, as chances não.
  const options = poe2(data, base, ilvl, groups, t);
  for (const o of options) {
    o.p = null;
    for (const s of o.steps) s.p = null;
  }
  return { options, noOdds: true };
}

/** Marca os grupos que combinam com o atalho, no máximo 3 prefixos e 3 sufixos. */
export function presetTargets(groups, key) {
  const want = PRESETS[key].tags;
  const score = (g) => g.tags.filter((t) => want.includes(t)).length;
  const out = [];
  for (const gen of ["prefix", "suffix"]) {
    out.push(...groups.filter((g) => g.gen === gen && !g.des && score(g) > 0)
      .sort((a, b) => score(b) - score(a) || b.best.lvl - a.best.lvl)
      .slice(0, 3).map((g) => g.type));
  }
  return out;
}

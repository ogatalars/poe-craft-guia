# PoE Craft Guia Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Static GitHub Pages site that turns (game, base, item level, wanted mods) into a step-by-step craft recipe with simulated odds.

**Architecture:** `build.py` downloads RePoE JSON and writes trimmed per-game data to `site/data/`. `site/` is plain HTML/CSS/JS; `site/engine.js` holds the pure logic (mod filtering, roll simulation, recipe rules), tested with `node --test`. A GitHub Action rebuilds weekly/manually and deploys `site/` to Pages.

**Tech Stack:** Python 3 stdlib, vanilla JS (ES modules), Node 18+ `node:test` for tests, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-14-poe-craft-guia-design.md`

## Global Constraints

- Data only from `https://repoe-fork.github.io/` (PoE 1) and `https://repoe-fork.github.io/poe2/` (PoE 2).
- PoE 1 base search accepts PT and EN; PoE 2 is EN only.
- Max 3 prefixes, 3 suffixes, one mod per `type` (mod group) on a rare.
- No GGG art, logo or font. Font: Cinzel.
- No runtime dependencies.

## Review Focus

- Base with no matching mods (e.g. unreleased base) → empty list message, no crash.
- More than 3 prefixes or 3 suffixes selected → warning, no recipe.
- Mod chosen that no currency can target (very low weight) → recipe still shows odds, never "guaranteed".
- PT search with accents/no accents ("Anel de Ferro" vs "anel de ferro") → found.
- Item level below every tier of a mod → mod hidden.

---

### Task 1: build.py (data)

**Files:** Create `build.py`, `tests/test_build.py`

**Produces:** `site/data/{poe1,poe2}/bases.json` = `[{id, name, name_pt?, cls, tags}]`; `site/data/{game}/mods.json` = `{modId: {type, gen: "prefix"|"suffix", lvl, text, tags, weights:[[tag,w],...]}}`; `site/data/poe1/essences.json` = `[{name, lvl, mods:{cls: modId}}]`; `site/data/poe1/fossils.json` = `[{name, pos:{tag:w}, neg:{tag:w}}]`; `site/data/poe1/bench.json` = `{modId: [cls,...]}`; `site/data/poe2/essences.json` from hand table `POE2_ESSENCES` in `build.py` (family → mod `type` list).

- [ ] Test `trim_mods` keeps only `domain=item`, gen prefix/suffix, some weight>0.
- [ ] Implement; run `python3 -m unittest`; run `python3 build.py`; commit.

### Task 2: engine.js (logic)

**Files:** Create `site/engine.js`, `tests/engine.test.mjs`

**Produces:** `modWeight(mod, baseTags) -> number` (first matching tag in order); `modsForBase(mods, base, ilvl) -> groups[{type, gen, best, tiers}]`; `simulate(pool, opts{forced, mult, nMods}, targets, n) -> p`; `recipe(game, data, base, ilvl, targetTypes) -> {error?} | {steps:[{title, detail, p}]}`.

- [ ] Tests: ring has fire/cold/lightning resist groups; weapon life weight 0 hidden; 4 prefixes → error; essence forced mod gives p=1 for that mod.
- [ ] Implement; `node --test tests/`; commit.

### Task 3: UI + deploy

**Files:** Create `site/index.html`, `site/style.css`, `site/app.js`, `.github/workflows/pages.yml`, `README.md`

- [ ] Tabs, base search (accent-insensitive), ilvl, presets (dano, vida, resistências), mod list, recipe panel.
- [ ] Serve locally, check in browser/curl; create repo, push, enable Pages, verify URL returns 200.

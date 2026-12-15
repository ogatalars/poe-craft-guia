import { PRESETS, modsForBase, presetTargets, recipe, norm } from "./engine.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pct = (p) => (p >= 0.01 ? `${(p * 100).toFixed(1)}%` : p > 0 ? `${(p * 100).toFixed(3)}%` : "≈ 0%");
const tries = (p) => (p > 0 ? `média de ${Math.ceil(1 / p).toLocaleString("pt-BR")} tentativa(s)` : "praticamente impossível");

const cache = {};
const st = { game: "poe1", data: null, base: null, ilvl: 86, groups: [], targets: new Set() };

async function setGame(game) {
  st.game = game;
  document.querySelectorAll("nav button").forEach((b) => b.setAttribute("aria-selected", b.dataset.game === game));
  $("q-label").textContent = game === "poe1" ? "Nome da base (português ou inglês)" : "Nome da base (inglês)";
  $("q").placeholder = game === "poe1" ? "ex.: Anel de Ferro, Jade Hatchet" : "ex.: Dread Longsword, Iron Ring";
  $("mods").hidden = $("recipe").hidden = true;
  $("results").innerHTML = "<li>Carregando dados…</li>";
  // no-cache: revalida com o servidor, para não juntar dados velhos do navegador com código novo.
  cache[game] ??= await fetch(`data/${game}/data.json`, { cache: "no-cache" }).then((r) => r.json());
  st.data = cache[game];
  $("updated").textContent = st.data.updated ?? "—";
  search();
}

function search() {
  const q = norm($("q").value.trim());
  const hits = st.data.bases.filter((b) => !q || norm(b.name).includes(q) || (b.name_pt && norm(b.name_pt).includes(q))).slice(0, 40);
  $("results").innerHTML = hits.length
    ? hits.map((b, i) => `<li><button data-i="${i}">${esc(b.name_pt ?? b.name)}${b.name_pt ? ` <small>${esc(b.name)}</small>` : ""}<small>${esc(b.cls)}</small></button></li>`).join("")
    : "<li>Nenhuma base encontrada.</li>";
  $("results").onclick = (e) => {
    const btn = e.target.closest("button");
    if (btn) pickBase(hits[+btn.dataset.i]);
  };
}

function pickBase(base) {
  st.base = base;
  st.ilvl = st.game === "poe1" ? 86 : 82;
  st.targets.clear();
  $("base-name").textContent = base.name_pt ?? base.name;
  $("base-cls").textContent = [base.cls, base.name_pt && base.name, ...(base.implicits ?? [])].filter(Boolean).join(" · ");
  $("ilvl").value = st.ilvl;
  $("mods").hidden = false;
  renderMods();
  $("mods").scrollIntoView({ behavior: "smooth" });
}

function renderMods() {
  st.groups = modsForBase(st.data.mods, st.base, st.ilvl).sort((a, b) => a.best.text.localeCompare(b.best.text));
  for (const t of st.targets) if (!st.groups.some((g) => g.type === t)) st.targets.delete(t);
  const presets = Object.entries(PRESETS).filter(([k]) => presetTargets(st.groups, k).length);
  $("presets").innerHTML = presets.map(([k, p]) => `<button data-k="${k}">${p.label}</button>`).join("") + `<button data-k="">Limpar</button>`;
  for (const gen of ["prefix", "suffix"]) {
    const list = st.groups.filter((g) => g.gen === gen);
    $(gen).innerHTML = list.length ? list.map((g) => `
      <label class="mod"><input type="checkbox" value="${esc(g.type)}" ${st.targets.has(g.type) ? "checked" : ""}>
        <span>${esc(g.best.text).replace(/\n/g, "<br>")}${g.des ? ` <em class="abyss">Abyss · ${esc(g.des)}</em>` : ""}<small>tier máx. pede ilvl ${g.best.lvl}${st.game === "poe1" ? ` · sai em ${pct(g.topShare)} das vezes que o mod vem` : ""}</small></span>
      </label>`).join("") : "<p>Nenhum mod para esta base.</p>";
  }
  renderRecipe();
}

function renderRecipe() {
  const sel = st.groups.filter((g) => st.targets.has(g.type));
  const pre = sel.filter((g) => g.gen === "prefix").length;
  $("count").textContent = `Prefixos ${pre}/3 · Sufixos ${sel.length - pre}/3`;
  $("recipe").hidden = $("final").hidden = !sel.length;
  if (!sel.length) return;
  const r = recipe(st.game, st.data, st.base, st.ilvl, [...st.targets]);
  renderPreview(sel, r.error ? null : r.options[0].crafted);
  $("out").innerHTML = r.error ? `<p class="err">${esc(r.error)}</p>` : r.options.map((o, i) => `
    <div class="opt ${i === 0 ? "best" : ""}">
      <h3>${i === 0 ? "Recomendado: " : "Alternativa: "}${esc(o.name)}<span class="p">${o.p == null ? `chance desconhecida · <a href="https://www.craftofexile.com/?game=poe2" target="_blank" rel="noopener">confira no Craft of Exile</a>` : `${pct(o.p)} por tentativa · ${tries(o.p)}`}</span></h3>
      <ol>${o.steps.map((s) => `<li><b>${esc(s.title)}</b>${s.p != null && s.p < 1 ? ` <small>(${pct(s.p)})</small>` : ""}<span>${esc(s.detail)}</span></li>`).join("")}</ol>
    </div>`).join("");
}

function renderPreview(sel, crafted) {
  const text = (g) => (g.type === crafted ? st.data.bench[g.type].text : g.best.text);
  const tag = (g) => (g.type === crafted ? " <small>(craftado)</small>" : g.des ? ` <small>(Abyss · ${esc(g.des)})</small>` : "");
  const line = (g) => `<li class="${g.type === crafted ? "crafted" : g.des ? "abyss" : ""}">${esc(text(g)).replace(/\n/g, "<br>")}${tag(g)}</li>`;
  const byGen = (gen) => sel.filter((g) => g.gen === gen).map(line).join("");
  $("preview").innerHTML = `
    <div class="tt-head"><span>${esc(st.base.name_pt ?? st.base.name)}</span><small>${esc(st.base.cls)}</small></div>
    <p class="tt-meta">Item level: <b>${st.ilvl}</b></p>
    ${st.base.implicits?.length ? `<ul class="tt-mods tt-implicit">${st.base.implicits.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
    <ul class="tt-mods">${byGen("prefix")}${byGen("suffix")}</ul>`;
}

document.querySelector("nav").onclick = (e) => e.target.dataset.game && setGame(e.target.dataset.game);
$("q").oninput = search;
$("ilvl").onchange = () => {
  st.ilvl = Math.max(1, Math.min(100, +$("ilvl").value || 1));
  $("ilvl").value = st.ilvl;
  renderMods();
};
$("presets").onclick = (e) => {
  const k = e.target.dataset.k;
  if (k === undefined) return;
  st.targets = new Set(k ? presetTargets(st.groups, k) : []);
  renderMods();
};
$("mods").onchange = (e) => {
  if (e.target.type !== "checkbox") return;
  e.target.checked ? st.targets.add(e.target.value) : st.targets.delete(e.target.value);
  renderRecipe();
};
setGame("poe1");

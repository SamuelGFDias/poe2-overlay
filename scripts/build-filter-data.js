// Gera data/filter-data.json: nomes válidos para filtros de loot (Class, BaseType, nomes de afixo para HasExplicitMod),
// usados pela conferência do filtro e pela ferramenta dados_filtro do assistente.
// Mesmas fontes da skill poe2-loot-filter:
// - RePoE (repoe-fork.github.io/poe2, extraído do cliente do jogo): classes, bases com atributos e defesa, mods
// - filtro do NeverSink (MIT, atualizado a cada patch): nomes que ele usa em Class ==, BaseType == e HasExplicitMod.
//   O RePoE às vezes atrasa; um nome que só o NeverSink tem também vale.
// Uso: npm run build-filter-data
'use strict';
const fs = require('fs');
const path = require('path');

const UA = 'poe2-overlay/0.1 (local build assistant)';
const REPOE = 'https://repoe-fork.github.io/poe2/';
const NEVERSINK =
  "https://raw.githubusercontent.com/NeverSinkDev/NeverSink-Filter-for-PoE2/main/NeverSink's%20filter%202%20-%201-REGULAR.filter";

async function get(url, json = true) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ao baixar ${url}`);
  return json ? res.json() : res.text();
}

const MARKUP = /\[([^\]|]+)\|([^\]]+)\]|\[([^\]]+)\]/g;
const cleanText = (t) => String(t || '').replace(MARKUP, (m, a, b, c) => b || c || a).replace(/\n/g, ' / ');

function neversinkNames(text) {
  const out = { Class: new Set(), BaseType: new Set(), HasExplicitMod: new Set() };
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const kw = s.split(/\s+/, 1)[0];
    const names = [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    if ((kw === 'Class' || kw === 'BaseType') && new RegExp(`^${kw}\\s+==`).test(s)) names.forEach((n) => out[kw].add(n));
    else if (kw === 'HasExplicitMod') names.forEach((n) => out[kw].add(n));
  }
  return out;
}

(async () => {
  const [itemClasses, baseItems, mods, nsText] = await Promise.all([
    get(REPOE + 'item_classes.json'),
    get(REPOE + 'base_items.json'),
    get(REPOE + 'mods.json'),
    get(NEVERSINK, false).catch((e) => {
      console.warn('Sem o filtro do NeverSink:', e.message);
      return '';
    }),
  ]);
  const ns = neversinkNames(nsText);

  const classById = {};
  for (const [id, v] of Object.entries(itemClasses)) if (v && v.name) classById[id] = v.name;

  // Bases lançadas, sem [DNT] e sem repetir nome
  const bases = [];
  const seen = new Set();
  for (const v of Object.values(baseItems)) {
    const name = v.name || '';
    if (v.release_state !== 'released' || !name || name.includes('[DNT]') || seen.has(name)) continue;
    seen.add(name);
    const p = v.properties || {};
    const num = (x) => (x == null ? 0 : typeof x === 'object' ? x.max ?? x.min ?? 0 : x);
    const def = {};
    if (num(p.armour)) def.ar = num(p.armour);
    if (num(p.evasion)) def.ev = num(p.evasion);
    if (num(p.energy_shield)) def.es = num(p.energy_shield);
    const req = v.requirements || {};
    const b = { n: name, c: classById[v.item_class] || v.item_class, l: v.drop_level || 1 };
    if (Object.keys(def).length) b.d = def;
    const r = {};
    if (req.strength) r.str = req.strength;
    if (req.dexterity) r.dex = req.dexterity;
    if (req.intelligence) r.int = req.intelligence;
    if (Object.keys(r).length) b.r = r;
    const elem = (v.tags || []).filter((t) => /_implicit_skill$/.test(t)).map((t) => t.replace('_implicit_skill', ''));
    if (elem.length) b.e = elem;
    bases.push(b);
  }

  // Afixos (nome usado em HasExplicitMod): agrupa tiers com o mesmo nome e o mesmo tipo de mod
  const affixMap = new Map();
  for (const v of Object.values(mods)) {
    if (v.domain !== 'item' || !['prefix', 'suffix'].includes(v.generation_type) || !v.name) continue;
    const slots = [...new Set((v.spawn_weights || []).filter((w) => w.weight > 0).map((w) => w.tag))].sort();
    if (!slots.length) continue;
    const key = `${v.name}|${v.type}`;
    const a = affixMap.get(key) || { a: v.name, k: v.generation_type === 'prefix' ? 'p' : 's', t: cleanText(v.text), l: v.required_level || 1, s: [] };
    a.l = Math.min(a.l, v.required_level || 1);
    a.s = [...new Set([...a.s, ...slots])].sort();
    if (v.is_essence_only) a.x = 1;
    affixMap.set(key, a);
  }

  const classes = [...new Set([...Object.values(classById), ...ns.Class])].sort();
  const out = {
    source: 'RePoE (repoe-fork.github.io/poe2) + NeverSink filter (MIT)',
    generated: new Date().toISOString().slice(0, 10),
    classes,
    neversink: { Class: [...ns.Class].sort(), BaseType: [...ns.BaseType].sort(), HasExplicitMod: [...ns.HasExplicitMod].sort() },
    bases,
    affixes: [...affixMap.values()],
  };
  const file = path.join(__dirname, '..', 'data', 'filter-data.json');
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(
    `OK: ${classes.length} classes, ${bases.length} bases, ${out.affixes.length} afixos, NeverSink ${ns.BaseType.size} bases -> ${file} (${Math.round(fs.statSync(file).size / 1024)} KB)`
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

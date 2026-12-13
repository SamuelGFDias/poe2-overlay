// Baixa a árvore de passivas do PoE2 dos dados do Path of Building 2 e gera data/tree.json compacto.
// Uso: npm run build-tree [-- 1_0]   (versão da árvore; padrão: a mais recente listada no PoB2)
'use strict';
const fs = require('fs');
const path = require('path');
const { parseLuaTable } = require('./lua-table');

const RAW = 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src';

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'poe2-overlay (tree builder)' } });
  if (!res.ok) throw new Error(`${res.status} ao baixar ${url}`);
  return res.text();
}

async function latestVersion() {
  const src = await get(`${RAW}/GameVersions.lua`);
  const m = /treeVersionList\s*=\s*\{([^}]*)\}/.exec(src);
  const list = [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  return list[list.length - 1];
}

function nodeType(n) {
  if (n.classesStart) return 'start';
  if (n.isAscendancyStart) return 'ascStart';
  if (n.isKeystone) return 'keystone';
  if (n.isJewelSocket) return 'jewel';
  if (n.isNotable) return 'notable';
  if (n.isAttribute) return 'attribute';
  return 'small';
}

(async () => {
  const version = process.argv[2] || (await latestVersion());
  console.log('Árvore versão', version);
  const tree = parseLuaTable(await get(`${RAW}/TreeData/${version}/tree.lua`));

  const nodes = {};
  for (const [id, n] of Object.entries(tree.nodes)) {
    if (n.isOnlyImage) continue;
    const out = { n: n.name, t: nodeType(n) };
    if (n.stringId) out.i = n.stringId; // id de texto do jogo (Build Planner da GGG)
    if (n.stats && n.stats.length) out.s = n.stats.flatMap((s) => String(s).split('\n'));
    if (n.ascendancyName) out.a = n.ascendancyName;
    if (n.classesStart) out.cls = n.classesStart;
    if (n.options) {
      // Versões do nó por classe (ex.: Elemental Force vira Power of the Dead para a Witch): nome e status de cada uma
      out.o = {};
      for (const [key, o] of Object.entries(n.options)) {
        if (!o || !o.name) continue;
        out.o[key] = { n: o.name };
        if (o.stats && o.stats.length) out.o[key].s = o.stats.flatMap((s) => String(s).split('\n'));
      }
    }
    out.c = (n.connections || []).map((c) => c.id);
    nodes[id] = out;
  }
  // Grafo não direcionado e só entre nós que existem
  for (const [id, n] of Object.entries(nodes)) {
    n.c = n.c.filter((c) => nodes[c]);
    for (const c of n.c) {
      const other = nodes[c];
      if (!other.c.includes(Number(id))) other.c.push(Number(id));
    }
  }

  const classes = tree.classes.map((c) => ({
    name: c.name,
    id: c.integerId,
    ascendancies: c.ascendancies.map((a) => a.name),
    ascendancyIds: c.ascendancies.map((a) => a.internalId || ''), // ex.: Witch3 (Build Planner)
  }));

  const outFile = path.join(__dirname, '..', 'data', 'tree.json');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify({ version, classes, nodes }));
  console.log(`OK: ${Object.keys(nodes).length} nós -> ${outFile}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

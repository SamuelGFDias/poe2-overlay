// Consultas na árvore de passivas do PoE2 (data/tree.json, gerado por scripts/build-tree.js).
'use strict';
const fs = require('fs');
const path = require('path');

let TREE = null;
function tree() {
  if (!TREE) {
    const file = path.join(__dirname, '..', 'data', 'tree.json');
    TREE = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  return TREE;
}

const TYPE_PT = {
  keystone: 'keystone',
  notable: 'notável',
  jewel: 'encaixe de joia',
  attribute: 'atributo',
  small: 'pequeno',
  start: 'início de classe',
  ascStart: 'início de ascendência',
};

/**
 * Nome e status do nó como a classe do jogador vê. Alguns nós mudam conforme a classe
 * (ex.: o 3823 é Elemental Force, mas para a Witch é Power of the Dead, com outros status).
 */
function variant(n, className) {
  const o = n.o && !Array.isArray(n.o) && className ? n.o[className] : null;
  return o ? { n: o.n, s: o.s || n.s, base: n.n } : { n: n.n, s: n.s };
}

function describe(id, className = '') {
  const n = tree().nodes[id];
  if (!n) return { id: Number(id), name: '(nó desconhecido)' };
  const v = variant(n, className);
  const d = { id: Number(id), name: v.n, type: TYPE_PT[n.t] || n.t };
  if (v.s) d.stats = v.s;
  if (n.a) d.ascendancy = n.a;
  if (v.base) d.classVersion = `versão da ${className}; para outras classes este nó é "${v.base}"`;
  return d;
}

/** Pode passar por este nó ao calcular caminhos? (não atravessa outras ascendências nem inícios de classe) */
function walkable(n, ascendancy) {
  if (n.t === 'start' || n.t === 'ascStart') return false;
  if (n.a && n.a !== ascendancy) return false;
  return true;
}

/** BFS a partir dos nós alocados. Retorna distância (pontos) e predecessor de cada nó alcançado. */
function bfs(allocated, ascendancy, maxDist) {
  const nodes = tree().nodes;
  const dist = new Map();
  const prev = new Map();
  const queue = [];
  for (const id of allocated) {
    if (nodes[id]) {
      dist.set(Number(id), 0);
      queue.push(Number(id));
    }
  }
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const d = dist.get(cur);
    if (d >= maxDist) continue;
    for (const nb of nodes[cur].c) {
      if (dist.has(nb)) continue;
      const n = nodes[nb];
      if (!n || !walkable(n, ascendancy)) continue;
      // nós de ascendência só se conectam a partir de outros nós da mesma ascendência
      if (n.a && !nodes[cur].a && nodes[cur].t !== 'ascStart') continue;
      dist.set(nb, d + 1);
      prev.set(nb, cur);
      queue.push(nb);
    }
  }
  return { dist, prev };
}

function allocatedSummary(allocated, className = '') {
  const nodes = tree().nodes;
  const groups = { keystone: [], notable: [], jewel: [], ascendancy: [] };
  const smallStats = {};
  let attributes = 0;
  for (const id of allocated) {
    const raw = nodes[id];
    if (!raw) continue;
    const v = variant(raw, className);
    const n = { ...raw, n: v.n, s: v.s };
    if (n.a) {
      if (n.t !== 'ascStart') groups.ascendancy.push(n.n);
    } else if (n.t === 'keystone') groups.keystone.push(n.n);
    else if (n.t === 'notable') groups.notable.push(n.n);
    else if (n.t === 'jewel') groups.jewel.push(n.n);
    else if (n.t === 'attribute') attributes++;
    else if (n.t === 'small' && n.s) {
      for (const s of n.s) smallStats[s] = (smallStats[s] || 0) + 1;
    }
  }
  return { ...groups, attributeNodes: attributes, smallNodeStats: smallStats, total: allocated.length };
}

/** Notáveis/keystones/joias não alocados a até maxDist pontos da árvore atual. */
function nearbyNotables({ allocated, ascendancy, className = '', maxDist = 6, query = '', limit = 25 }) {
  const nodes = tree().nodes;
  const { dist, prev } = bfs(allocated, ascendancy, maxDist);
  const q = query.toLowerCase();
  const out = [];
  for (const [id, d] of dist) {
    if (d === 0) continue;
    const n = nodes[id];
    if (!['notable', 'keystone', 'jewel'].includes(n.t)) continue;
    if (n.a && n.a !== ascendancy) continue;
    const v = variant(n, className);
    if (q && !(v.n + ' ' + (v.s || []).join(' ')).toLowerCase().includes(q)) continue;
    out.push({ ...describe(id, className), pointsNeeded: d, path: pathTo(prev, id).map((p) => variant(nodes[p], className).n) });
  }
  out.sort((a, b) => a.pointsNeeded - b.pointsNeeded);
  return out.slice(0, limit);
}

function pathTo(prev, id) {
  const path = [];
  let cur = id;
  while (prev.has(cur)) {
    path.unshift(cur);
    cur = prev.get(cur);
  }
  return path;
}

/** Busca nós por nome ou texto de status; informa a distância da árvore atual quando houver. */
function searchNodes({ query, allocated = [], ascendancy = '', className = '', limit = 20, types }) {
  const nodes = tree().nodes;
  const q = String(query || '').toLowerCase();
  if (!q) return [];
  const { dist } = bfs(allocated, ascendancy, 40);
  const allocSet = new Set(allocated.map(Number));
  const res = [];
  for (const [id, n] of Object.entries(nodes)) {
    if (types && types.length && !types.includes(n.t)) continue;
    if (n.t === 'small' && !(types && types.includes('small'))) continue;
    const v = variant(n, className);
    const hay = (v.n + ' ' + (v.s || []).join(' ')).toLowerCase();
    if (!hay.includes(q)) continue;
    const d = dist.get(Number(id));
    res.push({
      ...describe(id, className),
      allocated: allocSet.has(Number(id)),
      pointsNeeded: d === undefined ? null : d,
    });
  }
  res.sort((a, b) => (a.pointsNeeded ?? 999) - (b.pointsNeeded ?? 999));
  return res.slice(0, limit);
}

/** Caminho mais curto da árvore atual até um nó. */
function pathToNode({ allocated, ascendancy, className = '', nodeId }) {
  const nodes = tree().nodes;
  if (!nodes[nodeId]) return { error: `Nó ${nodeId} não existe na árvore ${tree().version}.` };
  const { dist, prev } = bfs(allocated, ascendancy, 60);
  if (!dist.has(Number(nodeId))) return { error: 'Nó fora de alcance a partir da árvore atual.' };
  const ids = pathTo(prev, Number(nodeId));
  return { pointsNeeded: ids.length, path: ids.map((i) => describe(i, className)) };
}

module.exports = { tree, describe, allocatedSummary, nearbyNotables, searchNodes, pathToNode };

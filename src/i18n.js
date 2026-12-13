// Nomes oficiais em português do Brasil, como aparecem no jogo, para os nomes em inglês do Path of Building.
// Dados em data/i18n-pt.json (gerados por scripts/build-i18n.js a partir dos dados de trade da GGG).
// Passivas da árvore: só os notáveis que uma joia pode atribuir têm nome ("Allocates X" = "Atribui Y");
// para os outros, o efeito de cada linha é traduzido como modificador.
'use strict';
const path = require('path');

let DATA = null;
const clean = (s) => (s ? String(s).replace(/[\u3164\u200b]/g, '').trim() : s);
function data() {
  if (!DATA) {
    try {
      DATA = require(path.join(__dirname, '..', 'data', 'i18n-pt.json'));
    } catch {
      DATA = { items: {}, uniques: {}, stats: {}, currency: {} };
    }
    // Modificadores: o texto em inglês usa # no lugar dos números
    DATA.statKeys = DATA.statKeys || Object.keys(DATA.stats);
  }
  return DATA;
}

/** Tradução oficial de um nome (item, base, gema, único, moeda) ou de uma linha de modificador. null se não houver. */
function translate(text) {
  const d = data();
  const s = String(text || '').trim();
  if (!s) return null;
  const direct = clean(d.items[s]) || clean(d.uniques[s]) || clean(d.currency[s]);
  if (direct) return direct;
  // Modificador com números: troca os números por # e devolve a versão em português com os mesmos números
  const nums = s.match(/[+-]?\d+(?:\.\d+)?/g) || [];
  const key = s.replace(/[+-]?\d+(?:\.\d+)?/g, '#').replace(/^\+#/, '+#');
  const pt = d.stats[key] || d.stats[key.replace(/^\+#/, '#')];
  if (pt) {
    let i = 0;
    return clean(pt).replace(/[+-]?#/g, (m) => (i < nums.length ? (m.startsWith('+') && !nums[i].startsWith('+') ? '+' : '') + nums[i++] : m));
  }
  return null;
}

/** Nome oficial de um notável da árvore, quando os dados têm (via "Allocates X"). null se não houver. */
function translateNode(name) {
  const pt = clean(data().stats[`Allocates ${name}`]);
  return pt ? pt.replace(/^Atribui\s+/i, '') : null;
}

/**
 * Acrescenta a um nó da árvore (ou a uma lista/objeto com nós) o nome em português e o efeito traduzido.
 * Quando não há nome oficial, avisa, para o assistente não mandar procurar o nome em inglês no jogo.
 */
function localizeNodes(v) {
  if (Array.isArray(v)) return v.map(localizeNodes);
  if (!v || typeof v !== 'object') return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = typeof x === 'object' ? localizeNodes(x) : x;
  if (typeof v.name === 'string' && 'id' in v && 'type' in v) {
    out.nome_pt = translateNode(v.name) || '(sem nome oficial em português: no jogo, busque por uma palavra do efeito_pt)';
    if (Array.isArray(v.stats)) out.efeito_pt = v.stats.map((s) => translate(s) || s);
  }
  return out;
}

/** Glossário inglês -> português dos nomes que aparecem no personagem (gemas, bases, únicos, modificadores). */
function characterGlossary(ch) {
  const pairs = new Map();
  const tryAdd = (en) => {
    const pt = translate(en);
    if (pt && !pairs.has(en)) pairs.set(en, pt);
  };
  for (const g of ch.skillGroups || []) for (const gem of g.gems) tryAdd(gem.name);
  for (const text of Object.values(ch.equipment || {})) {
    for (const line of String(text).split('\n')) {
      if (/^Rarity:/i.test(line)) continue;
      tryAdd(line.replace(/\s*\((?:implicit|crafted|enchant|rune|fractured|desecrated)\)$/i, ''));
    }
  }
  return [...pairs].map(([en, pt]) => `${en} = ${pt}`);
}

module.exports = { translate, translateNode, localizeNodes, characterGlossary };

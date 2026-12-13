// Nomes oficiais em português do Brasil, como aparecem no jogo, para os nomes em inglês do Path of Building.
// Dados em data/i18n-pt.json (gerados por scripts/build-i18n.js a partir dos dados de trade da GGG).
// Passivas da árvore não estão nesses dados.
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

module.exports = { translate, characterGlossary };

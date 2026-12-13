// Gera data/i18n-pt.json: nomes oficiais em português do Brasil (como aparecem no jogo) para os nomes em inglês
// que o Path of Building usa. Fonte: dados públicos do site de trade da GGG, em inglês (www) e português (br),
// que vêm na mesma ordem (itens) ou com o mesmo id (modificadores e moedas).
// Uso: npm run build-i18n
'use strict';
const fs = require('fs');
const path = require('path');
const { align } = require('./align-lists');

const UA = 'poe2-overlay/0.1 (local build assistant)';
async function get(host, kind) {
  const url = `https://${host}.pathofexile.com/api/trade2/data/${kind}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ao baixar ${url}`);
  return (await res.json()).result;
}

(async () => {
  const [enItems, ptItems, enStats, ptStats, enStatic, ptStatic] = await Promise.all([
    get('www', 'items'),
    get('br', 'items'),
    get('www', 'stats'),
    get('br', 'stats'),
    get('www', 'static'),
    get('br', 'static'),
  ]);
  const out = { source: 'GGG trade data (www/br.pathofexile.com/api/trade2/data)', generated: new Date().toISOString().slice(0, 10), items: {}, uniques: {}, stats: {}, currency: {} };
  let skipped = 0;
  const add = (map, en, pt) => {
    if (pt) pt = String(pt).replace(/[\u3164\u200b]/g, '').trim(); // caracteres invisíveis que vêm em alguns textos
    if (en && pt && en !== pt && !map[en]) map[en] = pt;
  };

  // Itens: a lista em português segue a ordem da inglesa, mas às vezes tem alguns a menos (nomes que ficaram
  // iguais na tradução). Os únicos batem um a um; as bases dos únicos viram âncoras para alinhar as bases.
  const anchor = {};
  for (const enCat of enItems) {
    const ptCat = ptItems.find((c) => c.id === enCat.id);
    if (!ptCat) continue;
    const eu = enCat.entries.filter((e) => e.name);
    const pu = ptCat.entries.filter((e) => e.name);
    if (eu.length !== pu.length) {
      skipped++;
      continue;
    }
    eu.forEach((e, i) => {
      add(out.uniques, e.name, pu[i].name);
      anchor[e.type] = pu[i].type;
    });
  }
  for (const enCat of enItems) {
    const ptCat = ptItems.find((c) => c.id === enCat.id);
    if (!ptCat) continue;
    const eb = enCat.entries.filter((e) => !e.name).map((e) => e.type);
    const pb = ptCat.entries.filter((e) => !e.name).map((e) => e.type);
    const { pairs, dropped } = align(eb, pb, anchor);
    for (const [en, pt] of pairs) add(out.items, en, pt);
    if (dropped.length) out.untranslated = (out.untranslated || []).concat(dropped);
  }
  // Modificadores: mesmo id
  const ptById = new Map();
  for (const g of ptStats) for (const e of g.entries) ptById.set(e.id, e.text);
  for (const g of enStats) for (const e of g.entries) add(out.stats, e.text, ptById.get(e.id));
  // Moedas e afins: mesmo id
  const ptStaticById = new Map();
  for (const g of ptStatic) for (const e of g.entries) ptStaticById.set(e.id, e.text);
  for (const g of enStatic) for (const e of g.entries) add(out.currency, e.text, ptStaticById.get(e.id));

  const file = path.join(__dirname, '..', 'data', 'i18n-pt.json');
  fs.writeFileSync(file, JSON.stringify(out));
  const n = (o) => Object.keys(o).length;
  console.log(`OK: ${n(out.items)} itens/gemas, ${n(out.uniques)} únicos, ${n(out.stats)} modificadores, ${n(out.currency)} moedas -> ${file}` + (skipped ? ` (${skipped} categorias puladas: tamanhos diferentes)` : ''));
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

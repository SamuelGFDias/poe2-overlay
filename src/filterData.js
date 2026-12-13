// Nomes válidos para filtros de loot: classes (Class), bases (BaseType) e nomes de afixo (HasExplicitMod).
// Dados em data/filter-data.json (npm run build-filter-data), das mesmas fontes da skill poe2-loot-filter:
// RePoE (extraído do cliente) e o filtro do NeverSink (MIT). Um nome que só o NeverSink tem também vale.
'use strict';
const path = require('path');

let D = null;
function data() {
  if (D) return D;
  let raw;
  try {
    raw = require(path.join(__dirname, '..', 'data', 'filter-data.json'));
  } catch {
    raw = null;
  }
  if (!raw) return (D = { ok: false });
  const ns = raw.neversink || {};
  D = {
    ok: true,
    raw,
    Class: new Set([...raw.classes, ...(ns.Class || [])]),
    BaseType: new Set([...raw.bases.map((b) => b.n), ...(ns.BaseType || [])]),
    HasExplicitMod: new Set([...raw.affixes.map((a) => a.a), ...(ns.HasExplicitMod || [])]),
  };
  return D;
}

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Confere os nomes de uma linha Class / BaseType / HasExplicitMod. Devolve a lista de problemas. */
function checkNames(kw, args) {
  const d = data();
  if (!d.ok || !d[kw]) return [];
  const exact = /^==/.test(args) || kw === 'HasExplicitMod';
  const names = [...args.matchAll(/"([^"]+)"|(?<![>=<!\w])([A-Za-z][\w']*)/g)]
    .map((m) => m[1] || m[2])
    .filter((n) => n && !/^\d/.test(n));
  const problems = [];
  for (const n of names) {
    if (exact ? d[kw].has(n) : [...d[kw]].some((x) => x.includes(n))) continue;
    problems.push(`${kw} "${n}" não existe nos dados do jogo${exact ? ' (confira com dados_filtro)' : ' (nenhum nome contém esse trecho)'}`);
  }
  return problems;
}

/** Consulta para o assistente: classes, bases ou afixos que casam com o trecho (inglês). */
function lookup({ tipo, busca = '', classe = '', limite = 40 }) {
  const d = data();
  if (!d.ok) throw new Error('Dados de filtro ausentes: rode npm run build-filter-data.');
  const q = norm(busca);
  const max = Math.min(Number(limite) || 40, 80);
  if (tipo === 'classes') return d.raw.classes.filter((c) => norm(c).includes(q)).slice(0, max);
  if (tipo === 'bases') {
    const c = norm(classe);
    return d.raw.bases
      .filter((b) => (!q || norm(b.n).includes(q)) && (!c || norm(b.c).includes(c)))
      .sort((a, b) => a.l - b.l)
      .slice(0, max)
      .map((b) => ({ base: b.n, classe: b.c, nivel_drop: b.l, defesa: b.d, requisitos: b.r, elemento: b.e }));
  }
  if (tipo === 'afixos') {
    const c = norm(classe);
    return d.raw.affixes
      .filter((a) => (!q || norm(a.t).includes(q) || norm(a.a).includes(q)) && (!c || a.s.some((s) => norm(s).includes(c))))
      .sort((a, b) => a.l - b.l)
      .slice(0, max)
      .map((a) => ({ nome: a.a, tipo: a.k === 'p' ? 'prefixo' : 'sufixo', texto: a.t, nivel: a.l, onde: a.s.join(', '), so_essencia: !!a.x }));
  }
  throw new Error('tipo precisa ser classes, bases ou afixos.');
}

module.exports = { checkNames, lookup };

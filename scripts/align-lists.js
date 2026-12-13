// Alinha duas listas (en, pt) na mesma ordem, onde pt pode ter alguns itens a menos.
// Programação dinâmica com pontuação por palavras em comum, algarismos romanos e tamanho parecido.
function tokens(s) { return new Set(String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 || /\d/.test(w))); }
function roman(s) { const m = / (I{1,3}|IV|V)$/.exec(s); return m ? m[1] : ''; }
function score(a, b, anchor) {
  if (anchor && anchor[a] !== undefined) return anchor[a] === b ? 20 : -20;
  const ta = tokens(a), tb = tokens(b);
  let shared = 0; for (const t of ta) if (tb.has(t)) shared++;
  const ra = roman(a), rb = roman(b);
  const r = ra || rb ? (ra === rb ? 2 : -3) : 0;
  const len = -Math.abs(Math.log((a.length + 3) / (b.length + 3)));
  return 1 + 3 * shared + r + len;
}
function align(en, pt, anchor) {
  const m = en.length, n = pt.length, GAP = -1.5;
  const dp = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
  const bt = Array.from({ length: m + 1 }, () => new Uint8Array(n + 1));
  for (let i = 1; i <= m; i++) { dp[i][0] = i * GAP; bt[i][0] = 1; }
  for (let j = 1; j <= n; j++) { dp[0][j] = j * GAP * 10; bt[0][j] = 2; }
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const d = dp[i - 1][j - 1] + score(en[i - 1], pt[j - 1], anchor), u = dp[i - 1][j] + GAP, l = dp[i][j - 1] + GAP * 10;
    if (d >= u && d >= l) { dp[i][j] = d; bt[i][j] = 0; } else if (u >= l) { dp[i][j] = u; bt[i][j] = 1; } else { dp[i][j] = l; bt[i][j] = 2; }
  }
  const pairs = []; const dropped = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    const b = bt[i][j];
    if (i > 0 && j > 0 && b === 0) { pairs.push([en[i - 1], pt[j - 1]]); i--; j--; }
    else if (i > 0 && (b === 1 || j === 0)) { dropped.push(en[i - 1]); i--; }
    else j--;
  }
  return { pairs: pairs.reverse(), dropped };
}
module.exports = { align };

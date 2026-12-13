// Markdown simples para as respostas do assistente: negrito, código, títulos e tabelas.
// Tudo é escapado antes; só as tags geradas aqui entram no HTML.
(function (root) {
  const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function inline(s) {
    return escape(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`\n]+)`/g, '<code>$1</code>');
  }

  const SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  const isRow = (line) => /^\s*\|.*\|\s*$/.test(line) || (/\|/.test(line) && /^\s*\|/.test(line));

  function cells(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map((c) => c.trim());
  }

  function align(sep) {
    return cells(sep).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : ''));
  }

  function table(head, sep, rows) {
    const al = align(sep);
    const td = (tag, c, i) => `<${tag}${al[i] ? ` style="text-align:${al[i]}"` : ''}>${inline(c)}</${tag}>`;
    const h = cells(head).map((c, i) => td('th', c, i)).join('');
    const b = rows.map((r) => '<tr>' + cells(r).map((c, i) => td('td', c, i)).join('') + '</tr>').join('');
    return `<div class="tbl"><table><thead><tr>${h}</tr></thead><tbody>${b}</tbody></table></div>`;
  }

  function render(text) {
    const lines = String(text).split('\n');
    const out = [];
    let buf = [];
    const flush = () => {
      if (!buf.length) return;
      out.push({ html: buf.map((l) => {
        const m = /^#{1,4} (.*)$/.exec(l);
        return m ? `<strong>${inline(m[1])}</strong>` : inline(l);
      }).join('\n') });
      buf = [];
    };
    for (let i = 0; i < lines.length; i++) {
      if (isRow(lines[i]) && i + 1 < lines.length && SEP.test(lines[i + 1])) {
        flush();
        const head = lines[i];
        const sep = lines[i + 1];
        const rows = [];
        i += 2;
        while (i < lines.length && isRow(lines[i]) && lines[i].trim()) rows.push(lines[i++]);
        i--;
        out.push({ html: table(head, sep, rows), block: true });
      } else buf.push(lines[i]);
    }
    flush();
    // a tabela é um bloco: remove a linha em branco colada nela para não abrir espaço duplo
    return out
      .map((p, idx) => {
        if (p.block) return p.html;
        let h = p.html;
        if (out[idx + 1] && out[idx + 1].block) h = h.replace(/\n+$/, '');
        if (out[idx - 1] && out[idx - 1].block) h = h.replace(/^\n+/, '');
        return h;
      })
      .join('');
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { render };
  else root.renderMarkdown = render;
})(this);

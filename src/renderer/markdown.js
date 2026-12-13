// Markdown das respostas do assistente: parágrafos, títulos, listas (com níveis), tabelas,
// blocos de código, citações, separadores, negrito, itálico, código e links.
// Todo o texto é escapado antes; só as tags geradas aqui entram no HTML.
(function (root) {
  const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function inline(s) {
    const codes = [];
    let h = escape(s).replace(/`([^`\n]+)`/g, (_m, c) => `\u0000${codes.push(c) - 1}\u0000`);
    h = h
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__(.+?)__/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1<em>$2</em>')
      .replace(/(^|[^_\w])_(?!\s)([^_\n]+?)_(?!\w)/g, '$1<em>$2</em>')
      .replace(/~~(.+?)~~/g, '<s>$1</s>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return h.replace(/\u0000(\d+)\u0000/g, (_m, i) => `<code>${codes[i]}</code>`);
  }

  const SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  const ROW = /^\s*\|/;
  const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  const HEAD = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
  const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
  const FENCE = /^\s*(```|~~~)/;

  function cells(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map((c) => c.trim());
  }

  function table(head, sep, rows) {
    const al = cells(sep).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : ''));
    const cell = (tag, c, i) => `<${tag}${al[i] ? ` style="text-align:${al[i]}"` : ''}>${inline(c)}</${tag}>`;
    const h = cells(head).map((c, i) => cell('th', c, i)).join('');
    const b = rows.map((r) => '<tr>' + cells(r).map((c, i) => cell('td', c, i)).join('') + '</tr>').join('');
    return `<div class="tbl"><table><thead><tr>${h}</tr></thead><tbody>${b}</tbody></table></div>`;
  }

  // Lista com níveis pela indentação; linhas soltas logo abaixo de um item continuam o item.
  function list(items) {
    let html = '';
    const stack = []; // {indent, tag}
    const open = (indent, tag, start) => {
      stack.push({ indent, tag });
      html += tag === 'ol' && start !== 1 ? `<ol start="${start}">` : `<${tag}>`;
    };
    const close = () => {
      const t = stack.pop();
      html += `</li></${t.tag}>`;
    };
    for (const it of items) {
      const tag = /\d/.test(it.marker) ? 'ol' : 'ul';
      while (stack.length && it.indent < stack[stack.length - 1].indent) close();
      const top = stack[stack.length - 1];
      if (!top || it.indent > top.indent) open(it.indent, tag, parseInt(it.marker, 10));
      else if (top.tag !== tag) {
        close();
        open(it.indent, tag, parseInt(it.marker, 10));
      } else html += '</li>';
      html += '<li>' + it.lines.map(inline).join('<br>');
    }
    while (stack.length) close();
    return html;
  }

  function render(text) {
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let para = [];
    const flush = () => {
      if (para.length) out.push('<p>' + para.map(inline).join('<br>') + '</p>');
      para = [];
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let m;
      if (!line.trim()) {
        flush();
      } else if (FENCE.test(line)) {
        flush();
        const fence = line.trim().slice(0, 3);
        const code = [];
        for (i++; i < lines.length && !lines[i].trim().startsWith(fence); i++) code.push(lines[i]);
        out.push('<pre><code>' + escape(code.join('\n')) + '</code></pre>');
      } else if (ROW.test(line) && i + 1 < lines.length && SEP.test(lines[i + 1])) {
        flush();
        const rows = [];
        const head = line;
        const sep = lines[i + 1];
        for (i += 2; i < lines.length && ROW.test(lines[i]); i++) rows.push(lines[i]);
        i--;
        out.push(table(head, sep, rows));
      } else if ((m = HEAD.exec(line))) {
        flush();
        const level = Math.min(m[1].length + 2, 6); // # vira h3: títulos menores, cabem no overlay
        out.push(`<h${level}>${inline(m[2])}</h${level}>`);
      } else if (HR.test(line)) {
        flush();
        out.push('<hr>');
      } else if (LIST.test(line)) {
        flush();
        const items = [];
        for (; i < lines.length; i++) {
          const l = lines[i];
          const lm = LIST.exec(l);
          if (lm) items.push({ indent: lm[1].replace(/\t/g, '    ').length, marker: lm[2], lines: [lm[3]] });
          else if (l.trim() && /^\s+/.test(l) && !ROW.test(l) && items.length) items[items.length - 1].lines.push(l.trim());
          else if (!l.trim() && i + 1 < lines.length && LIST.test(lines[i + 1])) continue;
          else break;
        }
        i--;
        out.push(list(items));
      } else if (/^\s*>/.test(line)) {
        flush();
        const q = [];
        for (; i < lines.length && /^\s*>/.test(lines[i]); i++) q.push(lines[i].replace(/^\s*>\s?/, ''));
        i--;
        out.push('<blockquote>' + render(q.join('\n')) + '</blockquote>');
      } else {
        para.push(line);
      }
    }
    flush();
    return out.join('');
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { render };
  else root.renderMarkdown = render;
})(this);

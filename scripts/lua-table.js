// Parser mínimo de tabelas Lua literais (o formato dos arquivos de dados do Path of Building).
// Suporta: { }, chave=valor, ["chave"]=valor, [n]=valor, strings "..." / '...' / [[...]],
// números, true/false/nil e comentários --.
'use strict';

function parseLuaTable(src) {
  let i = 0;
  const n = src.length;

  function ws() {
    for (;;) {
      while (i < n && /\s/.test(src[i])) i++;
      if (src[i] === '-' && src[i + 1] === '-') {
        if (src[i + 2] === '[' && src[i + 3] === '[') {
          const end = src.indexOf(']]', i + 4);
          i = end < 0 ? n : end + 2;
        } else {
          while (i < n && src[i] !== '\n') i++;
        }
        continue;
      }
      break;
    }
  }

  function str() {
    const q = src[i];
    if (q === '[') {
      // [[long string]] ou [==[ ... ]==]
      let j = i + 1, eq = 0;
      while (src[j] === '=') { eq++; j++; }
      const close = ']' + '='.repeat(eq) + ']';
      const end = src.indexOf(close, j + 1);
      let s = src.slice(j + 1, end);
      if (s.startsWith('\n')) s = s.slice(1);
      i = end + close.length;
      return s;
    }
    i++;
    let out = '';
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') {
        const c = src[i + 1];
        const map = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'", '\n': '\n' };
        if (c in map) { out += map[c]; i += 2; continue; }
        if (/\d/.test(c)) {
          const m = /^\d{1,3}/.exec(src.slice(i + 1));
          out += String.fromCharCode(parseInt(m[0], 10));
          i += 1 + m[0].length;
          continue;
        }
        out += c; i += 2; continue;
      }
      out += src[i++];
    }
    i++;
    return out;
  }

  function value() {
    ws();
    const c = src[i];
    if (c === '{') return table();
    if (c === '"' || c === "'") return str();
    if (c === '[' && (src[i + 1] === '[' || src[i + 1] === '=')) return str();
    const m = /^(-?(?:0x[0-9a-fA-F]+|\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|true|false|nil)/.exec(src.slice(i, i + 64));
    if (!m) throw new Error('Valor Lua inesperado na posição ' + i + ': ' + src.slice(i, i + 40));
    i += m[0].length;
    if (m[0] === 'true') return true;
    if (m[0] === 'false') return false;
    if (m[0] === 'nil') return null;
    return Number(m[0]);
  }

  function table() {
    i++; // {
    const obj = {};
    let arrIndex = 1;
    let isArray = true;
    for (;;) {
      ws();
      if (src[i] === '}') { i++; break; }
      let key;
      if (src[i] === '[' && src[i + 1] !== '[' && src[i + 1] !== '=') {
        i++;
        key = value();
        ws(); i++; // ]
        ws(); i++; // =
      } else {
        const m = /^[A-Za-z_][A-Za-z0-9_]*\s*=(?!=)/.exec(src.slice(i, i + 200));
        if (m) {
          key = m[0].replace(/\s*=$/, '');
          i += m[0].length;
        } else {
          key = arrIndex++;
        }
      }
      const v = value();
      if (typeof key !== 'number') isArray = false;
      obj[key] = v;
      ws();
      if (src[i] === ',' || src[i] === ';') i++;
    }
    if (isArray) {
      const keys = Object.keys(obj).map(Number);
      if (keys.length && keys.every((k, idx) => k === idx + 1)) return keys.map((k) => obj[k]);
      if (!keys.length) return [];
    }
    return obj;
  }

  ws();
  if (src.startsWith('return', i)) i += 6;
  return value();
}

module.exports = { parseLuaTable };

// Notas da release a partir do CHANGELOG.md, usadas pelo pipeline de release (.github/workflows/release.yml).
// Uso: node scripts/release-notes.js v0.2.0 [arquivo-de-saida]
// Falha se a tag não bater com a versão do package.json ou se o CHANGELOG não tiver a seção da versão.
'use strict';
const fs = require('fs');
const path = require('path');

function sectionFor(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith(`## [${version}]`));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && (l.startsWith('## [') || /^\[[^\]]+\]:\s/.test(l)));
  if (end < 0) end = lines.length;
  return lines.slice(start + 1, end).join('\n').trim();
}

function releaseNotes(tag, { pkg, changelog }) {
  const version = String(tag || '').replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Tag inválida: "${tag}". Use vX.Y.Z.`);
  if (pkg.version !== version) throw new Error(`A tag ${tag} não bate com a versão do package.json (${pkg.version}).`);
  const body = sectionFor(changelog, version);
  if (!body) throw new Error(`O CHANGELOG.md não tem a seção "## [${version}]".`);
  return body;
}

module.exports = { sectionFor, releaseNotes };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  try {
    const notes = releaseNotes(process.argv[2], {
      pkg: JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')),
      changelog: fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'),
    });
    const out = process.argv[3];
    if (out) fs.writeFileSync(out, notes + '\n');
    else process.stdout.write(notes + '\n');
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

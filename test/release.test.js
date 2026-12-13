'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { releaseNotes, sectionFor } = require('../scripts/release-notes');

const CHANGELOG = `# Changelog

## [Não lançado]

## [0.2.0] - 2026-12-13

### Adicionado

- Instalador.

## [0.1.0] - 2026-12-13

- Primeira versão.

[0.2.0]: https://example.com/v0.2.0
`;

test('notas da release: pega só a seção da versão', () => {
  assert.strictEqual(releaseNotes('v0.2.0', { pkg: { version: '0.2.0' }, changelog: CHANGELOG }), '### Adicionado\n\n- Instalador.');
  assert.strictEqual(sectionFor(CHANGELOG, '0.1.0'), '- Primeira versão.');
});

test('notas da release: recusa tag diferente da versão, tag mal formada e seção ausente', () => {
  assert.throws(() => releaseNotes('v0.3.0', { pkg: { version: '0.2.0' }, changelog: CHANGELOG }), /não bate/);
  assert.throws(() => releaseNotes('0.2', { pkg: { version: '0.2.0' }, changelog: CHANGELOG }), /inválida/);
  assert.throws(() => releaseNotes('v0.9.0', { pkg: { version: '0.9.0' }, changelog: CHANGELOG }), /não tem a seção/);
});

test('o CHANGELOG do projeto tem a seção da versão do package.json', () => {
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(sectionFor(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), pkg.version));
});

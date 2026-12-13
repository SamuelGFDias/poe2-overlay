// Integração local com o Path of Building 2: lê as builds que ele salva em disco.
// O PoB2 faz o login na GGG e importa o personagem; o overlay só lê o arquivo .xml que ele grava,
// sem usar o login nem a API da GGG.
'use strict';
const fs = require('fs');
const path = require('path');

/** Pasta de dados do PoB2 instalado (Documentos\Path of Building (PoE2)). */
function pobUserDir(documentsDir) {
  return path.join(documentsDir, 'Path of Building (PoE2)');
}

/** Pasta das builds: a padrão, ou a que o jogador escolheu no PoB2 (Settings.xml, atributo buildPath). */
function buildsDir(documentsDir) {
  const userDir = pobUserDir(documentsDir);
  try {
    const settings = fs.readFileSync(path.join(userDir, 'Settings.xml'), 'utf8');
    const m = /\bbuildPath="([^"]+)"/.exec(settings);
    if (m && fs.existsSync(m[1])) return m[1];
  } catch {
    // sem Settings.xml: PoB2 nunca aberto ou usando o padrão
  }
  return path.join(userDir, 'Builds');
}

/** Lista as builds (.xml), inclusive em subpastas, da mais recente para a mais antiga. */
function listBuilds(dir, depth = 3) {
  const out = [];
  const walk = (d, level) => {
    let entries;
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory() && level < depth) walk(full, level + 1);
      else if (e.isFile() && /\.xml$/i.test(e.name)) {
        try {
          out.push({ file: full, name: path.basename(e.name, path.extname(e.name)), mtime: fs.statSync(full).mtimeMs });
        } catch {
          // arquivo sumiu no meio da leitura
        }
      }
    }
  };
  walk(dir, 0);
  return out.sort((a, b) => b.mtime - a.mtime);
}

/** Lê uma build salva pelo PoB2 e confere que é mesmo uma build. */
function readBuild(file) {
  const xml = fs.readFileSync(file, 'utf8');
  if (!/<PathOfBuilding2?[\s>]/.test(xml)) throw new Error(`${path.basename(file)} não é uma build do Path of Building.`);
  return xml;
}

module.exports = { pobUserDir, buildsDir, listBuilds, readBuild };

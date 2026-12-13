// Skills do overlay: guias fixos que o assistente lê antes de propor filtros e planos (pasta skills/).
'use strict';
const fs = require('fs');
const path = require('path');

const GUIDES = {
  filtros: { file: 'filtros-de-loot.md', title: 'Filtros de loot', for: ['propor_filtro'] },
  planejador: { file: 'planejador-de-arquetipo.md', title: 'Plano para o Planejador de Arquétipo', for: ['propor_plano_arvore'] },
};

function read(name) {
  const g = GUIDES[name];
  if (!g) throw new Error(`Guia desconhecido "${name}". Use: ${Object.keys(GUIDES).join(', ')}.`);
  return fs.readFileSync(path.join(__dirname, '..', 'skills', g.file), 'utf8');
}

/** Qual guia precisa ter sido lido antes desta ferramenta (ou null). */
function requiredFor(tool) {
  return Object.keys(GUIDES).find((k) => GUIDES[k].for.includes(tool)) || null;
}

module.exports = { GUIDES, read, requiredFor };

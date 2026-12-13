// Atualizar o personagem pelo Path of Building 2, sem a pessoa abrir o PoB2.
// O overlay comanda a janela do PoB2 (cliques e teclas, como a pessoa faria) e quem fala com a GGG
// é o próprio PoB2, com o login dele. O overlay nunca lê nem usa o login/token do PoB2.
// Depois de cada busca o PoB2 grava a resposta da GGG em poe_api_response.json; a lista de
// personagens sai de lá.
'use strict';
const fs = require('fs');
const path = require('path');

function pobInstallDir(appDataDir) {
  return path.join(appDataDir, 'Path of Building Community (PoE2)');
}
function responseFile(appDataDir) {
  return path.join(pobInstallDir(appDataDir), 'poe_api_response.json');
}

// "Witch3" (como a GGG manda) -> "Lich" (3ª ascendência da Witch na árvore)
let classes = null;
function ascendancyName(id) {
  const m = /^([A-Za-z]+?)(\d+)$/.exec(String(id || ''));
  if (!m) return id || '?';
  try {
    classes = classes || require('../data/tree.json').classes;
  } catch {
    return id;
  }
  const cls = classes.find((c) => c.name.toLowerCase() === m[1].toLowerCase());
  return (cls && cls.ascendancies && cls.ascendancies[Number(m[2]) - 1]) || id;
}

/** Converte a lista da GGG ({characters: [...]}) no formato do overlay, sem nada além do necessário. */
function parseCharacterList(json) {
  const list = json && Array.isArray(json.characters) ? json.characters : null;
  if (!list) return null;
  return list
    .filter((c) => c && c.name)
    .map((c) => ({
      name: String(c.name),
      className: ascendancyName(c.class),
      league: String(c.league || ''),
      level: Number(c.level) || 0,
      current: !!c.current,
    }))
    .sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
}

/** Lista que o PoB2 deixou gravada, se a última resposta da GGG for a lista de personagens. */
function readCharacterList(appDataDir) {
  try {
    return parseCharacterList(JSON.parse(fs.readFileSync(responseFile(appDataDir), 'utf8')));
  } catch {
    return null;
  }
}

/** Linha da opção "All" no menu de ligas do PoB2: ligas em ordem alfabética e "All" por último. */
function allLeagueRow(characters) {
  return new Set(characters.map((c) => c.league)).size + 1;
}

const ERRORS = {
  sem_pob: 'O Path of Building 2 não está instalado (procurei em %APPDATA%\\Path of Building Community (PoE2)). Instale pela skill configurar-overlay ou em pathofbuilding.community.',
  nao_abriu: 'O Path of Building 2 não abriu a tempo. Abra ele uma vez à mão e tente de novo.',
  cancelado: 'Importação cancelada (você apertou Esc). Nada foi salvo.',
  sem_foco: 'Outra janela não deixou o PoB2 vir para a frente. Feche avisos abertos e tente de novo.',
  sem_salvar: 'O PoB2 importou, mas não salvou a build. Na janela dele, aperte Ctrl+S (se pedir um nome, dê um) e tente de novo.',
  nao_fechou: 'O PoB2 não fechou para buscar a lista de novo (pode ter uma alteração sem salvar). Salve ou feche ele e tente de novo.',
  sem_lista:
    'O PoB2 não trouxe a lista de personagens. Provavelmente ele precisa que você entre na conta da GGG: na janela do PoB2, vá em Import/Export Build › "Authorize with Path of Exile", faça o login e tente de novo. Se aparecer algum aviso aberto no PoB2, feche ele antes.',
  sem_nome: 'Escolha um personagem da lista.',
  sem_importacao:
    'O PoB2 não terminou de importar. Pode ter um aviso aberto na janela dele, ou o login da GGG expirou. Olhe a janela do PoB2, resolva e tente de novo.',
  personagem_errado:
    'O PoB2 importou outro personagem, então não salvei nada. Atualize a lista e tente de novo.',
};

/**
 * Comanda o PoB2 (veja pobControl.js). onStep recebe cada passo ("Importando itens e gemas").
 * Resolve quando termina bem; rejeita com uma mensagem pronta para mostrar.
 */
async function runPob(opts, appDataDir, onStep = () => {}) {
  const { controlPob } = require('./pobControl');
  try {
    return await controlPob({ ...opts, pobDir: pobInstallDir(appDataDir), onStep });
  } catch (e) {
    const err = new Error(ERRORS[e.code] || `Falha ao comandar o PoB2: ${e.message}`);
    err.code = e.code;
    throw err;
  }
}

module.exports = { runPob, readCharacterList, parseCharacterList, allLeagueRow, ascendancyName, responseFile, ERRORS };

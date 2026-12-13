// Penalidade de resistência elemental do PoE2 (Fogo, Frio e Elétrica; Caos não tem).
// O Path of Building 2 guarda a escolha na aba Configuration, opção "resistancePenalty"
// (Modules/ConfigOptions.lua). Quando a build não define nada, ele calcula com -60
// (Modules/CalcSetup.lua: `env.configInput.resistancePenalty or -60`), e os status salvos na build
// já vêm com essa penalidade. Aqui o overlay troca a penalidade sem mexer em nenhum outro status.
'use strict';

// Lista do PoB2 0.25.0. A configuração do overlay aceita qualquer número, caso a GGG mude os valores.
const PENALTIES = [
  { value: 0, label: 'Ato 1 (0%)' },
  { value: -10, label: 'Ato 2 (-10%)' },
  { value: -20, label: 'Ato 3 (-20%)' },
  { value: -30, label: 'Ato 4 (-30%)' },
  { value: -40, label: 'Ato 5 (-40%)' },
  { value: -50, label: 'Ato 6 (-50%)' },
  { value: -60, label: 'Fim do jogo (-60%)' },
];
const POB_DEFAULT = -60;
const ENDGAME = -60;
const DEFAULT_MAX = 75; // resistência máxima padrão; o PoB2 não salva o máximo na build
const ELEMENTS = [
  ['Fire', 'Fogo'],
  ['Cold', 'Frio'],
  ['Lightning', 'Elétrica'],
];

const arr = (x) => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);

/** Lê a penalidade da configuração ativa da build. { value, explicit }; sem a opção, o padrão do PoB2. */
function readPobPenalty(root) {
  const config = root && root.Config;
  const sets = arr(config && config.ConfigSet);
  const active = sets.find((s) => String(s.id) === String(config && config.activeConfigSet)) || sets[0];
  const inputs = arr(active ? active.Input : config && config.Input);
  const input = inputs.find((i) => i && i.name === 'resistancePenalty');
  const value = input ? Number(input.number) : NaN;
  return Number.isFinite(value) ? { value, explicit: true } : { value: POB_DEFAULT, explicit: false };
}

/** Troca a penalidade nas resistências elementais de `stats` (de `from` para `to`). Devolve uma cópia. */
function withPenalty(stats, from, to) {
  const out = { ...stats };
  for (const [el] of ELEMENTS) {
    const value = stats[`${el}Resist`] || 0;
    const over = stats[`${el}ResistOverCap`] || 0;
    const max = over > 0 ? value : DEFAULT_MAX;
    const total = value + over - from + to; // sem o limite
    const shown = Math.min(total, max);
    out[`${el}Resist`] = shown;
    out[`${el}ResistOverCap`] = Math.max(0, total - max);
    for (const k of [`${el}Resist`, `${el}ResistOverCap`]) if (!out[k]) delete out[k]; // como o parser: sem zeros
  }
  return out;
}

function penaltyLabel(v) {
  const p = PENALTIES.find((x) => x.value === v);
  return p ? p.label : `${v}%`;
}

/**
 * Escolhe a penalidade e ajusta ch.stats. A da build vale se estiver definida no PoB2; senão vale a
 * configuração do overlay (`setting`, número). Guarda os status originais do PoB em ch.statsPob.
 */
function applyResistPenalty(ch, setting) {
  if (!ch.statsPob) ch.statsPob = ch.stats;
  const pob = ch.resistPenaltyPob || { value: POB_DEFAULT, explicit: false };
  const chosen = pob.explicit ? pob.value : Number.isFinite(Number(setting)) && setting !== null && setting !== '' ? Number(setting) : pob.value;
  ch.resistPenalty = { value: chosen, source: pob.explicit ? 'build' : 'overlay' };
  ch.stats = withPenalty(ch.statsPob, pob.value, chosen);
  ch.statsEndgame = withPenalty(ch.statsPob, pob.value, ENDGAME);
  return ch;
}

/** Linha para o bloco do personagem: agora e fim do jogo lado a lado. */
function resistLine(ch) {
  if (!ch.resistPenalty) return '';
  const fmt = (s) =>
    ELEMENTS.map(([el, pt]) => `${pt} ${s[`${el}Resist`] || 0}%`).join(' | ') + ` | Caos ${s.ChaosResist || 0}%`;
  const { value, source } = ch.resistPenalty;
  const origem = source === 'build' ? 'definida na build do PoB2' : 'escolhida nas configurações do overlay';
  let line = `Resistências agora (penalidade ${penaltyLabel(value)}, ${origem}): ${fmt(ch.stats)}`;
  if (value !== ENDGAME) line += `. No fim do jogo (-60%): ${fmt(ch.statsEndgame)}`;
  return line;
}

module.exports = { PENALTIES, POB_DEFAULT, readPobPenalty, withPenalty, applyResistPenalty, resistLine, penaltyLabel };

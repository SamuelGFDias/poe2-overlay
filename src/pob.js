// Lê builds do Path of Building 2: código de exportação, link do pobb.in / poe.ninja ou arquivo .xml.
'use strict';
const zlib = require('zlib');
const { XMLParser } = require('fast-xml-parser');

const UA = 'poe2-overlay/0.1 (+local build assistant)';

/** Extrai a fonte de um texto colado: link pobb.in, link poe.ninja ou código cru. */
function detectSource(text) {
  const s = String(text || '').trim();
  let m = /^(?:https?:\/\/)?pobb\.in\/([A-Za-z0-9_-]+)/i.exec(s);
  if (m) return { kind: 'pobbin', id: m[1] };
  m = /^(?:https?:\/\/)?poe2?\.ninja\/(?:poe2\/)?pob\/(?:raw\/)?([A-Za-z0-9_-]+)/i.exec(s);
  if (m) return { kind: 'ninja', id: m[1] };
  m = /^pob2:[\\/]+poeninja[\\/]+([A-Za-z0-9_-]+)/i.exec(s);
  if (m) return { kind: 'ninja', id: m[1] };
  if (s.startsWith('<')) return { kind: 'xml', xml: s };
  const compact = s.replace(/\s+/g, '');
  if (compact.length > 200 && /^[A-Za-z0-9+/=_-]+$/.test(compact)) return { kind: 'code', code: compact };
  return null;
}

function decodeCode(code) {
  const buf = Buffer.from(code.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  try {
    return zlib.inflateSync(buf).toString('utf8');
  } catch {
    return zlib.inflateRawSync(buf).toString('utf8');
  }
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`Não consegui baixar a build (${res.status}) de ${url}`);
  return (await res.text()).trim();
}

/** Recebe o texto colado e devolve o XML da build. */
async function loadXml(text) {
  const src = detectSource(text);
  if (/poe2?\.ninja\/(?:pt-br\/)?poe2\/(?:builds\/[^/]+\/character|profile)\//i.test(String(text))) {
    throw new Error(
      'Esse é o link da página do personagem no poe.ninja. Abra essa página no navegador, copie o texto do campo ' +
        '"Import Code for Path of Building" (Código de importação do Path of Building) e cole aqui.'
    );
  }
  if (!src) throw new Error('Não reconheci isso como build. Cole o código de exportação do PoB2 ou um link do pobb.in / poe.ninja.');
  if (src.kind === 'xml') return src.xml;
  if (src.kind === 'code') return decodeCode(src.code);
  const url = src.kind === 'pobbin' ? `https://pobb.in/${src.id}/raw` : `https://poe.ninja/poe2/pob/raw/${src.id}`;
  return decodeCode(await fetchText(url));
}

const arr = (x) => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);

/** Converte o XML do PoB em um objeto de personagem enxuto. */
function parseBuildXml(xml) {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '',
    textNodeName: '#text',
    parseAttributeValue: false,
    trimValues: true,
  });
  const doc = parser.parse(xml);
  const root = doc.PathOfBuilding2 || doc.PathOfBuilding;
  if (!root) throw new Error('O XML não parece ser de uma build do Path of Building.');
  const b = root.Build || {};

  const stats = {};
  for (const ps of arr(b.PlayerStat)) {
    const v = Number(ps.value);
    if (Number.isFinite(v) && v !== 0) stats[ps.stat] = Math.round(v * 100) / 100;
  }

  // Árvore: usa a spec ativa
  const specs = arr(root.Tree && root.Tree.Spec);
  const activeIdx = Math.max(0, Number((root.Tree && root.Tree.activeSpec) || 1) - 1);
  const spec = specs[activeIdx] || specs[0] || {};
  const nodes = String(spec.nodes || '')
    .split(',')
    .map((x) => Number(x))
    .filter((x) => Number.isFinite(x) && x > 0);
  const weaponSetNodes = {};
  for (const key of Object.keys(spec)) {
    const m = /^WeaponSet(\d)$/.exec(key);
    if (m && spec[key] && spec[key].nodes) {
      weaponSetNodes[m[1]] = String(spec[key].nodes).split(',').map(Number).filter(Boolean);
    }
  }

  // Habilidades (gemas) do conjunto ativo
  const skillSets = arr(root.Skills && root.Skills.SkillSet);
  const activeSkillSet =
    skillSets.find((s) => String(s.id) === String(root.Skills && root.Skills.activeSkillSet)) || skillSets[0];
  const skillGroups = arr(activeSkillSet ? activeSkillSet.Skill : root.Skills && root.Skills.Skill)
    .map((s) => ({
      label: s.label || '',
      slot: s.slot || '',
      enabled: s.enabled !== 'false',
      gems: arr(s.Gem).map((g) => ({
        name: g.nameSpec || g.skillId || '?',
        level: Number(g.level) || undefined,
        quality: Number(g.quality) || 0,
        enabled: g.enabled !== 'false',
      })),
    }))
    .filter((s) => s.gems.length);

  // Itens equipados no conjunto ativo
  const items = {};
  for (const it of arr(root.Items && root.Items.Item)) {
    const text = typeof it === 'string' ? it : it['#text'] || '';
    items[String(it.id)] = cleanItemText(text);
  }
  const itemSets = arr(root.Items && root.Items.ItemSet);
  const activeItemSet =
    itemSets.find((s) => String(s.id) === String(root.Items && root.Items.activeItemSet)) || itemSets[0];
  const slotList = arr(activeItemSet ? activeItemSet.Slot : root.Items && root.Items.Slot);
  const equipment = {};
  for (const slot of slotList) {
    if (!slot || !slot.itemId || slot.itemId === '0') continue;
    if (items[slot.itemId]) equipment[slot.name] = items[slot.itemId];
  }

  const notes = typeof root.Notes === 'string' ? root.Notes : (root.Notes && root.Notes['#text']) || '';

  return {
    className: b.className || '',
    ascendancy: b.ascendClassName && b.ascendClassName !== 'None' ? b.ascendClassName : '',
    level: Number(b.level) || 0,
    treeVersion: spec.treeVersion || '',
    mainSkillIndex: Number(b.mainSocketGroup) || 1,
    stats,
    nodes,
    weaponSetNodes,
    skillGroups,
    equipment,
    notes: notes.trim().slice(0, 2000),
  };
}

function cleanItemText(text) {
  return String(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        l &&
        !/^(Unique ID|Item Level|Quality|LevelReq|Implicits|Prefix|Suffix|Crafted|Sockets|Radius|Catalyst|Selected Variant|Has Variant|Variant|League|Shaper|Elder)\b/i.test(l)
    )
    .map((l) => l.replace(/\{[^}]*\}/g, '').trim())
    .filter(Boolean)
    .join('\n');
}

async function loadCharacter(text) {
  return parseBuildXml(await loadXml(text));
}

module.exports = { detectSource, decodeCode, loadXml, parseBuildXml, loadCharacter };

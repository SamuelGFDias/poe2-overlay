// Arquivos do jogador que o PoE2 lê e que ferramentas podem criar: filtros de loot (.filter) e planos do
// Build Planner (.build, formato oficial da GGG: pathofexile.com/developer/docs/game#buildplanner).
// Só esses dois tipos, só na pasta "Documentos\My Games\Path of Exile 2" (e BuildPlanner dentro dela).
// Nada é gravado sem o jogador aprovar na tela, e o arquivo anterior vira cópia de segurança.
// O resto da pasta (configuração do jogo etc.) o overlay não lê nem altera.
'use strict';
const filterData = require('./filterData');
const fs = require('fs');
const path = require('path');
const treeApi = require('./tree');

// ---------- validação de filtro (mesmas listas da skill poe2-loot-filter) ----------
const CONDITIONS = new Set(
  ('AlternateQuality AlwaysShow AnyEnchantment ArchnemesisMod AreaLevel BaseArmour BaseDefencePercentile BaseEnergyShield ' +
    'BaseEvasion BaseType BaseWard BlightedMap Class Corrupted CorruptedMods DropLevel ElderItem ElderMap EnchantmentPassiveNode ' +
    'EnchantmentPassiveNum Exceptional Fated Foulborn FracturedItem GemLevel HasCruciblePassiveTree HasEaterOfWorldsImplicit ' +
    'HasEnchantment HasExplicitMod HasImplicitMod HasInfluence HasSearingExarchImplicit HasVaalUniqueMod Height Identified Imbued ' +
    'IsVaalUnique ItemLevel LinkedSockets MapTier MemoryStrands MirageMap Mirrored Quality Rarity Replica Scourged ShapedMap ' +
    'ShaperItem SocketGroup Sockets StackSize SynthesisedItem TransfiguredGem TwiceCorrupted UberBlightedMap UnidentifiedItemTier ' +
    'Vestigial WaystoneTier Width ZanaMemory').split(' ')
);
const ACTIONS = new Set(
  ('SetTextColor SetBorderColor SetBackgroundColor SetFontSize PlayAlertSound PlayAlertSoundPositional CustomAlertSound ' +
    'CustomAlertSoundOptional MinimapIcon PlayEffect DisableDropSound EnableDropSound DisableDropSoundIfAlertSound ' +
    'EnableDropSoundIfAlertSound Continue').split(' ')
);
const COLOURS = new Set('Red Green Blue Brown White Yellow Cyan Grey Orange Pink Purple'.split(' '));

/** Confere a estrutura do filtro. Devolve a lista de erros (vazia se estiver ok). */
function validateFilter(text) {
  const errors = [];
  let inBlock = false;
  String(text)
    .split(/\r?\n/)
    .forEach((raw, i) => {
      const line = raw.replace(/#.*$/, '').trim();
      if (!line) return;
      const n = i + 1;
      if (line.length > 4096) return errors.push(`linha ${n}: longa demais`);
      if ((line.match(/"/g) || []).length % 2) errors.push(`linha ${n}: aspas sem fechar`);
      const kw = line.split(/\s+/)[0];
      if (kw === 'Show' || kw === 'Hide') {
        if (line !== kw) errors.push(`linha ${n}: "${kw}" deve ficar sozinho na linha`);
        inBlock = true;
        return;
      }
      if (!inBlock) return errors.push(`linha ${n}: "${kw}" fora de um bloco Show/Hide`);
      if (!CONDITIONS.has(kw) && !ACTIONS.has(kw)) return errors.push(`linha ${n}: palavra desconhecida "${kw}"`);
      const args = line.slice(kw.length).trim();
      if (kw === 'PlayEffect' && !COLOURS.has(args.split(/\s+/)[0]) && args !== 'None') errors.push(`linha ${n}: cor inválida em PlayEffect`);
      if (/^Set(Text|Border|Background)Color$/.test(kw) && !/^\d{1,3}(\s+\d{1,3}){2,3}$/.test(args)) errors.push(`linha ${n}: ${kw} precisa de 3 ou 4 números`);
      if (kw === 'SetFontSize' && !/^\d+$/.test(args)) errors.push(`linha ${n}: SetFontSize precisa de um número`);
      if (kw === 'Class' || kw === 'BaseType' || kw === 'HasExplicitMod') for (const p of filterData.checkNames(kw, args)) errors.push(`linha ${n}: ${p}`);
      if (kw === 'HasExplicitMod' && /^>=\s+\d/.test(args)) errors.push(`linha ${n}: escreva a contagem colada (>=1), não ">= 1"`);
    });
  if (!errors.length && !inBlock) errors.push('o filtro não tem nenhum bloco Show/Hide');
  return errors.slice(0, 20);
}

/** Resumo das diferenças por linha (para o jogador revisar antes de aprovar). */
function lineDiff(before, after, maxLines = 80) {
  const a = String(before || '').split(/\r?\n/);
  const b = String(after).split(/\r?\n/);
  // LCS simples; filtros têm poucas centenas de linhas
  const m = a.length;
  const n = b.length;
  if (m * n > 4e6) return { added: b.length, removed: a.length, text: '(arquivo grande demais para mostrar as diferenças)' };
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  let added = 0;
  let removed = 0;
  let i = 0;
  let j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && a[i] === b[j]) {
      i++;
      j++;
    } else if (j < n && (i >= m || dp[i][j + 1] >= dp[i + 1][j])) {
      out.push(`+ ${b[j++]}`);
      added++;
    } else {
      out.push(`- ${a[i++]}`);
      removed++;
    }
  }
  const text = out.slice(0, maxLines).join('\n') + (out.length > maxLines ? `\n... (+${out.length - maxLines} linhas)` : '');
  return { added, removed, text };
}

// ---------- plano do Build Planner ----------
/**
 * Monta o JSON .build. passivos: [{ no, nivel_min, nivel_max, nota }] com ids numéricos da árvore do overlay.
 * Com incluirAtuais, os nós já pegos entram também (sem faixa de nível), para o plano mostrar a árvore inteira.
 */
function buildPlanJson({ nome, descricao, passivos = [], incluirAtuais = true, incluirGemas = true }, ch) {
  const tree = treeApi.tree();
  const out = { name: String(nome).slice(0, 80), author: 'PoE2 Overlay' };
  if (descricao) out.description = String(descricao).slice(0, 2000);
  if (ch && ch.ascendancy) {
    for (const c of tree.classes) {
      const i = c.ascendancies.indexOf(ch.ascendancy);
      if (i >= 0 && c.ascendancyIds && c.ascendancyIds[i]) out.ascendancy = c.ascendancyIds[i];
    }
  }
  const seen = new Set();
  const passives = [];
  const unknown = [];
  for (const p of passivos) {
    const node = tree.nodes[p.no];
    if (!node || !node.i) {
      unknown.push(p.no);
      continue;
    }
    // O jogo recusa o ponto de partida da classe ("Unrecognised passive key"): ele já vem marcado
    if (node.t === 'start' || node.t === 'ascStart') continue;
    seen.add(String(p.no));
    const e = { id: node.i };
    const lo = Number.isInteger(p.nivel_min) ? p.nivel_min : null;
    const hi = Number.isInteger(p.nivel_max) ? p.nivel_max : null;
    if (lo !== null || hi !== null) e.level_interval = [lo ?? 1, hi ?? 100];
    if (p.nota) e.additional_text = String(p.nota).replace(/[{}]/g, '').slice(0, 500);
    passives.push(e);
  }
  if (incluirAtuais && ch) {
    for (const id of ch.nodes) {
      const node = tree.nodes[id];
      if (node && node.i && !seen.has(String(id)) && node.t !== 'start' && node.t !== 'ascStart') passives.push({ id: node.i });
    }
  }
  if (unknown.length) throw new Error(`Nós que não existem na árvore: ${unknown.join(', ')}`);
  if (!passives.length) throw new Error('O plano não tem nenhum nó.');
  out.passives = passives;
  if (incluirGemas && ch) {
    const skills = [];
    for (const g of ch.skillGroups || []) {
      if (!g.enabled) continue;
      const gems = g.gems.filter((x) => x.enabled && x.id);
      const active = gems.find((x) => !/SupportGem/.test(x.id));
      if (!active || !/^Metadata\/Items\/Gems\//.test(active.id)) continue;
      const e = { id: active.id };
      const sup = gems.filter((x) => /SupportGem/.test(x.id)).map((x) => x.id);
      if (sup.length) e.support_skills = sup;
      skills.push(e);
    }
    if (skills.length) out.skills = skills;
  }
  return out;
}

/** Os planos que o overlay cria (e só esses ele altera ou exclui) começam com este prefixo. */
const PLAN_PREFIX = 'Overlay - ';

/** Resume um .build lido do disco, com os ids numéricos da árvore do overlay (para propor de novo). */
function describePlan(json) {
  const tree = treeApi.tree();
  const byKey = new Map();
  for (const [num, n] of Object.entries(tree.nodes)) if (n.i) byKey.set(n.i, Number(num));
  const passivos = (Array.isArray(json.passives) ? json.passives : []).map((p) => {
    const e = {};
    const num = byKey.get(p.id);
    if (num !== undefined) e.no = num;
    else e.id_desconhecido = p.id;
    if (Array.isArray(p.level_interval)) [e.nivel_min, e.nivel_max] = p.level_interval;
    if (p.additional_text) e.nota = p.additional_text;
    return e;
  });
  return {
    nome_no_jogo: json.name || '',
    descricao: json.description || '',
    ascendencia: json.ascendancy || '',
    passivos,
    gemas: (Array.isArray(json.skills) ? json.skills : []).map((g) => g.id),
  };
}

// ---------- pasta, leitura, gravação ----------
class GameFiles {
  constructor({ documentsDir, backupDir }) {
    this.dir = path.join(documentsDir, 'My Games', 'Path of Exile 2');
    this.plannerDir = path.join(this.dir, 'BuildPlanner');
    this.backupDir = backupDir;
    this.pending = new Map(); // id -> proposta esperando aprovação
    this.seq = 0;
  }
  // Só aceita nome simples, sem pasta, e força a extensão certa
  safeName(name, ext) {
    const base = String(name || '')
      .replace(new RegExp(`\\${ext}$`, 'i'), '')
      .trim();
    if (!base || /[\\/:*?"<>|]/.test(base) || base.startsWith('.') || base.length > 80) throw new Error(`Nome de arquivo inválido: "${name}"`);
    return base + ext;
  }
  listFilters() {
    if (!fs.existsSync(this.dir)) return [];
    return fs
      .readdirSync(this.dir)
      .filter((f) => /\.filter$/i.test(f))
      .map((f) => {
        const st = fs.statSync(path.join(this.dir, f));
        return { nome: f.replace(/\.filter$/i, ''), tamanho: st.size, alterado: new Date(st.mtimeMs).toISOString() };
      });
  }
  readFilter(name) {
    const file = path.join(this.dir, this.safeName(name, '.filter'));
    if (!fs.existsSync(file)) throw new Error(`Filtro "${name}" não existe. Filtros: ${this.listFilters().map((f) => f.nome).join(', ') || 'nenhum'}`);
    const text = fs.readFileSync(file, 'utf8');
    if (text.length > 120000) throw new Error('Filtro grande demais para editar pelo overlay (mais de 120 mil caracteres).');
    return text;
  }
  propose(kind, file, content, summary, detail) {
    const id = `p${++this.seq}`;
    const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    this.pending.set(id, { kind, action: 'write', file, content, summary });
    // Plano novo não tem o que comparar; alterar um plano mostra as diferenças como no filtro
    const diff = kind === 'filter' || before !== null ? lineDiff(before, content) : null;
    return { id, kind, action: 'write', name: path.basename(file), exists: before !== null, summary, diff, detail };
  }

  // ---------- planos do Build Planner (arquétipos) ----------
  isOverlayPlan(file) {
    return path.basename(file).startsWith(PLAN_PREFIX);
  }
  listPlans() {
    if (!fs.existsSync(this.plannerDir)) return [];
    return fs
      .readdirSync(this.plannerDir)
      .filter((f) => /\.build$/i.test(f))
      .map((f) => {
        const st = fs.statSync(path.join(this.plannerDir, f));
        return { nome: f.replace(/\.build$/i, ''), do_overlay: this.isOverlayPlan(f), alterado: new Date(st.mtimeMs).toISOString() };
      });
  }
  /** Caminho de um plano que existe, pelo nome do arquivo ou pelo nome curto ("Lich" acha "Overlay - Lich.build"). */
  planFile(name) {
    const base = this.safeName(name, '.build');
    for (const f of [base, PLAN_PREFIX + base]) {
      const file = path.join(this.plannerDir, f);
      if (fs.existsSync(file)) return file;
    }
    const all = this.listPlans().map((p) => p.nome);
    throw new Error(`Plano "${name}" não existe. Planos: ${all.join(', ') || 'nenhum'}`);
  }
  readPlan(name) {
    const file = this.planFile(name);
    const text = fs.readFileSync(file, 'utf8');
    if (text.length > 300000) throw new Error('Plano grande demais para ler pelo overlay.');
    let json;
    try {
      json = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      throw new Error(`O plano "${path.basename(file)}" não é um JSON válido.`);
    }
    const overlay = this.isOverlayPlan(file);
    return {
      arquivo: path.basename(file),
      do_overlay: overlay,
      // Para alterar: proponha com este nome. Plano que não é do overlay é protegido: o nome novo cria uma cópia.
      nome_para_propor: overlay ? path.basename(file).slice(PLAN_PREFIX.length).replace(/\.build$/i, '') : null,
      ...describePlan(json),
    };
  }
  /** Exclusão de um plano do overlay: só com o clique do jogador; o arquivo vai para as cópias do overlay. */
  proposePlanRemoval(name) {
    const file = this.planFile(name);
    if (!this.isOverlayPlan(file)) {
      throw new Error(
        `"${path.basename(file)}" não foi criado pelo overlay (é um plano padrão, do jogo ou de outra ferramenta) e não pode ser alterado nem excluído. ` +
          'Para mudar, crie uma cópia com propor_plano_arvore e outro nome.'
      );
    }
    const id = `p${++this.seq}`;
    this.pending.set(id, { kind: 'build', action: 'delete', file });
    let detail = '';
    try {
      const json = JSON.parse(fs.readFileSync(file, 'utf8'));
      detail = `${(json.passives || []).length} nós`;
    } catch {
      // arquivo estranho: exclui do mesmo jeito, com cópia
    }
    return { id, kind: 'build', action: 'delete', name: path.basename(file), exists: true, summary: '', detail };
  }
  proposeFilter(name, content, summary) {
    const errors = validateFilter(content);
    if (errors.length) throw new Error('O filtro tem erros e não foi proposto: ' + errors.join('; '));
    const file = path.join(this.dir, this.safeName(name, '.filter'));
    const text = String(content).replace(/\r?\n/g, '\r\n');
    return this.propose('filter', file, text, summary);
  }
  proposePlan(input, ch) {
    const json = buildPlanJson(input, ch);
    // Só grava com o prefixo do overlay: planos do jogo ou de outras ferramentas nunca são sobrescritos
    const short = String(input.nome || '').replace(/\.build$/i, '').trim();
    const file = path.join(this.plannerDir, this.safeName(short.startsWith(PLAN_PREFIX) ? short : PLAN_PREFIX + short, '.build'));
    const levels = json.passives.filter((p) => p.level_interval || p.additional_text).length;
    const detail = `${json.passives.length} nós (${levels} com nível ou nota)${json.skills ? `, ${json.skills.length} gemas` : ''}${json.ascendancy ? `, ascendência ${json.ascendancy}` : ''}`;
    return this.propose('build', file, JSON.stringify(json, null, 2), input.resumo || input.descricao || '', detail);
  }
  /** Grava a proposta aprovada. O arquivo anterior vai para a pasta de cópias do overlay. */
  apply(id) {
    const p = this.pending.get(id);
    if (!p) throw new Error('Essa proposta não existe mais (o overlay foi reiniciado ou ela já foi usada).');
    this.pending.delete(id);
    // Confere de novo que o destino é um dos dois tipos permitidos, na pasta certa
    const okDir = p.kind === 'filter' ? this.dir : this.plannerDir;
    const okExt = p.kind === 'filter' ? '.filter' : '.build';
    if (path.dirname(p.file) !== okDir || !p.file.toLowerCase().endsWith(okExt)) throw new Error('Destino não permitido.');
    if (p.kind === 'build' && !this.isOverlayPlan(p.file)) throw new Error('Só planos criados pelo overlay podem ser alterados ou excluídos.');
    let backup = null;
    if (fs.existsSync(p.file)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      backup = path.join(this.backupDir, `${stamp} ${path.basename(p.file)}`);
      fs.copyFileSync(p.file, backup);
    }
    if (p.action === 'delete') {
      if (fs.existsSync(p.file)) fs.unlinkSync(p.file);
      return { kind: p.kind, action: 'delete', name: path.basename(p.file), file: p.file, backup };
    }
    fs.mkdirSync(okDir, { recursive: true });
    fs.writeFileSync(p.file, p.content, 'utf8');
    return { kind: p.kind, action: 'write', name: path.basename(p.file), file: p.file, backup };
  }
  discard(id) {
    this.pending.delete(id);
  }
}

module.exports = { GameFiles, validateFilter, lineDiff, buildPlanJson, describePlan, PLAN_PREFIX };

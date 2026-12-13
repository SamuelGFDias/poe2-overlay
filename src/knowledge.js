// Memória e skills do assistente, guardadas num arquivo JSON no PC do usuário.
// - memória: preferências curtas e duradouras ("prefiro builds de minions", "jogo hardcore")
// - skills: guias de build com nome, descrição e instruções, que o jogador cria conversando e ativa quando quiser
'use strict';
const fs = require('fs');
const path = require('path');
const guides = require('./guides');
const { lineDiff } = require('./gameFiles');

const LEVELS = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  experiente: 'Experiente',
};

const LIMITS = { memories: 60, memoryText: 400, skills: 30, skillName: 60, skillDescription: 200, skillInstructions: 4000 };

const clean = (s, max) => String(s || '').replace(/\s+\n/g, '\n').trim().slice(0, max);
const slug = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * Skill padrão do overlay (pasta skills/, vem com o app) com esse nome? Devolve a chave do guia ou null.
 * As padrões não podem ser alteradas nem excluídas: para mudar, o jogador cria uma cópia com outro nome.
 */
function defaultSkillKey(nameOrId) {
  const key = slug(nameOrId);
  if (!key) return null;
  return (
    Object.keys(guides.GUIDES).find((k) => {
      const g = guides.GUIDES[k];
      return [k, g.title, g.file.replace(/\.md$/, '')].some((n) => slug(n) === key);
    }) || null
  );
}

const defaultError = (name, key) =>
  new Error(
    `"${name}" é uma skill padrão do overlay ("${guides.GUIDES[key].title}") e não pode ser alterada nem excluída. ` +
      'Para mudar, crie uma cópia com outro nome (leia o texto com ler_skill e salve com salvar_skill).'
  );

class Knowledge {
  constructor(file) {
    this.file = file;
    this.data = { memories: [], skills: [], activeSkill: null, experience: null };
    this.version = 0; // muda a cada alteração, para o assistente saber quando avisar o modelo
    this.pending = new Map(); // id -> alteração ou exclusão de skill esperando o jogador aprovar na tela
    this.seq = 0;
    this.load();
  }

  load() {
    try {
      const d = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = {
        memories: Array.isArray(d.memories) ? d.memories : [],
        skills: Array.isArray(d.skills) ? d.skills : [],
        activeSkill: d.activeSkill || null,
        experience: LEVELS[d.experience] ? d.experience : null,
      };
    } catch {
      // primeiro uso: arquivo ainda não existe
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
    this.version++;
  }

  list() {
    return JSON.parse(JSON.stringify(this.data));
  }

  addMemory(text) {
    const t = clean(text, LIMITS.memoryText);
    if (!t) throw new Error('A preferência está vazia.');
    const dup = this.data.memories.find((m) => m.text.toLowerCase() === t.toLowerCase());
    if (dup) return dup;
    if (this.data.memories.length >= LIMITS.memories) throw new Error(`A memória já tem ${LIMITS.memories} itens. Apague algum antes.`);
    const id = 'm' + (Math.max(0, ...this.data.memories.map((m) => Number(String(m.id).slice(1)) || 0)) + 1);
    const m = { id, text: t, created: new Date().toISOString() };
    this.data.memories.push(m);
    this.save();
    return m;
  }

  removeMemory(id) {
    const before = this.data.memories.length;
    this.data.memories = this.data.memories.filter((m) => m.id !== id);
    if (this.data.memories.length === before) throw new Error(`Não achei a preferência ${id}.`);
    this.save();
  }

  findSkill(nameOrId) {
    const key = slug(nameOrId);
    return this.data.skills.find((s) => s.id === key || slug(s.name) === key) || null;
  }

  saveSkill({ name, description, instructions }) {
    const n = clean(name, LIMITS.skillName);
    const ins = clean(instructions, LIMITS.skillInstructions);
    if (!n || !slug(n)) throw new Error('A skill precisa de um nome.');
    if (!ins) throw new Error('A skill precisa de instruções.');
    const desc = clean(description, LIMITS.skillDescription);
    const now = new Date().toISOString();
    let s = this.findSkill(n);
    if (!s && defaultSkillKey(n)) throw defaultError(n, defaultSkillKey(n));
    if (s) Object.assign(s, { name: n, description: desc || s.description, instructions: ins, updated: now });
    else {
      if (this.data.skills.length >= LIMITS.skills) throw new Error(`Já existem ${LIMITS.skills} skills. Apague alguma antes.`);
      s = { id: slug(n), name: n, description: desc, instructions: ins, created: now, updated: now };
      this.data.skills.push(s);
    }
    this.save();
    return s;
  }

  removeSkill(nameOrId) {
    const s = this.userSkill(nameOrId);
    this.data.skills = this.data.skills.filter((x) => x !== s);
    if (this.data.activeSkill === s.id) this.data.activeSkill = null;
    this.save();
  }

  /** Acha uma skill do jogador para alterar ou excluir; recusa as padrões do overlay. */
  userSkill(nameOrId) {
    const s = this.findSkill(nameOrId);
    if (s) return s;
    const key = defaultSkillKey(nameOrId);
    if (key) throw defaultError(nameOrId, key);
    const names = this.data.skills.map((x) => x.name).join(', ');
    throw new Error(`Não achei a skill "${nameOrId}". Skills do jogador: ${names || 'nenhuma'}.`);
  }

  /**
   * Alteração de uma skill que já existe: não grava, devolve uma proposta para o jogador aprovar na tela
   * (mesmo formato das propostas de arquivo: id, kind, action, name, diff...).
   */
  proposeSkillUpdate({ name, description, instructions }) {
    const s = this.userSkill(name);
    const ins = clean(instructions, LIMITS.skillInstructions);
    if (!ins) throw new Error('A skill precisa de instruções.');
    const desc = clean(description, LIMITS.skillDescription) || s.description;
    const before = `${s.description || ''}\n\n${s.instructions}`;
    const after = `${desc || ''}\n\n${ins}`;
    if (before === after) throw new Error(`A skill "${s.name}" já está assim; nada para alterar.`);
    const id = `k${++this.seq}`;
    this.pending.set(id, { action: 'update', skillId: s.id, description: desc, instructions: ins });
    return { id, kind: 'skill', action: 'update', name: s.name, exists: true, summary: desc || '', diff: lineDiff(before, after) };
  }

  /** Exclusão de uma skill do jogador: também só com o clique do jogador. */
  proposeSkillRemoval(nameOrId) {
    const s = this.userSkill(nameOrId);
    const id = `k${++this.seq}`;
    this.pending.set(id, { action: 'delete', skillId: s.id });
    const detail = s.id === this.data.activeSkill ? 'É a skill ativa: ela será desativada.' : '';
    return { id, kind: 'skill', action: 'delete', name: s.name, exists: true, summary: s.description || '', detail };
  }

  isProposal(id) {
    return this.pending.has(id);
  }

  /** Aplica a proposta aprovada na tela. */
  applyProposal(id) {
    const p = this.pending.get(id);
    if (!p) throw new Error('Essa proposta não existe mais (o overlay foi reiniciado ou ela já foi usada).');
    this.pending.delete(id);
    const s = this.data.skills.find((x) => x.id === p.skillId);
    if (!s) throw new Error('A skill não existe mais.');
    if (p.action === 'delete') {
      this.removeSkill(s.id);
      return { kind: 'skill', action: 'delete', name: s.name };
    }
    Object.assign(s, { description: p.description, instructions: p.instructions, updated: new Date().toISOString() });
    this.save();
    return { kind: 'skill', action: 'update', name: s.name };
  }

  discardProposal(id) {
    this.pending.delete(id);
  }

  /** Ativa uma skill pelo nome/id, ou desativa com null/vazio. Devolve a skill ativa (ou null). */
  setActive(nameOrId) {
    if (!nameOrId) {
      this.data.activeSkill = null;
      this.save();
      return null;
    }
    const s = this.findSkill(nameOrId);
    if (!s) throw new Error(`Não achei a skill "${nameOrId}".`);
    this.data.activeSkill = s.id;
    this.save();
    return s;
  }

  active() {
    return this.data.skills.find((s) => s.id === this.data.activeSkill) || null;
  }

  /** Texto enviado ao modelo como mensagem de sistema no meio da conversa. */
  /** Nível de experiência no jogo: iniciante, intermediario, experiente, ou vazio (não informado). */
  setExperience(level) {
    const l = level ? String(level).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() : null;
    if (l && !LEVELS[l]) throw new Error('Nível inválido: use iniciante, intermediario ou experiente.');
    this.data.experience = l || null;
    this.save();
    return this.data.experience;
  }

  contextText() {
    const lines = ['[MEMÓRIA E SKILLS DO JOGADOR] (guardadas no PC dele; valem até ele mudar)'];
    const lv = this.data.experience;
    lines.push(lv ? `Nível de experiência no jogo: ${LEVELS[lv]}.` : 'Nível de experiência no jogo: não informado.');
    const mem = this.data.memories;
    lines.push(mem.length ? 'Preferências lembradas:' : 'Preferências lembradas: nenhuma ainda.');
    for (const m of mem) lines.push(`- (${m.id}) ${m.text}`);
    const skills = this.data.skills;
    if (skills.length) {
      lines.push('Skills de build salvas (use usar_skill para ativar uma):');
      for (const s of skills) lines.push(`- ${s.name}${s.description ? ': ' + s.description : ''}${s.id === this.data.activeSkill ? ' [ATIVA]' : ''}`);
    } else lines.push('Skills de build salvas: nenhuma ainda.');
    const a = this.active();
    if (a) lines.push('', `Skill ativa "${a.name}". Siga estas instruções do jogador:`, a.instructions);
    else lines.push('Nenhuma skill ativa.');
    return lines.join('\n');
  }
}

module.exports = { Knowledge, LIMITS, LEVELS, slug, defaultSkillKey };

// Alterar e excluir planos do Planejador de Arquétipo e skills de build, com os padrões protegidos (#11).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const treeApi = require('../src/tree');
const { GameFiles } = require('../src/gameFiles');
const { Knowledge, defaultSkillKey } = require('../src/knowledge');
const { Assistant } = require('../src/assistant');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-editar-'));

// Um nó comum da árvore com id do jogo, para montar planos de teste
const { nodes } = treeApi.tree();
const NODE = Number(Object.keys(nodes).find((id) => nodes[id].i && nodes[id].t === 'notable'));

function setupFiles() {
  const docs = tmp();
  const gf = new GameFiles({ documentsDir: docs, backupDir: path.join(docs, 'bk') });
  fs.mkdirSync(gf.plannerDir, { recursive: true });
  // Plano padrão: não foi criado pelo overlay
  fs.writeFileSync(path.join(gf.plannerDir, 'Witch Lich.build'), JSON.stringify({ name: 'Lich', passives: [{ id: nodes[NODE].i }] }));
  return gf;
}

test('lista e lê planos, marcando quais são do overlay', () => {
  const gf = setupFiles();
  const p = gf.proposePlan({ nome: 'Meu', passivos: [{ no: NODE, nivel_min: 5, nivel_max: 8, nota: 'teste' }], incluirAtuais: false }, null);
  gf.apply(p.id);
  const list = gf.listPlans().sort((a, b) => a.nome.localeCompare(b.nome));
  assert.deepStrictEqual(
    list.map((x) => [x.nome, x.do_overlay]),
    [
      ['Overlay - Meu', true],
      ['Witch Lich', false],
    ]
  );
  const mine = gf.readPlan('Meu');
  assert.strictEqual(mine.nome_para_propor, 'Meu');
  assert.deepStrictEqual(mine.passivos, [{ no: NODE, nivel_min: 5, nivel_max: 8, nota: 'teste' }]);
  const std = gf.readPlan('Witch Lich');
  assert.strictEqual(std.do_overlay, false);
  assert.strictEqual(std.nome_para_propor, null);
  assert.deepStrictEqual(std.passivos, [{ no: NODE }]);
});

test('alterar um plano do overlay mostra as diferenças e guarda cópia', () => {
  const gf = setupFiles();
  gf.apply(gf.proposePlan({ nome: 'Meu', passivos: [{ no: NODE }], incluirAtuais: false }, null).id);
  const p = gf.proposePlan({ nome: 'Overlay - Meu', passivos: [{ no: NODE, nota: 'nova' }], incluirAtuais: false }, null);
  assert.strictEqual(p.name, 'Overlay - Meu.build', 'não duplica o prefixo');
  assert.ok(p.exists && p.diff && p.diff.added > 0);
  const r = gf.apply(p.id);
  assert.ok(r.backup && fs.existsSync(r.backup));
});

test('plano padrão não pode ser excluído nem sobrescrito; plano do overlay só é excluído ao aplicar', () => {
  const gf = setupFiles();
  assert.throws(() => gf.proposePlanRemoval('Witch Lich'), /não foi criado pelo overlay/);
  // Propor com o nome do padrão cria uma cópia "Overlay - ...", o original fica intacto
  const copy = gf.proposePlan({ nome: 'Witch Lich', passivos: [{ no: NODE }], incluirAtuais: false }, null);
  assert.strictEqual(copy.name, 'Overlay - Witch Lich.build');
  assert.strictEqual(copy.exists, false);
  gf.apply(copy.id);
  assert.ok(fs.existsSync(path.join(gf.plannerDir, 'Witch Lich.build')));

  // Com a cópia existindo, o nome exato continua apontando para o padrão, que segue protegido
  assert.throws(() => gf.proposePlanRemoval('Witch Lich'), /não foi criado pelo overlay/);
  assert.strictEqual(gf.proposePlanRemoval('Overlay - Witch Lich').name, 'Overlay - Witch Lich.build');
});

test('excluir plano do overlay: nada some antes do clique, e o arquivo vai para as cópias', () => {
  const gf = setupFiles();
  gf.apply(gf.proposePlan({ nome: 'Meu', passivos: [{ no: NODE }], incluirAtuais: false }, null).id);
  const file = path.join(gf.plannerDir, 'Overlay - Meu.build');
  const p = gf.proposePlanRemoval('Meu');
  assert.strictEqual(p.action, 'delete');
  assert.ok(fs.existsSync(file), 'ainda existe antes de aprovar');
  gf.discard(p.id);
  assert.ok(fs.existsSync(file), 'descartar não apaga');
  const r = gf.apply(gf.proposePlanRemoval('Overlay - Meu').id);
  assert.strictEqual(r.action, 'delete');
  assert.ok(!fs.existsSync(file));
  assert.ok(r.backup && fs.existsSync(r.backup));
});

test('skills padrão do overlay: reconhecidas e protegidas', () => {
  for (const n of ['filtros', 'planejador', 'Filtros de loot', 'planejador-de-arquetipo', 'Plano para o Planejador de Arquétipo']) assert.ok(defaultSkillKey(n), n);
  assert.strictEqual(defaultSkillKey('Lich de minions'), null);
  const k = new Knowledge(path.join(tmp(), 'k.json'));
  assert.throws(() => k.saveSkill({ name: 'Filtros de loot', instructions: 'x' }), /skill padrão/);
  assert.throws(() => k.proposeSkillUpdate({ name: 'planejador', instructions: 'x' }), /skill padrão/);
  assert.throws(() => k.proposeSkillRemoval('filtros'), /skill padrão/);
  assert.throws(() => k.removeSkill('filtros'), /skill padrão/);
});

test('alterar e excluir skill do jogador só valem depois de aplicar', () => {
  const k = new Knowledge(path.join(tmp(), 'k.json'));
  k.saveSkill({ name: 'Lich barato', description: 'minions', instructions: 'Priorize vida.' });
  k.setActive('Lich barato');
  const up = k.proposeSkillUpdate({ name: 'Lich barato', instructions: 'Priorize vida e resistências.' });
  assert.strictEqual(up.kind, 'skill');
  assert.ok(up.diff.added > 0);
  assert.strictEqual(k.findSkill('Lich barato').instructions, 'Priorize vida.', 'ainda não mudou');
  k.applyProposal(up.id);
  assert.strictEqual(k.findSkill('Lich barato').instructions, 'Priorize vida e resistências.');
  assert.strictEqual(k.findSkill('Lich barato').description, 'minions', 'mantém a descrição');

  const del = k.proposeSkillRemoval('Lich barato');
  assert.ok(k.findSkill('Lich barato'), 'ainda existe antes de aprovar');
  k.discardProposal(del.id);
  assert.throws(() => k.applyProposal(del.id), /não existe mais/);
  k.applyProposal(k.proposeSkillRemoval('Lich barato').id);
  assert.strictEqual(k.findSkill('Lich barato'), null);
  assert.strictEqual(k.data.activeSkill, null, 'skill ativa excluída fica desativada');
});

test('ferramentas do assistente: salvar skill existente vira proposta; padrões só leitura', async () => {
  const a = new Assistant();
  const k = new Knowledge(path.join(tmp(), 'k.json'));
  a.setKnowledge(k);
  const shown = [];
  a.onProposal = (p) => shown.push(p);
  await a.runTool('salvar_skill', { nome: 'Arqueira', instrucoes: 'Veneno.' });
  assert.strictEqual(k.findSkill('Arqueira').instructions, 'Veneno.');
  const r = await a.runTool('salvar_skill', { nome: 'Arqueira', instrucoes: 'Veneno e evasão.' });
  assert.match(r.situacao, /esperando/);
  assert.strictEqual(k.findSkill('Arqueira').instructions, 'Veneno.', 'não sobrescreve sem o clique');
  assert.strictEqual(shown.length, 1);

  const guide = await a.runTool('ler_skill', { nome: 'filtros' });
  assert.strictEqual(guide.padrao, true);
  assert.ok(guide.texto.length > 100);
  await assert.rejects(async () => a.runTool('excluir_skill', { nome: 'planejador' }), /skill padrão/);
  await a.runTool('excluir_skill', { nome: 'Arqueira' });
  assert.strictEqual(shown.at(-1).action, 'delete');
  assert.ok(k.findSkill('Arqueira'));
});

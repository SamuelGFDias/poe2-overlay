// Testa o caminho build do PoB2 -> personagem -> consultas da árvore -> texto enviado ao Claude (sem chamar a API).
'use strict';
// Provedor do Claude com um cliente falso no lugar da API
const withClient = (client) => Object.assign(Object.create(require('../src/providers/anthropic').AnthropicProvider.prototype), { client });
const test = require('node:test');
const assert = require('node:assert');
const zlib = require('zlib');
const pob = require('../src/pob');
const treeApi = require('../src/tree');
const { Assistant, characterBlock } = require('../src/assistant');

const { nodes } = treeApi.tree();

// Monta uma árvore plausível: início da Bruxa + 12 nós em sequência pelo grafo
function witchTree() {
  const startId = Object.keys(nodes).find((id) => nodes[id].t === 'start' && JSON.stringify(nodes[id].cls).includes('Witch'));
  assert.ok(startId, 'achou o início da Bruxa');
  const picked = [Number(startId)];
  const seen = new Set(picked);
  const queue = [Number(startId)];
  while (queue.length && picked.length < 13) {
    const cur = queue.shift();
    for (const nb of nodes[cur].c) {
      const n = nodes[nb];
      if (seen.has(nb) || n.a || n.t === 'start' || n.t === 'ascStart') continue;
      seen.add(nb);
      picked.push(nb);
      queue.push(nb);
      if (picked.length >= 13) break;
    }
  }
  return picked;
}

function sampleXml(nodeIds) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="42" targetVersion="0_1" className="Witch" ascendClassName="Infernalist" mainSocketGroup="1">
    <PlayerStat stat="Life" value="1234.5"/>
    <PlayerStat stat="EnergyShield" value="310"/>
    <PlayerStat stat="FireResist" value="75"/>
    <PlayerStat stat="ColdResist" value="31"/>
    <PlayerStat stat="CombinedDPS" value="18450.2"/>
  </Build>
  <Tree activeSpec="1">
    <Spec treeVersion="1_0" classId="1" ascendClassId="1" nodes="${nodeIds.join(',')}"/>
  </Tree>
  <Skills activeSkillSet="1">
    <SkillSet id="1">
      <Skill enabled="true" slot="Weapon 1" label="">
        <Gem nameSpec="Fireball" level="14" quality="10" enabled="true"/>
        <Gem nameSpec="Fire Infusion" level="1" quality="0" enabled="true"/>
      </Skill>
    </SkillSet>
  </Skills>
  <Items activeItemSet="1">
    <Item id="1">Rarity: RARE
Doom Gnarl
Bone Wand
Unique ID: abc
Item Level: 40
Implicits: 1
{tags:caster}+20% to Spell Damage
+35 to maximum Mana</Item>
    <ItemSet id="1"><Slot name="Weapon 1" itemId="1"/></ItemSet>
  </Items>
  <Notes>teste</Notes>
</PathOfBuilding2>`;
}

test('decodifica código do PoB e lê o personagem', async () => {
  const ids = witchTree();
  const code = zlib.deflateSync(Buffer.from(sampleXml(ids))).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  assert.deepStrictEqual(pob.detectSource(code).kind, 'code');
  const ch = await pob.loadCharacter(code);
  assert.strictEqual(ch.className, 'Witch');
  assert.strictEqual(ch.ascendancy, 'Infernalist');
  assert.strictEqual(ch.level, 42);
  assert.strictEqual(ch.stats.Life, 1234.5);
  assert.deepStrictEqual(ch.nodes, ids);
  assert.strictEqual(ch.skillGroups[0].gems[0].name, 'Fireball');
  assert.match(ch.equipment['Weapon 1'], /Bone Wand/);
  assert.match(ch.equipment['Weapon 1'], /\+20% to Spell Damage/);
  assert.doesNotMatch(ch.equipment['Weapon 1'], /Unique ID|\{tags/);
});

test('reconhece links do pobb.in e poe.ninja', () => {
  assert.deepStrictEqual(pob.detectSource('https://pobb.in/AbC_12'), { kind: 'pobbin', id: 'AbC_12' });
  assert.deepStrictEqual(pob.detectSource('poe.ninja/poe2/pob/19f0c'), { kind: 'ninja', id: '19f0c' });
  assert.strictEqual(pob.detectSource('olá'), null);
});

test('link da página do personagem no poe.ninja explica onde está o código', async () => {
  await assert.rejects(
    pob.loadXml('https://poe.ninja/poe2/builds/conquerorsofwraeclast/character/Conta-1234/Personagem'),
    /Import Code for Path of Building/
  );
});

test('mensagem de erro explica o que foi colado', async () => {
  await assert.rejects(pob.loadXml(''), /campo está vazio/);
  await assert.rejects(pob.loadXml('Conta#1234'), /nome de personagem ou de conta/);
  await assert.rejects(pob.loadXml('pob2://poeninja/overview/code?account=a&name=b'), /Import Code for Path of Building/);
  await assert.rejects(pob.loadXml('https://www.youtube.com/watch?v=1'), /youtube\.com/);
});

test('árvore: notáveis próximos, busca e caminho', () => {
  const ids = witchTree();
  const near = treeApi.nearbyNotables({ allocated: ids, ascendancy: 'Infernalist', maxDist: 8 });
  assert.ok(near.length > 0, 'achou notáveis perto');
  assert.ok(near.every((n) => n.pointsNeeded >= 1 && n.pointsNeeded <= 8));
  assert.ok(near.every((n) => !ids.includes(n.id)));
  const target = near[near.length - 1];
  const p = treeApi.pathToNode({ allocated: ids, ascendancy: 'Infernalist', nodeId: target.id });
  assert.strictEqual(p.pointsNeeded, target.pointsNeeded);
  assert.strictEqual(p.path[p.path.length - 1].id, target.id);
  const found = treeApi.searchNodes({ query: 'energy shield', allocated: ids, ascendancy: 'Infernalist' });
  assert.ok(found.length > 0);
});

test('ferramentas do assistente e bloco do personagem', async () => {
  const ids = witchTree();
  const ch = pob.parseBuildXml(sampleXml(ids));
  const a = new Assistant();
  a.setCharacter(ch);
  const r = a.runTool('notaveis_proximos', { max_pontos: 5 });
  assert.ok(Array.isArray(r));
  assert.throws(() => a.runTool('caminho_ate_no', { node_id: 'x' }));
  const text = characterBlock(ch);
  assert.match(text, /\[PERSONAGEM ATUAL\]/);
  assert.match(text, /Witch \/ Infernalist — nível 42/);
  assert.match(text, /Fireball 14\/10%/);
});

test('memória e skills: guardar, ativar e enviar ao modelo como mensagem de sistema', async () => {
  const os = require('os');
  const fs = require('fs');
  const path = require('path');
  const { Knowledge } = require('../src/knowledge');
  const { Assistant } = require('../src/assistant');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kb-')), 'knowledge.json');
  const k = new Knowledge(file);

  const a = new Assistant();
  a.setKnowledge(k);
  const calls = [];
  const replies = [
    { content: [{ type: 'tool_use', id: 't1', name: 'lembrar_preferencia', input: { texto: 'Prefere minions e evita crítico' } }], stop_reason: 'tool_use' },
    { content: [{ type: 'text', text: 'Anotado.' }], stop_reason: 'end_turn' },
    { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' },
    { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' },
  ];
  a.provider = withClient({
    beta: {
      messages: {
        stream: (params) => {
          calls.push(JSON.parse(JSON.stringify(params.messages)));
          const msg = replies.shift();
          return { on() {}, finalMessage: async () => msg };
        },
      },
    },
  });
  const ev = { text() {}, tool() {}, done() {} };

  await a.send('Lembra que eu prefiro minions', ev);
  // 1ª chamada: mensagem do jogador seguida da memória (vazia) como sistema
  assert.deepStrictEqual(calls[0].map((m) => m.role), ['user', 'system']);
  assert.match(calls[0][1].content, /nenhuma ainda/);
  assert.strictEqual(k.list().memories[0].text, 'Prefere minions e evita crítico');

  // Mudança feita pela ferramenta não é reenviada (o modelo já sabe)
  await a.send('e agora?', ev);
  assert.strictEqual(calls[2].filter((m) => m.role === 'system').length, 1);

  // Mudança pela tela de ajustes: nova skill ativa vai como sistema depois da próxima mensagem do jogador
  k.saveSkill({ name: 'Lich de minions', description: 'liga inicial', instructions: 'Priorizar Spirit e defesa de minions.' });
  k.setActive('lich de minions');
  await a.send('próximos pontos?', ev);
  const last = calls[3];
  assert.deepStrictEqual(last.slice(-2).map((m) => m.role), ['user', 'system']);
  assert.match(last[last.length - 1].content, /Skill ativa "Lich de minions"[\s\S]*Priorizar Spirit/);

  // Persistência no arquivo
  const k2 = new Knowledge(file);
  assert.strictEqual(k2.active().name, 'Lich de minions');
  assert.throws(() => k2.removeMemory('m99'), /Não achei/);
});

test('PoB2 instalado: acha a pasta de builds e a build mais recente', () => {
  const os = require('os');
  const fs = require('fs');
  const path = require('path');
  const pobFolder = require('../src/pobFolder');
  const docs = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-'));
  const dir = pobFolder.buildsDir(docs);
  assert.strictEqual(dir, path.join(docs, 'Path of Building (PoE2)', 'Builds'));
  fs.mkdirSync(path.join(dir, 'Pasta'), { recursive: true });
  const old = path.join(dir, 'Antiga.xml');
  const recent = path.join(dir, 'Pasta', 'Atual.xml');
  fs.writeFileSync(old, '<PathOfBuilding2><Build/></PathOfBuilding2>');
  fs.writeFileSync(recent, '<PathOfBuilding2><Build/></PathOfBuilding2>');
  fs.utimesSync(old, new Date(2020, 0, 1), new Date(2020, 0, 1));
  fs.writeFileSync(path.join(dir, 'notas.txt'), 'x');
  const list = pobFolder.listBuilds(dir);
  assert.deepStrictEqual(list.map((b) => b.name), ['Atual', 'Antiga']);
  assert.match(pobFolder.readBuild(list[0].file), /PathOfBuilding2/);
  fs.writeFileSync(old, 'qualquer coisa');
  assert.throws(() => pobFolder.readBuild(old), /não é uma build/);
  // Pasta escolhida no PoB2 (Settings.xml)
  const custom = fs.mkdtempSync(path.join(os.tmpdir(), 'builds-'));
  fs.writeFileSync(path.join(docs, 'Path of Building (PoE2)', 'Settings.xml'), `<PathOfBuilding2><Misc buildPath="${custom}"/></PathOfBuilding2>`);
  assert.strictEqual(pobFolder.buildsDir(docs), custom);
});

test('histórico: salva, lista, reabre e continua a conversa', async () => {
  const os = require('os');
  const fs = require('fs');
  const path = require('path');
  const { ConversationStore, toDisplay } = require('../src/conversations');
  const { Assistant } = require('../src/assistant');
  const store = new ConversationStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'conv-')), 'conversations'));
  const sent = [];
  const fakeClient = (replies) => ({
    beta: { messages: { stream: (p) => { sent.push(JSON.parse(JSON.stringify(p.messages))); const m = replies.shift(); return { on() {}, finalMessage: async () => m }; } } },
  });
  const ev = { text() {}, tool() {}, done() {} };

  const a = new Assistant();
  a.provider = withClient(fakeClient([
    { content: [{ type: 'tool_use', id: 't1', name: 'buscar_passivas', input: { consulta: 'life' } }], stop_reason: 'tool_use' },
    { content: [{ type: 'text', text: 'Pegue mais vida.' }], stop_reason: 'end_turn' },
  ]));
  a.setCharacter({ className: 'Witch', ascendancy: 'Infernalist', level: 40, stats: {}, nodes: [], skillGroups: [], equipment: {}, treeVersion: '1_0' });
  await a.send('Como aumento minha vida?', ev);
  const firstId = a.conversationId;
  store.save(a.snapshot());

  a.reset();
  assert.notStrictEqual(a.conversationId, firstId);

  const list = store.list();
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].title, 'Como aumento minha vida?');
  assert.strictEqual(list[0].character, 'Witch / Infernalist 40');
  const conv = store.load(firstId);
  assert.deepStrictEqual(toDisplay(conv.history), [
    { kind: 'user', text: 'Como aumento minha vida?' },
    { kind: 'bot', text: 'Pegue mais vida.' },
  ]);

  // Reabre e continua: o histórico antigo vai inteiro, sem reenviar o personagem
  const b = new Assistant();
  b.provider = withClient(fakeClient([{ content: [{ type: 'text', text: 'Continuando.' }], stop_reason: 'end_turn' }]));
  const before = JSON.parse(JSON.stringify(conv.history));
  b.loadConversation(conv);
  await b.send('E resistência?', ev);
  const last = sent[sent.length - 1];
  assert.strictEqual(last.length, before.length + 1);
  assert.deepStrictEqual(last.slice(0, before.length), before);
  assert.ok(!JSON.stringify(last[last.length - 1]).includes('[PERSONAGEM ATUAL]'));
  assert.strictEqual(b.conversationId, firstId);

  store.remove(firstId);
  assert.strictEqual(store.list().length, 0);
  assert.throws(() => store.load('../x'), /inválida/);
});

test('prints pendentes: remover um, remover todos e enviar só os que ficaram', async () => {
  const { Assistant } = require('../src/assistant');
  const a = new Assistant();
  const sent = [];
  a.provider = withClient({ beta: { messages: { stream: (p) => { sent.push(JSON.parse(JSON.stringify(p.messages))); return { on() {}, finalMessage: async () => ({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' }) }; } } } });
  a.addImage('AAA', 'thumb-a');
  a.addImage('BBB', 'thumb-b');
  a.addImage('CCC', 'thumb-c');
  a.removeImage(1);
  assert.deepStrictEqual(a.pendingThumbs(), ['thumb-a', 'thumb-c']);
  assert.throws(() => a.removeImage(5), /não encontrado/);
  await a.send('leia', { text() {}, tool() {}, done() {} });
  const images = sent[0][0].content.filter((b) => b.type === 'image').map((b) => b.source.data);
  assert.deepStrictEqual(images, ['AAA', 'CCC']);
  assert.deepStrictEqual(a.pendingThumbs(), []);
  a.addImage('DDD', 'thumb-d');
  a.clearImages();
  assert.deepStrictEqual(a.pendingThumbs(), []);
});

test('markdown: tabelas viram <table>, texto continua escapado', () => {
  const { render } = require('../src/renderer/markdown');
  const md = 'Opções:\n\n| Notável | Custo |\n|---|---:|\n| **Elemental Force** | 1 ponto |\n| <b>x</b> | 4 |\n\nOrdem sugerida: A';
  const html = render(md);
  assert.match(html, /<table>/);
  assert.match(html, /<th>Notável<\/th><th style="text-align:right">Custo<\/th>/);
  assert.match(html, /<td><strong>Elemental Force<\/strong><\/td>/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.doesNotMatch(html, /\|---/);
  assert.match(html, /<p>Ordem sugerida: A<\/p>$/);
  // durante o streaming, a tabela ainda sem separador fica como texto
  assert.doesNotMatch(render('| A | B |'), /<table>/);
  assert.match(render('# Título\ntexto'), /<h3>Título<\/h3><p>texto<\/p>/);
});

test('markdown: listas, níveis, itálico, código, separador e citação', () => {
  const { render } = require('../src/renderer/markdown');
  const h = render('Faça:\n\n1. **Primeiro** passo\n2. Segundo\n   - detalhe *importante*\n   - outro\n3. Terceiro\n\n---\n\n- `Ctrl+S` salva\n* item b\n\n> dica\n\n```\n<x> a\n```');
  assert.match(h, /<ol><li><strong>Primeiro<\/strong> passo<\/li><li>Segundo<ul><li>detalhe <em>importante<\/em><\/li><li>outro<\/li><\/ul><\/li><li>Terceiro<\/li><\/ol>/);
  assert.match(h, /<hr>/);
  assert.match(h, /<ul><li><code>Ctrl\+S<\/code> salva<\/li><li>item b<\/li><\/ul>/);
  assert.match(h, /<blockquote><p>dica<\/p><\/blockquote>/);
  assert.match(h, /<pre><code>&lt;x&gt; a<\/code><\/pre>/);
  assert.doesNotMatch(h, /\*\*/);
  // multiplicação e nomes com asterisco não viram itálico
  assert.doesNotMatch(render('2 * 3 * 4'), /<em>/);
  // link só http(s)
  assert.match(render('[poe.ninja](https://poe.ninja)'), /<a href="https:\/\/poe.ninja"/);
  assert.doesNotMatch(render('[x](javascript:alert(1))'), /<a /);
});

test('nível de experiência: salva, valida, entra no contexto e pela ferramenta', () => {
  const os = require('os');
  const path = require('path');
  const fs = require('fs');
  const { Knowledge } = require('../src/knowledge');
  const { Assistant } = require('../src/assistant');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kb-')), 'k.json');
  const k = new Knowledge(file);
  assert.match(k.contextText(), /Nível de experiência no jogo: não informado/);
  k.setExperience('Intermediário');
  assert.strictEqual(new Knowledge(file).data.experience, 'intermediario');
  assert.throws(() => k.setExperience('lendário'), /Nível inválido/);
  const a = new Assistant();
  a.setKnowledge(k);
  const v = k.version;
  assert.deepStrictEqual(a.runTool('definir_nivel', { nivel: 'iniciante' }), { nivel: 'iniciante' });
  assert.ok(k.version > v);
  assert.match(k.contextText(), /Nível de experiência no jogo: Iniciante\./);
  k.setExperience('');
  assert.strictEqual(k.data.experience, null);
});

test('voz: áudio curto demais não carrega o modelo', async () => {
  const { Transcriber } = require('../src/transcriber');
  const t = new Transcriber({ cacheDir: require('os').tmpdir() });
  assert.strictEqual(await t.transcribe(new Float32Array(1000)), '');
  assert.strictEqual(t.pipe, null);
  assert.strictEqual(t.loading, null);
});

test('personagens do PoB2: lista da GGG vira lista do overlay', () => {
  const auto = require('../src/pobAutomation');
  const list = auto.parseCharacterList({
    characters: [
      { id: 'x', name: 'zeta', realm: 'poe2', class: 'Witch3', league: 'Early Access', level: 32, experience: 1 },
      { id: 'y', name: 'Alfa', realm: 'poe2', class: 'Witch', league: 'Standard', level: 10, current: true },
      { id: 'z', name: 'Beta', class: 'Ranger1', league: 'Standard', level: 50 },
    ],
  });
  assert.deepStrictEqual(list.map((c) => c.name), ['Alfa', 'Beta', 'zeta']); // mesma ordem do PoB2
  assert.strictEqual(list[2].className, 'Lich');
  assert.strictEqual(list[1].className, 'Deadeye');
  assert.strictEqual(list[0].className, 'Witch');
  assert.strictEqual(list[0].current, true);
  assert.ok(!('id' in list[0]) && !('experience' in list[0]));
  assert.strictEqual(auto.allLeagueRow(list), 3); // Early Access, Standard, All
  assert.strictEqual(auto.parseCharacterList({ character: { name: 'x' } }), null); // resposta de um personagem só
});

test('penalidade de resistência: troca só Fogo/Frio/Elétrica e respeita a da build', () => {
  const resists = require('../src/resists');
  const xml = (configInputs) => `<PathOfBuilding2><Build level="10" className="Witch">
    <PlayerStat stat="Life" value="150"/><PlayerStat stat="FireResist" value="-53"/><PlayerStat stat="ColdResist" value="-42"/>
    <PlayerStat stat="LightningResist" value="-52"/><PlayerStat stat="ChaosResist" value="0"/></Build>
    <Config activeConfigSet="1"><ConfigSet id="1" title="Default">${configInputs}</ConfigSet></Config></PathOfBuilding2>`;

  // Build sem a opção: o PoB2 calculou com -60; o overlay usa a escolha dele (Ato 1 = 0)
  const ch = pob.parseBuildXml(xml('<Input boolean="false" name="questAct 1ClearfellBeira"/>'));
  assert.deepStrictEqual(ch.resistPenaltyPob, { value: -60, explicit: false });
  resists.applyResistPenalty(ch, 0);
  assert.strictEqual(ch.stats.FireResist, 7);
  assert.strictEqual(ch.stats.ColdResist, 18);
  assert.strictEqual(ch.stats.LightningResist, 8);
  assert.strictEqual(ch.stats.ChaosResist, undefined); // caos não muda (0 fica de fora, como no parser)
  assert.strictEqual(ch.stats.Life, 150); // nenhum outro status muda
  assert.strictEqual(ch.statsEndgame.FireResist, -53);
  const line = resists.resistLine(ch);
  assert.match(line, /agora \(penalidade Ato 1 \(0%\), escolhida nas configurações do overlay\): Fogo 7% \| Frio 18% \| Elétrica 8% \| Caos 0%/);
  assert.match(line, /No fim do jogo \(-60%\): Fogo -53% \| Frio -42% \| Elétrica -52%/);
  assert.match(characterBlock(ch), /Resistências agora/);

  // Trocar de novo usa os status originais do PoB (não acumula)
  resists.applyResistPenalty(ch, -20);
  assert.strictEqual(ch.stats.FireResist, -13);

  // Build com a opção definida no PoB2 (Ato 3): vale a da build, mesmo com outra escolha no overlay
  const ch3 = pob.parseBuildXml(xml('<Input name="resistancePenalty" number="-20"/>').replace('"-53"', '"-13"'));
  assert.deepStrictEqual(ch3.resistPenaltyPob, { value: -20, explicit: true });
  resists.applyResistPenalty(ch3, 0);
  assert.strictEqual(ch3.stats.FireResist, -13);
  assert.strictEqual(ch3.resistPenalty.source, 'build');

  // Limite: acima do máximo vira excedente (OverCap), não passa de 75
  const capped = resists.withPenalty({ FireResist: 75, FireResistOverCap: 10 }, -60, 0);
  assert.strictEqual(capped.FireResist, 75);
  assert.strictEqual(capped.FireResistOverCap, 70);
  const back = resists.withPenalty({ FireResist: 50 }, 0, -60);
  assert.strictEqual(back.FireResist, -10);
});

test('filtros e planos: só propõe, grava com aprovação, guarda cópia e trava nomes estranhos', () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const { GameFiles, buildPlanJson } = require('../src/gameFiles');
  const docs = fs.mkdtempSync(path.join(os.tmpdir(), 'poe2-gf-'));
  const dir = path.join(docs, 'My Games', 'Path of Exile 2');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'necromancer.filter'), 'Show\n    Rarity Unique\n    SetFontSize 40\n');
  fs.writeFileSync(path.join(dir, 'poe2_production_Config.ini'), 'nao mexer');
  const gf = new GameFiles({ documentsDir: docs, backupDir: path.join(docs, 'bk') });

  assert.deepStrictEqual(gf.listFilters().map((f) => f.nome), ['necromancer']);
  assert.throws(() => gf.readFilter('../poe2_production_Config'), /inválido/);
  assert.throws(() => gf.proposeFilter('necromancer', 'Show\n    Clas == "Rings"\n', 'x'), /palavra desconhecida "Clas"/);

  const novo = 'Show\n    Rarity Unique\n    SetFontSize 45\n';
  const p = gf.proposeFilter('necromancer', novo, 'fonte maior');
  assert.strictEqual(fs.readFileSync(path.join(dir, 'necromancer.filter'), 'utf8').includes('40'), true); // nada gravado ainda
  assert.strictEqual(p.diff.added, 1);
  const r = gf.apply(p.id);
  assert.match(fs.readFileSync(path.join(dir, 'necromancer.filter'), 'utf8'), /SetFontSize 45/);
  assert.match(fs.readFileSync(r.backup, 'utf8'), /SetFontSize 40/);
  assert.throws(() => gf.apply(p.id), /não existe mais/); // proposta só vale uma vez

  // Plano: ids de texto do jogo, ascendência da GGG, faixa de nível, nós atuais e gemas
  const tree = require('../src/tree').tree();
  const [a, b] = Object.keys(tree.nodes).filter((id) => tree.nodes[id].t === 'notable').slice(0, 2).map(Number);
  const ch = {
    ascendancy: 'Lich',
    nodes: [b],
    skillGroups: [{ enabled: true, gems: [{ id: 'Metadata/Items/Gems/SkillGemContagion', enabled: true }, { id: 'Metadata/Items/Gems/SupportGemFastForward', enabled: true }] }],
  };
  const json = buildPlanJson({ nome: 'Lich caos', passivos: [{ no: a, nivel_min: 12, nivel_max: 20, nota: 'pegue {antes} do ato 2' }] }, ch);
  assert.strictEqual(json.ascendancy, 'Witch3');
  assert.deepStrictEqual(json.passives[0], { id: tree.nodes[a].i, level_interval: [12, 20], additional_text: 'pegue antes do ato 2' });
  assert.deepStrictEqual(json.passives[1], { id: tree.nodes[b].i });
  assert.deepStrictEqual(json.skills, [{ id: 'Metadata/Items/Gems/SkillGemContagion', support_skills: ['Metadata/Items/Gems/SupportGemFastForward'] }]);
  assert.throws(() => buildPlanJson({ nome: 'x', passivos: [{ no: 99999999 }] }, null), /não existem/);
  const pp = gf.proposePlan({ nome: 'Lich caos', passivos: [{ no: a }], incluirAtuais: false, incluirGemas: false }, ch);
  const rp = gf.apply(pp.id);
  assert.strictEqual(path.basename(rp.file), 'Overlay - Lich caos.build');
  assert.strictEqual(JSON.parse(fs.readFileSync(rp.file, 'utf8')).passives.length, 1);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'poe2_production_Config.ini'), 'utf8'), 'nao mexer');
  fs.rmSync(docs, { recursive: true, force: true });
});

test('idioma: nomes oficiais em português no bloco do personagem e na ferramenta', () => {
  const i18n = require('../src/i18n');
  assert.strictEqual(i18n.translate('Contagion'), 'Contágio');
  assert.strictEqual(i18n.translate('Lazuli Ring'), 'Anel de Lazúli');
  assert.strictEqual(i18n.translate('+7% to Fire Resistance'), '+7% à resistência a dano de fogo');
  assert.strictEqual(i18n.translate('Nome que não existe'), null);
  const ch = {
    className: 'Witch', level: 10, stats: {}, nodes: [], skillGroups: [{ enabled: true, gems: [{ name: 'Contagion', enabled: true }] }],
    equipment: { 'Ring 1': 'Rarity: MAGIC\nLazuli Ring\n+30 to maximum Mana' },
  };
  assert.match(characterBlock(ch, 'pt'), /Contagion = Contágio[\s\S]*Lazuli Ring = Anel de Lazúli[\s\S]*\+30 to maximum Mana = \+30 de mana máximo/);
  assert.doesNotMatch(characterBlock(ch, 'en'), /Contágio/);
  const a = new Assistant();
  a.character = ch;
  assert.deepStrictEqual(a.runTool('traduzir_nomes', { nomes: ['Contagion'] }), [{ ingles: 'Contagion', portugues: 'Contágio' }]);
  assert.match(a.languageText(), /português do Brasil/);
});

test('skills do overlay: filtro e plano só depois de ler o guia; nomes do filtro conferidos', () => {
  const a = new Assistant();
  a.gameFiles = { proposeFilter: () => ({ id: 'x' }), dir: 'd' };
  assert.throws(() => a.runTool('propor_filtro', { nome: 'n', conteudo: 'Show', resumo: 'r' }), /ler_guia/);
  assert.match(a.runTool('ler_guia', { guia: 'filtros' }), /Primeiro bloco que casa vence/);
  assert.throws(() => a.runTool('propor_plano_arvore', { nome: 'p', passivos: [], resumo: 'r' }), /planejador/);
  assert.match(a.runTool('ler_guia', { guia: 'planejador' }), /Planejador de Arquétipo/);
  a.reset();
  assert.throws(() => a.runTool('propor_filtro', { nome: 'n', conteudo: 'Show', resumo: 'r' }), /ler_guia/);
  const bases = a.runTool('dados_filtro', { tipo: 'bases', classe: 'Wands', busca: 'withered' });
  assert.strictEqual(bases[0].base, 'Withered Wand');
  const { validateFilter } = require('../src/gameFiles');
  assert.deepStrictEqual(validateFilter('Show\n  Class == "Wands"\n  BaseType == "Withered Wand"\n  SetFontSize 40'), []);
  assert.match(validateFilter('Show\n  BaseType == "Witherd Wand"')[0], /não existe/);
});

test('nós da árvore ganham nome e efeito em português', () => {
  const i18n = require('../src/i18n');
  const treeApi = require('../src/tree');
  const [force] = i18n.localizeNodes([treeApi.describe(3823)]);
  assert.equal(force.name, 'Elemental Force');
  assert.match(force.nome_pt, /sem nome oficial/);
  assert.deepEqual(force.efeito_pt, ['+3% a todas as resistências elementais', 'Dano elemental aumentado em 20%']);
  assert.equal(i18n.translateNode('Spiral into Insanity'), 'Cair em Loucura');
  // caminho: a lista de nós dentro do objeto também é traduzida
  const p = i18n.localizeNodes({ pointsNeeded: 1, path: [treeApi.describe(3823)] });
  assert.equal(p.pointsNeeded, 1);
  assert.ok(p.path[0].efeito_pt);
});

test('nó que muda conforme a classe mostra a versão da classe do jogador', () => {
  const treeApi = require('../src/tree');
  const witch = treeApi.describe(3823, 'Witch');
  assert.equal(witch.name, 'Power of the Dead');
  assert.match(witch.stats.join(' '), /Minions/);
  assert.match(witch.classVersion, /Elemental Force/);
  assert.equal(treeApi.describe(3823, 'Sorceress').name, 'Elemental Force');
});

test('conversa reaberta traz as imagens da mensagem', () => {
  const { toDisplay } = require('../src/conversations');
  const out = toDisplay([
    { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }, { type: 'text', text: 'olha a árvore' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'Vi.' }] },
  ]);
  assert.deepStrictEqual(out[0], { kind: 'user', text: 'olha a árvore', images: ['data:image/png;base64,AAAA'] });
});

test('print enviado sem mensagem: vai só a imagem e volta na tela ao reabrir', () => {
  const { toDisplay } = require('../src/conversations');
  const history = [
    { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAA' } }, { type: 'text', text: '[AVISOS DO OVERLAY]\nx' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'Vi o print.' }] },
  ];
  assert.deepStrictEqual(toDisplay(history), [
    { kind: 'user', text: '', images: ['data:image/png;base64,AAA'] },
    { kind: 'bot', text: 'Vi o print.' },
  ]);
});

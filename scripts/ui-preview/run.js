// Prévia da interface: abre o renderer com dados de exemplo e salva um print de cada aba
// em out/ui-preview/. Não precisa do jogo, do Path of Building 2 nem da chave da API.
// Uso: npm run ui-preview   (para os prints do README: npm run ui-preview -- docs)
'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.join(__dirname, '..', '..');
const scriptAt = process.argv.findIndex((a) => /run\.js$/.test(a));
const OUT = path.resolve(ROOT, (scriptAt >= 0 && process.argv[scriptAt + 1]) || 'out/ui-preview');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Dados de exemplo: nada de personagem, chave ou arquivo real
const KB = {
  skills: [
    { id: 'a', name: 'Bruxa de lacaios e caos', description: 'Lacaios na frente, caos no fundo' },
    { id: 'b', name: 'Arqueira de veneno', description: 'Arco, veneno e evasão' },
  ],
  activeSkill: 'a',
  memories: [{ id: 'm', text: 'Prefere builds de lacaios e evita crítico' }],
};
const CHAR = { name: 'Exemplo', className: 'Witch', ascendancy: 'Infernalist', level: 34, life: 612, es: 340, dps: 1830, nodes: 41, resists: { fire: 18, cold: 22, lightning: 41, chaos: -8 } };
const ANSWER =
  'Você tem **2 pontos** livres. Recomendo nesta ordem:\n\n1. **Power of the Dead** (1 ponto): lacaios causam 20% mais dano.\n' +
  '2. **Pure Energy** (1 ponto): escudo de energia máximo aumentado em 30%.\n\n| Nível | Nó | Por quê |\n|---|---|---|\n' +
  '| 35 | Power of the Dead | mais dano dos lacaios |\n| 36 | Pure Energy | mais ES |';

app.whenReady().then(async () => {
  ipcMain.handle('screenshot:full', () => []);
  fs.mkdirSync(OUT, { recursive: true });
  try {
    const w = new BrowserWindow({
      width: 440,
      height: 780,
      show: false,
      backgroundColor: '#0b0d12',
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false },
    });
    await w.loadFile(path.join(ROOT, 'src', 'renderer', 'index.html'));
    await wait(900);
    const js = (code) => w.webContents.executeJavaScript(code);
    const shot = async (name) => {
      await wait(900);
      w.webContents.invalidate();
      await wait(400);
      fs.writeFileSync(path.join(OUT, name + '.png'), (await w.webContents.capturePage()).toPNG());
      console.log('ok', path.join(OUT, name + '.png'));
    };

    // Chat: pergunta, consultas agrupadas, resposta e proposta de filtro
    await js(`showView('chat'); showChar(${JSON.stringify(CHAR)}); showKnowledge(${JSON.stringify(KB)});
      add('user', 'Ajusta meu filtro para lacaios e me diz os próximos pontos'); 1`);
    w.webContents.send('chat:tool', { name: 'notaveis_proximos', detail: 'lacaios' });
    w.webContents.send('chat:tool', { name: 'caminho_ate_no', detail: 'Power of the Dead' });
    w.webContents.send('chat:tool', { name: 'ler_filtro', detail: 'meu-filtro' });
    await wait(200);
    await js(`add('bot', ${JSON.stringify(ANSWER)}); 1`);
    const { GameFiles } = require(path.join(ROOT, 'src', 'gameFiles.js'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-preview-'));
    const dir = path.join(tmp, 'My Games', 'Path of Exile 2');
    fs.mkdirSync(dir, { recursive: true });
    const filter = 'Show\n  Class "Wands" "Sceptres"\n  Rarity Magic Rare\n  SetFontSize 45\n  SetTextColor 200 160 100\n';
    fs.writeFileSync(path.join(dir, 'meu-filtro.filter'), filter);
    const gf = new GameFiles({ documentsDir: tmp, backupDir: path.join(tmp, 'bk') });
    w.webContents.send('files:proposal', gf.proposeFilter('meu-filtro', filter.replace('SetFontSize 45', 'SetFontSize 40'), 'Diminui a fonte de cetros e varinhas mágicas.'));
    await wait(300);
    await js(`document.querySelector('.proposal details').open = true; scrollToEnd(true); 1`);
    await shot('chat');

    // Alterar uma skill e excluir um plano: os cartões pedem confirmação
    const { Knowledge } = require(path.join(ROOT, 'src', 'knowledge.js'));
    const k = new Knowledge(path.join(tmp, 'knowledge.json'));
    k.saveSkill({ name: 'Bruxa de lacaios e caos', description: 'Lacaios na frente, caos no fundo', instructions: 'Priorize vida dos lacaios.\nEvite crítico.' });
    w.webContents.send('files:proposal', k.proposeSkillUpdate({ name: 'Bruxa de lacaios e caos', instructions: 'Priorize vida dos lacaios.\nResistências no máximo antes de dano.\nEvite crítico.' }));
    fs.mkdirSync(gf.plannerDir, { recursive: true });
    fs.writeFileSync(path.join(gf.plannerDir, 'Overlay - Lich ate 30.build'), JSON.stringify({ name: 'Lich', passives: [{ id: 'a' }, { id: 'b' }] }));
    w.webContents.send('files:proposal', gf.proposePlanRemoval('Lich ate 30'));
    await wait(300);
    await js(`document.querySelectorAll('.proposal details').forEach((d) => (d.open = true)); scrollToEnd(true); 1`);
    await shot('chat-alterar-excluir');

    // As outras abas buscam dados ao abrir; os exemplos entram depois
    await js(`showView('char')`);
    await wait(300);
    await js(`renderCharacters([{ name: 'Exemplo', className: 'Witch', level: 34, league: 'Standard', current: true }, { name: 'ArqueiraTeste', className: 'Ranger', level: 12, league: 'Standard' }]); 1`);
    await shot('personagem');

    await js(`showView('kb')`);
    await wait(300);
    await js(`showKnowledge(${JSON.stringify(KB)}); 1`);
    await shot('conhecimento');

    await js(`showView('history')`);
    await wait(300);
    await js(`showHistory({ current: '1', items: [{ id: '1', title: 'Próximos pontos da árvore', updated: Date.now(), messages: 6, character: 'Witch 34' }, { id: '2', title: 'Filtro para lacaios', updated: Date.now() - 864e5, messages: 14, character: 'Witch 20' }] }); 1`);
    await shot('historico');

    await js(`showView('settings')`);
    await wait(300);
    await js(`$('set-resist').value = '-20'; $('set-experience').value = 'intermediario'; $('key-state').textContent = 'Chave salva (criptografada pelo Windows).'; 1`);
    await shot('ajustes');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    app.quit();
  }
});

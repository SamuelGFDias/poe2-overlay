// Processo principal do Electron: janela de overlay, atalhos globais, configuração e ponte com o chat.
'use strict';
const { app, BrowserWindow, globalShortcut, ipcMain, screen, desktopCapturer, clipboard, safeStorage, Tray, Menu, nativeImage, shell } = require('electron');
const fs = require('fs');
const { execFile } = require('child_process');
const path = require('path');
const { Assistant } = require('./assistant');
const { Knowledge } = require('./knowledge');
const { ConversationStore, toDisplay } = require('./conversations');
const pob = require('./pob');
const resists = require('./resists');
const { GameFiles } = require('./gameFiles');
const pobFolder = require('./pobFolder');
const pobAuto = require('./pobAutomation');
const { Transcriber } = require('./transcriber');
const providers = require('./providers');

// Mesma pasta de dados rodando do código (npm start) ou instalado: %APPDATA%\poe2-overlay.
// POE2_OVERLAY_DATA troca a pasta (para testar uma segunda cópia sem mexer na sua).
app.setPath('userData', process.env.POE2_OVERLAY_DATA || path.join(app.getPath('appData'), 'poe2-overlay'));

// 'Control+`' é a tecla de aspas (à esquerda do 1) no teclado ABNT2 (VK_OEM_3); F1 fica por último porque a Steam o usa
const HOTKEY_TOGGLE = ['Control+`', 'Control+Shift+Space', 'Control+Alt+Space', 'Control+Shift+F1'];
const HOTKEY_SCREENSHOT = ['Control+Shift+S', 'Control+Alt+S', 'Control+Shift+F2'];

const assistant = new Assistant();
let knowledge = null; // memória e skills do jogador (userData/knowledge.json)
let transcriber = null; // voz para texto local (Whisper), criado no primeiro uso do microfone
let conversations = null; // histórico de conversas (userData/conversations)
let win = null;
let busy = false;

// ---------- configuração ----------
const configFile = () => path.join(app.getPath('userData'), 'config.json');
function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configFile(), 'utf8'));
  } catch {
    return {};
  }
}
function writeConfig(cfg) {
  fs.mkdirSync(path.dirname(configFile()), { recursive: true });
  fs.writeFileSync(configFile(), JSON.stringify(cfg, null, 2));
}
// Referência do 1Password (op://...) para a chave: fica em config.local.json na pasta do projeto
// (ou na pasta de dados, no app instalado) ou nas configurações do app. Só a referência é gravada;
// a chave é lida na hora pelo `op read`.
function readLocalConfig() {
  for (const file of [path.join(__dirname, '..', 'config.local.json'), path.join(app.getPath('userData'), 'config.local.json')]) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      // tenta o próximo
    }
  }
  return {};
}
function getApiKeyRef(cfg) {
  return cfg.apiKeyRef || readLocalConfig().apiKeyRef || process.env.POE2_OVERLAY_KEY_REF || '';
}
function getApiKey(cfg) {
  if (!cfg.apiKey) return '';
  try {
    return safeStorage.decryptString(Buffer.from(cfg.apiKey, 'base64'));
  } catch {
    return '';
  }
}
// Token da conta de serviço do 1Password: com ele o `op read` não pede Windows Hello.
// Se o processo foi aberto por um terminal antigo sem a variável, busca no ambiente do usuário do Windows.
function serviceAccountEnv() {
  const env = { ...process.env };
  if (!env.OP_SERVICE_ACCOUNT_TOKEN && process.platform === 'win32') {
    try {
      const out = require('child_process').execFileSync('reg', ['query', 'HKCU\\Environment', '/v', 'OP_SERVICE_ACCOUNT_TOKEN'], {
        encoding: 'utf8',
        windowsHide: true,
      });
      const m = /OP_SERVICE_ACCOUNT_TOKEN\s+REG_(?:EXPAND_)?SZ\s+(\S+)/.exec(out);
      if (m) env.OP_SERVICE_ACCOUNT_TOKEN = m[1];
    } catch {
      // sem conta de serviço: o op usa o app do 1Password (pode pedir Windows Hello)
    }
  }
  return env;
}
function readFrom1Password(ref) {
  return new Promise((resolve, reject) => {
    // Sem conta de serviço o 1Password pode pedir aprovação na tela: por isso o tempo limite é longo
    execFile('op', ['read', '--no-newline', ref], { timeout: 120000, windowsHide: true, env: serviceAccountEnv() }, (err, stdout, stderr) => {
      if (err) return reject(new Error('1Password: ' + (String(stderr).trim() || err.message)));
      resolve(String(stdout).trim());
    });
  });
}
let keySource = 'nenhuma';
let keyError = '';
let keyReady = Promise.resolve();
// Enquanto o 1Password pede aprovação (Windows Hello), o overlay sai da frente para não cobrir nem roubar o clique.
let authPending = false;
async function applyConfig() {
  const cfg = readConfig();
  let apiKey = getApiKey(cfg);
  keySource = apiKey ? 'salva' : 'nenhuma';
  keyError = '';
  const ref = getApiKeyRef(cfg);
  if (!apiKey && ref) {
    const wasVisible = !!(win && win.isVisible());
    authPending = true;
    if (wasVisible) win.hide();
    try {
      apiKey = await readFrom1Password(ref);
      keySource = '1password';
    } catch (e) {
      keySource = 'erro';
      keyError = `Não consegui ler a chave do 1Password (${ref}). ${e.message}`;
    } finally {
      authPending = false;
      if (wasVisible) showOverlay();
    }
    if (keyError) send('chat:error', keyError);
  }
  assistant.configure({ provider: cfg.provider, authMode: cfg.authMode, apiKey, model: cfg.model, effort: cfg.effort });
}

// ---------- janela ----------
function createWindow() {
  const { workArea } = screen.getPrimaryDisplay();
  const width = 480;
  const height = Math.round(workArea.height * 0.86);
  win = new BrowserWindow({
    x: workArea.x + workArea.width - width - 16,
    y: workArea.y + Math.round((workArea.height - height) / 2),
    width,
    height,
    minWidth: 360,
    minHeight: 300,
    frame: false,
    transparent: true,
    resizable: true,
    skipTaskbar: true,
    show: false,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // Nível "screen-saver" mantém a janela acima do jogo em Tela cheia em janela
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

// Em tela cheia exclusiva o Windows minimiza o jogo quando outra janela pega o foco.
// O overlay NÃO lê arquivos do jogo (as regras da GGG proíbem apps que mexem nos arquivos do jogo):
// só mostra esta dica uma vez, na primeira abertura.
function showFullscreenTipOnce() {
  const cfg = readConfig();
  if (cfg.fullscreenTipShown) return;
  cfg.fullscreenTipShown = true;
  writeConfig(cfg);
  send('status', {
    kind: 'tip',
    text:
      'Dica: deixe o Path of Exile 2 em Tela cheia em janela (Opções › Gráficos › Modo de exibição). ' +
      'Em tela cheia exclusiva o jogo minimiza quando o overlay aparece.',
  });
}

function showOverlay() {
  if (authPending) return; // espera o 1Password terminar
  win.show();
  win.focus();
  send('overlay:shown', { clipboardBuild: !!pob.detectSource(clipboard.readText()) });
  showFullscreenTipOnce();
}
function hideOverlay() {
  win.hide();
}
function toggleOverlay() {
  if (win.isVisible() && win.isFocused()) hideOverlay();
  else showOverlay();
}

async function captureScreen() {
  const wasVisible = win.isVisible();
  if (wasVisible) {
    win.hide();
    await new Promise((r) => setTimeout(r, 150)); // tira o overlay do print
  }
  const display = screen.getPrimaryDisplay();
  const scale = Math.min(1, 1920 / (display.size.width * display.scaleFactor));
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(display.size.width * display.scaleFactor * scale),
      height: Math.round(display.size.height * display.scaleFactor * scale),
    },
  });
  const src = sources.find((s) => s.display_id === String(display.id)) || sources[0];
  if (!src) throw new Error('Não consegui capturar a tela.');
  const png = src.thumbnail.toPNG();
  assistant.addImage(png.toString('base64'), 'data:image/png;base64,' + src.thumbnail.resize({ width: 320 }).toPNG().toString('base64'));
  showOverlay();
  send('status', { kind: 'screenshot', items: assistant.pendingThumbs() });
}

// ---------- abrir junto com o jogo ----------
// Com --background (inicialização do Windows) o overlay fica escondido e aparece quando o PoE2 abre.
const BACKGROUND = process.argv.includes('--background');
const GAME_EXE = /^"PathOfExile[^"]*\.exe"/im; // PathOfExile.exe, PathOfExile_x64.exe, PathOfExileSteam.exe...
let gameRunning = false;
function isGameRunning() {
  return new Promise((resolve) => {
    execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      resolve(!err && GAME_EXE.test(String(stdout)));
    });
  });
}
function watchGame() {
  const tick = async () => {
    const running = await isGameRunning();
    if (running && !gameRunning) {
      // Espera o jogo abrir a janela e mostra sem tirar o foco dele
      setTimeout(() => {
        if (gameRunning && win && !win.isVisible() && !authPending) {
          win.showInactive();
          showFullscreenTipOnce();
        }
      }, 8000);
    } else if (!running && gameRunning && win && win.isVisible()) {
      hideOverlay();
    }
    gameRunning = running;
  };
  tick();
  setInterval(tick, 4000);
}

// ---------- build ----------
// Penalidade de resistência escolhida no overlay; vale quando a build do PoB2 não define a dela.
// Sem escolha, Ato 1 (sem penalidade); o bloco do personagem mostra também a leitura do fim do jogo.
const resistSetting = (cfg) => (Number.isFinite(cfg.resistPenalty) ? cfg.resistPenalty : 0);

async function loadBuild(text, { save = true, name = null } = {}) {
  const ch = await pob.loadCharacter(text);
  resists.applyResistPenalty(ch, resistSetting(readConfig()));
  assistant.setCharacter(ch);
  if (save) {
    const cfg = readConfig();
    cfg.lastBuild = String(text).trim();
    writeConfig(cfg);
  }
  const info = { ...charInfo(ch), name };
  send('build:loaded', info);
  return info;
}
// Resumo do personagem para a tela (aba Personagem e faixa do chat)
function charInfo(ch) {
  return {
    className: ch.className,
    ascendancy: ch.ascendancy,
    level: ch.level,
    life: ch.stats.Life,
    es: ch.stats.EnergyShield,
    dps: ch.stats.CombinedDPS || ch.stats.TotalDPS,
    nodes: ch.nodes.length,
    resists: { fire: ch.stats.FireResist || 0, cold: ch.stats.ColdResist || 0, lightning: ch.stats.LightningResist || 0, chaos: ch.stats.ChaosResist || 0 },
    resistPenalty: ch.resistPenalty ? ch.resistPenalty.value : null,
  };
}

// ---------- Path of Building 2 instalado ----------
// Lê a build que o PoB2 salva em disco e acompanha a pasta: quando o jogador importa o personagem
// no PoB2 e salva (Ctrl+S), o overlay carrega a versão nova sozinho.
let pobLoadedMtime = 0;
async function loadFromPob(file) {
  const dir = pobFolder.buildsDir(app.getPath('documents'));
  const builds = pobFolder.listBuilds(dir);
  const pick = file ? builds.find((b) => path.resolve(b.file) === path.resolve(file)) : builds[0];
  if (!pick) {
    throw new Error(
      `Não achei builds do Path of Building 2 em ${dir}. Abra o PoB2, importe o personagem ` +
        '(Import/Export Build › Import from website, entrando com a sua conta da GGG) e salve com Ctrl+S.'
    );
  }
  const info = await loadBuild(pobFolder.readBuild(pick.file), { name: pick.name });
  pobLoadedMtime = pick.mtime;
  return { ...info, pobName: pick.name };
}
function watchPobFolder() {
  const dir = pobFolder.buildsDir(app.getPath('documents'));
  if (!fs.existsSync(dir)) {
    setTimeout(watchPobFolder, 30000); // PoB2 ainda não instalado/aberto: tenta de novo depois
    return;
  }
  let timer = null;
  try {
    fs.watch(dir, { recursive: true }, (_event, name) => {
      if (!name || !/\.xml$/i.test(String(name))) return;
      clearTimeout(timer);
      // O PoB2 grava o arquivo em partes; espera terminar
      timer = setTimeout(async () => {
        const file = path.join(dir, String(name));
        const latest = pobFolder.listBuilds(dir)[0];
        if (!latest || path.resolve(latest.file) !== path.resolve(file) || latest.mtime <= pobLoadedMtime) return;
        try {
          const info = await loadFromPob(file);
          send('status', { kind: 'pob', name: info.pobName });
        } catch (e) {
          send('chat:error', `Não consegui ler a build salva pelo PoB2: ${e.message}`);
        }
      }, 1500);
    });
  } catch (e) {
    console.error('watch PoB2', e.message);
  }
}

// ---------- IPC ----------
ipcMain.handle('chat:send', async (_e, text) => {
  if (busy) return { ok: false, error: 'Ainda respondendo a mensagem anterior.' };
  busy = true;
  try {
    await keyReady; // espera o 1Password na primeira mensagem
    await assistant.send(String(text), {
      text: (d) => send('chat:delta', d),
      tool: (name, input, detail) => send('chat:tool', { name, input, detail }),
      done: () => send('chat:done'),
      status: (t) => send('chat:status', t),
    });
    saveConversation();
    return { ok: true };
  } catch (e) {
    const msg =
      e && e.status === 401
        ? 'Chave da API inválida. Abra as configurações e confira a chave.'
        : (e && e.message) || String(e);
    send('chat:error', msg);
    return { ok: false, error: msg };
  } finally {
    busy = false;
  }
});
ipcMain.handle('chat:reset', () => {
  assistant.reset();
  return true;
});
ipcMain.handle('build:load', async (_e, text) => {
  try {
    return { ok: true, info: await loadBuild(text) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
ipcMain.handle('build:fromPob', async () => {
  try {
    return { ok: true, info: await loadFromPob() };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
ipcMain.handle('build:fromClipboard', async () => {
  try {
    const copied = clipboard.readText();
    // Campo vazio e o que está copiado não é build (ex.: uma resposta copiada do chat): não tratar como código errado
    if (!pob.detectSource(copied)) {
      return {
        ok: false,
        error:
          'O campo está vazio e o que está copiado não é uma build. Para trocar o personagem, copie o código no PoB2 ' +
          '(Import/Export Build › Generate › Copy) ou use "Do PoB2".' +
          (assistant.character ? ' O personagem atual continua carregado.' : ''),
      };
    }
    return { ok: true, info: await loadBuild(copied) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
// ---------- atualizar o personagem pelo PoB2 (o overlay comanda a janela dele) ----------
// O overlay sai da frente enquanto clica no PoB2 (senão o clique cairia nele) e volta no fim.
let pobBusy = false;
async function withPobInFront(fn) {
  if (pobBusy) throw new Error('Já estou mexendo no PoB2. Espere terminar.');
  pobBusy = true;
  const wasVisible = win.isVisible();
  win.hide();
  try {
    return await fn();
  } finally {
    pobBusy = false;
    if (wasVisible) showOverlay();
  }
}
// Marca quanto tempo cada passo da automação do PoB2 levou e manda o resumo para o chat
function pobTimer() {
  const t0 = Date.now();
  const steps = [];
  const close = () => {
    const last = steps[steps.length - 1];
    if (last && last.ms === undefined) last.ms = Date.now() - last.at;
  };
  return {
    step(label) {
      close();
      if (label) steps.push({ label, at: Date.now() });
      send('pob:step', label);
    },
    done(ok) {
      close();
      send('pob:timing', { ok, total: Date.now() - t0, steps: steps.map(({ label, ms }) => ({ label, ms })) });
    },
  };
}
function cachedCharacters() {
  const cfg = readConfig();
  return Array.isArray(cfg.pobCharacters) ? cfg.pobCharacters : pobAuto.readCharacterList(app.getPath('appData')) || [];
}
ipcMain.handle('pob:characters', async (_e, { refresh = false } = {}) => {
  if (!refresh) return { ok: true, characters: cachedCharacters() };
  const timer = pobTimer();
  let ok = false;
  try {
    const res = await withPobInFront(() => pobAuto.runPob({ action: 'list' }, app.getPath('appData'), (t) => timer.step(t)));
    if (!res.fresh) {
      // O PoB2 já estava aberto com a lista carregada: mostra a última lista conhecida
      const cached = cachedCharacters();
      if (!cached.length) throw new Error('O PoB2 já estava aberto e não mostrou a lista de novo. Feche o PoB2 e clique em "Atualizar lista" outra vez.');
      return { ok: true, characters: cached, note: 'O PoB2 já estava aberto, então mostrei a última lista. Para buscar de novo, feche o PoB2 e atualize.' };
    }
    const characters = pobAuto.readCharacterList(app.getPath('appData'));
    if (!characters || !characters.length) throw new Error(pobAuto.ERRORS.sem_lista);
    const cfg = readConfig();
    cfg.pobCharacters = characters;
    writeConfig(cfg);
    ok = true;
    return { ok: true, characters };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    timer.step(null);
    timer.done(ok);
  }
});
ipcMain.handle('pob:import', async (_e, name) => {
  const timer = pobTimer();
  let ok = false;
  try {
    const characters = cachedCharacters();
    const ch = characters.find((c) => c.name === name);
    if (!ch) throw new Error(pobAuto.ERRORS.sem_nome);
    const started = Date.now();
    const dir = pobFolder.buildsDir(app.getPath('documents'));
    // Confere o Ctrl+S: a build mais recente da pasta foi gravada agora
    const isSaved = (since) => {
      const b = pobFolder.listBuilds(dir)[0];
      return !!b && b.mtime >= since;
    };
    await withPobInFront(() =>
      pobAuto.runPob({ action: 'import', name: ch.name, allRow: pobAuto.allLeagueRow(characters), isSaved }, app.getPath('appData'), (t) =>
        timer.step(t)
      )
    );
    timer.step('Esperando o arquivo salvo e lendo a build');
    // O PoB2 salvou (Ctrl+S): carrega a build gravada agora
    let latest = null;
    for (let i = 0; i < 60; i++) {
      latest = pobFolder.listBuilds(dir)[0];
      if (latest && latest.mtime >= started - 1000) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!latest || latest.mtime < started - 1000) {
      throw new Error('O PoB2 importou, mas não salvou a build. Na janela dele, aperte Ctrl+S (se pedir um nome, dê um) e tente de novo.');
    }
    await new Promise((r) => setTimeout(r, 250)); // termina de gravar
    const info = await loadFromPob(latest.file);
    ok = true;
    return { ok: true, info, character: ch };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    timer.step(null);
    timer.done(ok);
  }
});

// ---------- voz para texto (Whisper local) ----------
function getTranscriber() {
  if (!transcriber) {
    transcriber = new Transcriber({
      cacheDir: path.join(app.getPath('userData'), 'models'),
      onProgress: (p) => send('voice:progress', p),
    });
  }
  return transcriber;
}
ipcMain.handle('voice:prepare', async () => {
  try {
    await getTranscriber().load();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'Não consegui carregar o modelo de voz: ' + e.message };
  }
});
ipcMain.handle('voice:transcribe', async (_e, samples) => {
  try {
    if (!(samples instanceof Float32Array)) throw new Error('áudio inválido');
    if (samples.length > 16000 * 120) samples = samples.subarray(0, 16000 * 120); // até 2 minutos
    return { ok: true, text: await getTranscriber().transcribe(samples) };
  } catch (e) {
    return { ok: false, error: 'Não consegui transcrever: ' + e.message };
  }
});

ipcMain.handle('screenshot:remove', (_e, index) => {
  try {
    if (index === 'all') assistant.clearImages();
    else assistant.removeImage(Number(index));
    return { ok: true, items: assistant.pendingThumbs() };
  } catch (e) {
    return { ok: false, error: e.message, items: assistant.pendingThumbs() };
  }
});
// Imagem colada no chat (Ctrl+V): a janela manda os bytes da imagem, que viram um print anexado
ipcMain.handle('screenshot:paste', (_e, bytes) => {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return { ok: false, error: 'Não recebi a imagem colada.' };
  if (bytes.length > 20 * 1024 * 1024) return { ok: false, error: 'Imagem grande demais (mais de 20 MB).' };
  let img = nativeImage.createFromBuffer(Buffer.from(bytes));
  if (img.isEmpty()) return { ok: false, error: 'Não consegui ler essa imagem. Tente PNG ou JPG.' };
  if (assistant.pendingImages.length >= 5) return { ok: false, error: 'Já tem 5 imagens anexadas. Envie ou remova alguma antes.' };
  const { width } = img.getSize();
  if (width > 1920) img = img.resize({ width: 1920 });
  assistant.addImage(img.toPNG().toString('base64'), 'data:image/png;base64,' + img.resize({ width: Math.min(320, img.getSize().width) }).toPNG().toString('base64'));
  return { ok: true, items: assistant.pendingThumbs() };
});
// Imagens anexadas em tamanho cheio, para a mensagem enviada mostrar e ampliar
ipcMain.handle('screenshot:full', () => assistant.pendingImages.map((i) => 'data:image/png;base64,' + i.data));
ipcMain.handle('screenshot', async () => {
  try {
    await captureScreen();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
// ---------- histórico de conversas ----------
function saveConversation() {
  try {
    conversations.save(assistant.snapshot());
  } catch (e) {
    console.error('salvar conversa', e.message);
  }
}
function characterInfo(ch) {
  return {
    className: ch.className,
    ascendancy: ch.ascendancy,
    level: ch.level,
    life: ch.stats.Life,
    es: ch.stats.EnergyShield,
    dps: ch.stats.CombinedDPS || ch.stats.TotalDPS,
    nodes: ch.nodes.length,
  };
}
ipcMain.handle('history:list', () => ({ ok: true, items: conversations.list(), current: assistant.conversationId }));
ipcMain.handle('history:open', (_e, id) => {
  if (busy) return { ok: false, error: 'Espere a resposta atual terminar.' };
  try {
    const conv = conversations.load(String(id));
    assistant.loadConversation(conv);
    if (conv.character) send('build:loaded', characterInfo(conv.character));
    return { ok: true, title: conv.title, messages: toDisplay(conv.history) };
  } catch (e) {
    return { ok: false, error: `Não consegui abrir a conversa: ${e.message}` };
  }
});
ipcMain.handle('history:remove', (_e, id) => {
  try {
    conversations.remove(String(id));
    if (String(id) === assistant.conversationId) assistant.reset();
    return { ok: true, items: conversations.list(), current: assistant.conversationId };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ---------- memória e skills ----------
const knowledgeReply = (fn) => async (_e, arg) => {
  try {
    if (fn) fn(arg);
    return { ok: true, data: knowledge.list() };
  } catch (e) {
    return { ok: false, error: e.message, data: knowledge.list() };
  }
};
ipcMain.handle('knowledge:get', knowledgeReply(null));
ipcMain.handle('knowledge:removeMemory', knowledgeReply((id) => knowledge.removeMemory(String(id))));
ipcMain.handle('knowledge:removeSkill', knowledgeReply((id) => knowledge.removeSkill(String(id))));
ipcMain.handle('knowledge:setActive', knowledgeReply((id) => knowledge.setActive(id ? String(id) : null)));

// Opacidade do fundo do overlay, em % (o texto e os cartões continuam sólidos)
function opacitySetting(cfg) {
  const v = Number(cfg.opacity);
  return Number.isFinite(v) ? Math.min(100, Math.max(30, v)) : 93;
}
ipcMain.handle('settings:get', () => {
  const cfg = readConfig();
  const choice = providers.resolve(cfg);
  return {
    providers: providers.catalog(),
    provider: choice.provider.id,
    authMode: choice.authMode,
    hasKey: !!getApiKey(cfg),
    keyRef: getApiKeyRef(cfg),
    keySource,
    model: choice.model,
    effort: cfg.effort || 'medium',
    resistPenalty: resistSetting(cfg),
    gameLanguage: cfg.gameLanguage === 'en' ? 'en' : 'pt',
    resistPenaltyBuild: assistant.character && assistant.character.resistPenalty && assistant.character.resistPenalty.source === 'build' ? assistant.character.resistPenalty.value : null,
    experience: knowledge ? knowledge.data.experience || '' : '',
    opacity: opacitySetting(cfg),
    encryption: safeStorage.isEncryptionAvailable(),
  };
});
ipcMain.handle('settings:set', async (_e, s) => {
  const cfg = readConfig();
  if (typeof s.apiKey === 'string') {
    const key = s.apiKey.trim();
    if (!key) {
      delete cfg.apiKey;
      delete cfg.apiKeyRef;
    } else if (key.startsWith('op://')) {
      cfg.apiKeyRef = key; // referência do 1Password, não é a chave
      delete cfg.apiKey;
    }
    else if (safeStorage.isEncryptionAvailable()) cfg.apiKey = safeStorage.encryptString(key).toString('base64');
    else return { ok: false, error: 'O Windows não liberou criptografia para guardar a chave. Use a variável ANTHROPIC_API_KEY.' };
  }
  if (s.opacity !== undefined && Number.isFinite(Number(s.opacity))) cfg.opacity = Math.round(Math.min(100, Math.max(30, Number(s.opacity))));
  if (s.provider) {
    cfg.provider = providers.get(s.provider).id;
    cfg.model = providers.resolve(cfg).model; // modelo que o provedor novo oferece
  }
  if (s.authMode) cfg.authMode = s.authMode;
  if (s.model) cfg.model = s.model;
  if (s.effort) cfg.effort = s.effort;
  if (s.gameLanguage === 'pt' || s.gameLanguage === 'en') {
    cfg.gameLanguage = s.gameLanguage;
    assistant.setLanguage(s.gameLanguage);
  }
  if (s.resistPenalty !== undefined && Number.isFinite(Number(s.resistPenalty)) && Number(s.resistPenalty) !== resistSetting(cfg)) {
    cfg.resistPenalty = Number(s.resistPenalty);
    // Refaz as resistências do personagem carregado e manda o bloco atualizado na próxima pergunta
    if (assistant.character) {
      assistant.setCharacter(resists.applyResistPenalty(assistant.character, cfg.resistPenalty));
      send('build:loaded', charInfo(assistant.character));
    }
  }
  if (typeof s.experience === 'string' && knowledge && (s.experience || null) !== knowledge.data.experience) {
    try {
      knowledge.setExperience(s.experience);
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }
  writeConfig(cfg);
  await applyConfig();
  return { ok: true };
});
// Propostas (filtro, plano, alteração ou exclusão de skill): só o clique do jogador em Aplicar/Excluir grava
ipcMain.handle('files:apply', (_e, id) => {
  try {
    const key = String(id);
    if (knowledge && knowledge.isProposal(key)) {
      const r = knowledge.applyProposal(key);
      assistant.addNote(`O jogador aprovou e o overlay ${r.action === 'delete' ? 'excluiu' : 'alterou'} a skill de build ${r.name}.`);
      return { ok: true, ...r };
    }
    const r = assistant.gameFiles.apply(key);
    const what =
      r.action === 'delete'
        ? `excluiu o plano ${r.name} do Build Planner (uma cópia ficou nas cópias do overlay)`
        : `gravou ${r.kind === 'filter' ? `o filtro ${r.name}. Lembre que ele precisa clicar em Reload no Loot Filter das opções do jogo` : `o plano ${r.name} no Build Planner`}`;
    assistant.addNote(`O jogador aprovou e o overlay ${what}.`);
    return { ok: true, ...r };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
ipcMain.handle('files:discard', (_e, id) => {
  const key = String(id);
  if (knowledge && knowledge.isProposal(key)) knowledge.discardProposal(key);
  else assistant.gameFiles.discard(key);
  assistant.addNote('O jogador descartou a última proposta (nada foi gravado nem excluído).');
  return { ok: true };
});
ipcMain.handle('files:openFolder', (_e, kind) => shell.openPath(kind === 'build' ? assistant.gameFiles.plannerDir : assistant.gameFiles.dir));
// Botões de copiar do chat (mensagem inteira ou um bloco de prompt/código)
ipcMain.on('clipboard:write', (_e, text) => clipboard.writeText(String(text).slice(0, 200000)));
ipcMain.on('overlay:hide', hideOverlay);
// O X do topo esconde na área de notificação; sair de verdade é pelo menu do ícone
ipcMain.on('app:quit', () => {
  hideOverlay();
  const cfg = readConfig();
  if (!cfg.trayTipShown && tray) {
    cfg.trayTipShown = true;
    writeConfig(cfg);
    tray.displayBalloon({
      iconType: 'info',
      title: 'PoE2 Overlay continua aberto',
      content: 'Ele fica aqui na área de notificação. Clique no ícone para abrir, ou clique com o botão direito e escolha Sair.',
    });
  }
});

// ---------- ícone na área de notificação (perto do relógio) ----------
let tray = null;
function createTray(toggleKey) {
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'));
  tray = new Tray(icon.isEmpty() ? nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'icon.png')) : icon);
  tray.setToolTip('PoE2 Overlay' + (toggleKey ? ` (${toggleKey})` : ''));
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Mostrar overlay' + (toggleKey ? `\t${toggleKey}` : ''), click: () => showOverlay() },
      { label: 'Esconder', click: () => hideOverlay() },
      { type: 'separator' },
      // No app instalado, abrir com o Windows fica aqui (rodando do código: npm run autostart)
      ...(app.isPackaged
        ? [
            {
              label: 'Abrir com o Windows (aparece quando o jogo abre)',
              type: 'checkbox',
              checked: app.getLoginItemSettings({ args: ['--background'] }).openAtLogin,
              click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked, args: ['--background'] }),
            },
            { type: 'separator' },
          ]
        : []),
      { label: 'Sair do PoE2 Overlay', click: () => app.quit() },
    ])
  );
  tray.on('click', () => toggleOverlay());
}

// ---------- ciclo de vida ----------
app.setAppUserModelId('PoE2Overlay.Assistente');
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => win && showOverlay());
  app.whenReady().then(async () => {
    knowledge = new Knowledge(path.join(app.getPath('userData'), 'knowledge.json'));
    conversations = new ConversationStore(path.join(app.getPath('userData'), 'conversations'));
    assistant.setKnowledge(knowledge);
    assistant.setLanguage(readConfig().gameLanguage || 'pt');
    // Filtros e planos do Build Planner: o assistente propõe, o jogador aprova na tela
    assistant.gameFiles = new GameFiles({ documentsDir: app.getPath('documents'), backupDir: path.join(app.getPath('userData'), 'backups') });
    assistant.onProposal = (p) => send('files:proposal', p);
    createWindow();
    keyReady = applyConfig();
    // Usa o primeiro atalho livre de cada lista (outro programa pode já ter o padrão)
    const register = (list, fn) => list.find((acc) => globalShortcut.register(acc, fn)) || null;
    const pretty = (acc) => (acc ? acc.replace('Control', 'Ctrl').replace('+`', " + ' (aspas)") : null);
    const toggleKey = pretty(register(HOTKEY_TOGGLE, toggleOverlay));
    const shotKey = pretty(register(HOTKEY_SCREENSHOT, () => captureScreen().catch((e) => send('chat:error', e.message))));
    createTray(toggleKey);
    win.webContents.once('did-finish-load', async () => {
      send('hotkeys', { toggle: toggleKey, screenshot: shotKey });
      const missing = [!toggleKey && 'mostrar/esconder', !shotKey && 'print'].filter(Boolean);
      if (missing.length) send('chat:error', `Todos os atalhos de ${missing.join(' e ')} já estão em uso por outros programas. Use os botões do topo.`);
      const cfg = readConfig();
      if (cfg.lastBuild) loadBuild(cfg.lastBuild, { save: false }).catch(() => {});
      // Só aparece depois que o 1Password liberar a chave, para não ficar na frente do Windows Hello
      await keyReady;
      if (keyError) send('chat:error', keyError);
      if (!BACKGROUND) showOverlay();
      watchGame();
      watchPobFolder();
      // Para desenvolvimento: POE2_OVERLAY_SNAPSHOT=arquivo.png salva um print da janela e fecha
      if (process.env.POE2_OVERLAY_SNAPSHOT) {
        setTimeout(async () => {
          const img = await win.webContents.capturePage();
          fs.writeFileSync(process.env.POE2_OVERLAY_SNAPSHOT, img.toPNG());
          app.quit();
        }, 2500);
      }
    });
  });
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (tray) tray.destroy();
  });
  app.on('window-all-closed', () => app.quit());
}

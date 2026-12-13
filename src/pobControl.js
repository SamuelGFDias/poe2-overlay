// Comanda a janela do Path of Building 2 para importar o personagem, do jeito que a pessoa faria à mão:
// cliques e teclas na janela dele. Quem fala com a GGG é o próprio PoB2, com o login dele.
// Usa as funções do Windows (user32.dll) direto pelo koffi; nada de scripts PowerShell.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

let W = null;
function win32() {
  if (W) return W;
  const koffi = require('koffi');
  const u = koffi.load('user32.dll');
  const POINT = koffi.struct('POINT', { x: 'long', y: 'long' });
  const EnumProc = koffi.proto('int __stdcall EnumWindowsProc(intptr_t hwnd, intptr_t param)');
  W = {
    EnumWindows: u.func('int __stdcall EnumWindows(EnumWindowsProc *cb, intptr_t param)'),
    EnumProc,
    GetClassNameW: u.func('int __stdcall GetClassNameW(intptr_t hwnd, _Out_ uint16_t *buf, int max)'),
    GetWindowTextW: u.func('int __stdcall GetWindowTextW(intptr_t hwnd, _Out_ uint16_t *buf, int max)'),
    IsWindowVisible: u.func('int __stdcall IsWindowVisible(intptr_t hwnd)'),
    IsIconic: u.func('int __stdcall IsIconic(intptr_t hwnd)'),
    ShowWindow: u.func('int __stdcall ShowWindow(intptr_t hwnd, int cmd)'),
    SetForegroundWindow: u.func('int __stdcall SetForegroundWindow(intptr_t hwnd)'),
    GetForegroundWindow: u.func('intptr_t __stdcall GetForegroundWindow()'),
    PostMessageW: u.func('int __stdcall PostMessageW(intptr_t hwnd, uint32_t msg, uintptr_t w, intptr_t l)'),
    MapVirtualKeyW: u.func('uint32_t __stdcall MapVirtualKeyW(uint32_t code, uint32_t type)'),
    ClientToScreen: u.func('int __stdcall ClientToScreen(intptr_t hwnd, _Inout_ POINT *p)'),
    GetCursorPos: u.func('int __stdcall GetCursorPos(_Out_ POINT *p)'),
    SetCursorPos: u.func('int __stdcall SetCursorPos(int x, int y)'),
    mouse_event: u.func('void __stdcall mouse_event(uint32_t f, uint32_t x, uint32_t y, uint32_t d, uintptr_t e)'),
    GetDpiForWindow: u.func('uint32_t __stdcall GetDpiForWindow(intptr_t hwnd)'),
  };
  // Pixels reais, como o PoB2 (o Electron já é assim; isto vale também para rodar pelo node)
  u.func('int __stdcall SetProcessDpiAwarenessContext(intptr_t ctx)')(-4);
  return W;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wstr = (buf, n) => String.fromCharCode(...buf.slice(0, n));

/** Janela do PoB2: classe GLFW30 com "Path of Building (PoE2)" no título. 0 se não estiver aberto. */
function findPobWindow() {
  const w = win32();
  let found = 0;
  const buf = new Uint16Array(256);
  const cb = (hwnd) => {
    if (!w.IsWindowVisible(hwnd) && !w.IsIconic(hwnd)) return 1;
    const n = w.GetClassNameW(hwnd, buf, 256);
    if (wstr(buf, n) !== 'GLFW30') return 1;
    const t = w.GetWindowTextW(hwnd, buf, 256);
    if (/Path of Building \(PoE2\)/.test(wstr(buf, t))) {
      found = hwnd;
      return 0;
    }
    return 1;
  };
  w.EnumWindows(cb, 0);
  return found;
}

// Posições medidas na tela de importação com o PoB2 em escala 125%; convertidas para a escala atual
const S0 = 1.25;
const P = {
  start: [934, 122],
  league: [563, 149],
  leagueBottom: 158,
  char: [660, 174],
  charBottom: 183,
  tree: [579, 215],
  items: [541, 260],
};
const ROW = 14 * S0; // altura de uma linha das listas do PoB2

const VK = { back: 0x08, enter: 0x0d, ctrl: 0x11, esc: 0x1b, i: 0x49, s: 0x53 };

class PobController {
  constructor(hwnd, onStep) {
    this.w = win32();
    this.h = hwnd;
    this.onStep = onStep;
    this.scale = (this.w.GetDpiForWindow(hwnd) || 96) / 96;
  }
  step(t) {
    this.onStep(t);
  }
  async key(name, ctrl = false) {
    const { w, h } = this;
    const lp = (vk, up) => 1 | (w.MapVirtualKeyW(vk, 0) << 16) | (up ? 0xc0000000 : 0);
    if (ctrl) {
      w.PostMessageW(h, 0x100, VK.ctrl, lp(VK.ctrl, false));
      await sleep(40);
    }
    w.PostMessageW(h, 0x100, VK[name], lp(VK[name], false));
    await sleep(40);
    w.PostMessageW(h, 0x101, VK[name], lp(VK[name], true) | 0);
    if (ctrl) {
      await sleep(40);
      w.PostMessageW(h, 0x101, VK.ctrl, lp(VK.ctrl, true) | 0);
    }
    await sleep(150);
  }
  async type(text) {
    for (const ch of text) {
      this.w.PostMessageW(this.h, 0x102, ch.codePointAt(0), 1);
      await sleep(25);
    }
    await sleep(200);
  }
  // O PoB2 lê a posição real do cursor: leva o mouse até o ponto, clica e devolve o mouse para onde estava
  async click(x, y) {
    const { w, h } = this;
    if (w.GetForegroundWindow() !== h) {
      w.SetForegroundWindow(h);
      await sleep(200);
    }
    const old = {};
    w.GetCursorPos(old);
    const pt = { x: Math.round((x * this.scale) / S0), y: Math.round((y * this.scale) / S0) };
    w.ClientToScreen(h, pt);
    w.SetCursorPos(pt.x, pt.y);
    await sleep(80);
    w.mouse_event(2, 0, 0, 0, 0);
    await sleep(120);
    w.mouse_event(4, 0, 0, 0, 0);
    await sleep(350); // o PoB2 processa o clique no próximo quadro
    w.SetCursorPos(old.x, old.y);
    await sleep(150);
  }
  front() {
    if (this.w.IsIconic(this.h)) this.w.ShowWindow(this.h, 9);
    this.w.SetForegroundWindow(this.h);
  }
  minimize() {
    this.w.ShowWindow(this.h, 6);
  }
  close() {
    this.w.PostMessageW(this.h, 0x10, 0, 0); // WM_CLOSE: só depois de salvar, senão o PoB2 pergunta
  }
  // Se fomos nós que abrimos o PoB2, fechamos (a próxima vez começa limpa); se foi a pessoa, só minimiza
  finish(fresh) {
    if (fresh) this.close();
    else this.minimize();
  }
}

class PobError extends Error {
  constructor(code, detail = '') {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}

function respTime(file) {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}
async function waitResp(file, since, seconds) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    await sleep(300);
    if (respTime(file) > since) {
      await sleep(300);
      return true;
    }
  }
  return false;
}
function readResp(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * action 'list': abre a importação e aperta Start (o PoB2 baixa a lista de personagens).
 * action 'import': escolhe a liga "All" (linha allRow), o personagem `name`, importa árvore e itens e salva.
 */
async function controlPob({ action, name = '', allRow = 0, pobDir, onStep = () => {} }) {
  const exe = path.join(pobDir, 'Path of Building-PoE2.exe');
  const resp = path.join(pobDir, 'poe_api_response.json');
  if (!fs.existsSync(exe)) throw new PobError('sem_pob', exe);

  let hwnd = findPobWindow();
  let fresh = false;
  if (!hwnd) {
    onStep('Abrindo o Path of Building 2');
    spawn(exe, [], { cwd: pobDir, detached: true, stdio: 'ignore' }).unref();
    const end = Date.now() + 40000;
    while (!hwnd && Date.now() < end) {
      await sleep(400);
      hwnd = findPobWindow();
    }
    if (!hwnd) throw new PobError('nao_abriu');
    await sleep(6000); // carrega a árvore e a última build
    fresh = true;
  }
  const pob = new PobController(hwnd, onStep);
  pob.front();
  await sleep(300);

  pob.step('Abrindo a importação de personagem');
  await pob.key('esc'); // fecha um aviso ou menu que tenha ficado aberto
  await pob.key('i', true); // Ctrl+I
  await pob.key('back'); // apaga o "i" que o atalho deixa no campo de código

  pob.step('Pedindo a lista de personagens à GGG');
  let t = respTime(resp);
  await pob.click(...P.start);
  const gotList = await waitResp(resp, t, action === 'list' ? 15 : 5);

  if (action === 'list') {
    const r = readResp(resp);
    if (gotList && r && Array.isArray(r.characters)) {
      pob.finish(fresh);
      return { fresh: true };
    }
    if (fresh) throw new PobError('sem_lista');
    // O PoB2 já estava aberto e com a lista carregada (o Start não aparece): fica a última lista conhecida
    pob.minimize();
    return { fresh: false };
  }

  if (!name) throw new PobError('sem_nome');
  pob.step('Escolhendo a liga "All"');
  await pob.click(...P.league);
  await pob.click(P.league[0], P.leagueBottom + ROW * (allRow - 1) + ROW / 2 + 2);

  pob.step(`Escolhendo ${name}`);
  await pob.click(...P.char);
  await pob.type(name); // filtra a lista pelo nome
  await pob.click(P.char[0], P.charBottom + ROW / 2 + 2);

  for (const [label, pos] of [
    ['Importando árvore e jewels', P.tree],
    ['Importando itens e gemas', P.items],
  ]) {
    pob.step(label);
    t = respTime(resp);
    await pob.click(...pos);
    if (!(await waitResp(resp, t, 3))) {
      await pob.key('enter'); // confirma o aviso "vai substituir a árvore atual"
      if (!(await waitResp(resp, t, 25))) throw new PobError('sem_importacao', label);
    }
    const r = readResp(resp);
    if (!r || !r.character) throw new PobError('sem_importacao', label);
    if (r.character.name !== name) throw new PobError('personagem_errado', r.character.name);
    await sleep(800);
  }

  pob.step('Salvando a build');
  await pob.key('s', true); // Ctrl+S
  await sleep(1500);
  pob.finish(fresh);
  return {};
}

module.exports = { controlPob, findPobWindow, PobError };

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
  const k = koffi.load('kernel32.dll');
  const POINT = koffi.struct('POINT', { x: 'long', y: 'long' });
  const EnumProc = koffi.proto('int __stdcall EnumWindowsProc(intptr_t hwnd, intptr_t param)');
  const MSLL = koffi.struct('MSLLHOOKSTRUCT', { x: 'long', y: 'long', mouseData: 'uint32', flags: 'uint32', time: 'uint32', extra: 'uintptr_t' });
  const KBDLL = koffi.struct('KBDLLHOOKSTRUCT', { vk: 'uint32', scan: 'uint32', flags: 'uint32', time: 'uint32', extra: 'uintptr_t' });
  const HookProc = koffi.proto('intptr_t __stdcall LowLevelHookProc(int code, uintptr_t wParam, void *lParam)');
  W = {
    koffi,
    MSLL,
    KBDLL,
    HookProc,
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
    keybd_event: u.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t f, uintptr_t e)'),
    GetDpiForWindow: u.func('uint32_t __stdcall GetDpiForWindow(intptr_t hwnd)'),
    SetWindowsHookExW: u.func('intptr_t __stdcall SetWindowsHookExW(int id, LowLevelHookProc *fn, intptr_t hmod, uint32_t tid)'),
    UnhookWindowsHookEx: u.func('int __stdcall UnhookWindowsHookEx(intptr_t hhk)'),
    CallNextHookEx: u.func('intptr_t __stdcall CallNextHookEx(intptr_t hhk, int code, uintptr_t w, void *l)'),
    PeekMessageW: u.func('int __stdcall PeekMessageW(_Out_ uint8_t *msg, intptr_t hwnd, uint32_t min, uint32_t max, uint32_t remove)'),
    GetModuleHandleW: k.func('intptr_t __stdcall GetModuleHandleW(const char16_t *name)'),
  };
  // Pixels reais, como o PoB2 (o Electron já é assim; isto vale também para rodar pelo node)
  u.func('int __stdcall SetProcessDpiAwarenessContext(intptr_t ctx)')(-4);
  return W;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wstr = (buf, n) => String.fromCharCode(...buf.slice(0, n));

class PobError extends Error {
  constructor(code, detail = '') {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}

/**
 * Trava o mouse e o teclado de verdade enquanto a automação roda, para um clique ou tecla da pessoa
 * não tirar o foco do PoB2 no meio. Os cliques da automação passam (o Windows marca como "injetados").
 * Esc cancela na hora. Solta sozinho depois de maxMs, e o Windows solta se o app fechar ou travar.
 */
class InputGuard {
  constructor(maxMs = 30000) {
    this.w = win32();
    this.cancelled = false;
    this.blocked = 0;
    this.seen = 0; // eventos que passaram pelos ganchos (para conferir que estão vivos)
    this.hooks = [];
    this.cbs = [];
    const { koffi } = this.w;
    const hmod = this.w.GetModuleHandleW(null);
    const install = (id, fn) => {
      const cb = koffi.register(fn, koffi.pointer(this.w.HookProc));
      const h = this.w.SetWindowsHookExW(id, cb, hmod, 0);
      this.cbs.push(cb);
      if (h) this.hooks.push(h);
      return h;
    };
    const LLMHF_INJECTED = 0x1;
    const LLKHF_INJECTED = 0x10;
    install(14, (code, wp, lp) => {
      // WH_MOUSE_LL
      this.seen++;
      if (code === 0 && !(this.w.koffi.decode(lp, this.w.MSLL).flags & LLMHF_INJECTED)) {
        this.blocked++;
        return 1;
      }
      return this.w.CallNextHookEx(0, code, wp, lp);
    });
    install(13, (code, wp, lp) => {
      // WH_KEYBOARD_LL
      this.seen++;
      if (code === 0) {
        const k = this.w.koffi.decode(lp, this.w.KBDLL);
        if (!(k.flags & LLKHF_INJECTED)) {
          if (k.vk === 0x1b && (wp === 0x100 || wp === 0x104)) this.cancelled = true; // Esc
          this.blocked++;
          return 1;
        }
      }
      return this.w.CallNextHookEx(0, code, wp, lp);
    });
    this.active = this.hooks.length === 2;
    // Os ganchos só são chamados quando a thread olha a fila de mensagens. O Electron já faz isso;
    // no node puro (testes) quem faz é este timer.
    if (!process.versions.electron) {
      const msg = new Uint8Array(64);
      this.pump = setInterval(() => this.w.PeekMessageW(msg, 0, 0, 0, 0), 5);
    }
    this.timer = setTimeout(() => this.release(), maxMs);
    this.timer.unref?.();
  }
  check() {
    if (this.cancelled) throw new PobError('cancelado');
  }
  release() {
    for (const h of this.hooks) this.w.UnhookWindowsHookEx(h);
    this.hooks = [];
    for (const cb of this.cbs) this.w.koffi.unregister(cb);
    this.cbs = [];
    clearInterval(this.pump);
    clearTimeout(this.timer);
  }
}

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

// Esperas de cada clique (ms), medidas no PoB2 0.25; abaixo disso ele às vezes perde o clique
const CLICK = { move: 40, down: 50, after: 140 };

const VK = { back: 0x08, enter: 0x0d, ctrl: 0x11, alt: 0x12, esc: 0x1b, i: 0x49, s: 0x53 };

class PobController {
  constructor(hwnd, onStep, guard) {
    this.w = win32();
    this.h = hwnd;
    this.onStep = onStep;
    this.guard = guard;
    this.scale = (this.w.GetDpiForWindow(hwnd) || 96) / 96;
  }
  step(t) {
    this.guard?.check();
    this.onStep(t);
  }
  async wait(ms) {
    await sleep(ms);
    this.guard?.check();
  }
  async key(name, ctrl = false) {
    const { w, h } = this;
    const lp = (vk, up) => 1 | (w.MapVirtualKeyW(vk, 0) << 16) | (up ? 0xc0000000 : 0);
    if (ctrl) {
      w.PostMessageW(h, 0x100, VK.ctrl, lp(VK.ctrl, false));
      await sleep(40);
    }
    w.PostMessageW(h, 0x100, VK[name], lp(VK[name], false));
    await sleep(30);
    w.PostMessageW(h, 0x101, VK[name], lp(VK[name], true) | 0);
    if (ctrl) {
      await sleep(30);
      w.PostMessageW(h, 0x101, VK.ctrl, lp(VK.ctrl, true) | 0);
    }
    await this.wait(60);
  }
  async type(text) {
    for (const ch of text) {
      this.w.PostMessageW(this.h, 0x102, ch.codePointAt(0), 1);
      await sleep(10);
    }
    await this.wait(80);
  }
  // Traz o PoB2 para a frente e confere. Se outra janela pegou o foco, tenta de novo (com o truque do Alt,
  // que o Windows exige para liberar a troca de janela) antes de desistir.
  async ensureFront() {
    const { w, h } = this;
    for (let i = 0; i < 4; i++) {
      if (w.GetForegroundWindow() === h && !w.IsIconic(h)) return;
      if (w.IsIconic(h)) w.ShowWindow(h, 9);
      if (i > 0) {
        w.keybd_event(VK.alt, 0, 0, 0);
        w.keybd_event(VK.alt, 0, 2, 0);
      }
      w.SetForegroundWindow(h);
      await this.wait(120);
    }
    if (w.GetForegroundWindow() !== h) throw new PobError('sem_foco');
  }
  // O PoB2 lê a posição real do cursor: leva o mouse até o ponto, clica e devolve o mouse para onde estava
  async click(x, y) {
    const { w, h } = this;
    await this.ensureFront();
    const old = {};
    w.GetCursorPos(old);
    const pt = { x: Math.round((x * this.scale) / S0), y: Math.round((y * this.scale) / S0) };
    w.ClientToScreen(h, pt);
    w.SetCursorPos(pt.x, pt.y);
    await sleep(CLICK.move);
    w.mouse_event(2, 0, 0, 0, 0);
    await sleep(CLICK.down);
    w.mouse_event(4, 0, 0, 0, 0);
    await sleep(CLICK.after); // o PoB2 lê o cursor no próximo quadro: só então devolve o mouse
    w.SetCursorPos(old.x, old.y);
    this.guard?.check();
  }
  minimize() {
    this.w.ShowWindow(this.h, 6);
  }
}

function windowTitle(hwnd) {
  const w = win32();
  const buf = new Uint16Array(256);
  return wstr(buf, w.GetWindowTextW(hwnd, buf, 256));
}
// O PoB2 só põe o nome da build no título ("Unnamed build (Carvalhoo, Witch, ...) - Path of Building")
// depois de carregar a árvore e a build: é o sinal de que a tela está pronta.
async function waitPobReady(hwnd, guard, maxMs = 15000) {
  const end = Date.now() + maxMs;
  while (Date.now() < end) {
    if (/ - Path of Building/.test(windowTitle(hwnd))) return true;
    await sleep(150);
    guard?.check();
  }
  return false;
}

// Janela do PoB2 que já está na escolha de personagem (lista baixada por nós nesta sessão dele):
// aí o Start não aparece e não precisa ser apertado.
let selectReadyHwnd = 0;

function respTime(file) {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}
async function waitResp(file, since, seconds, guard) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    await sleep(100);
    guard?.check();
    if (respTime(file) > since) {
      await sleep(120); // termina de gravar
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
 * isSaved(since): opcional, diz se a build foi gravada depois de `since` (para conferir o Ctrl+S).
 * Durante tudo isso mouse e teclado ficam travados (veja InputGuard); Esc cancela.
 */
async function controlPob(opts) {
  const guard = opts.lockInput === false ? null : new InputGuard();
  try {
    return await run(opts, guard);
  } finally {
    guard?.release();
  }
}

async function run({ action, name = '', allRow = 0, pobDir, onStep = () => {}, isSaved = null }, guard) {
  const exe = path.join(pobDir, 'Path of Building-PoE2.exe');
  const resp = path.join(pobDir, 'poe_api_response.json');
  if (!fs.existsSync(exe)) throw new PobError('sem_pob', exe);

  let hwnd = findPobWindow();
  // Lista com o PoB2 já na escolha de personagem: ele não busca de novo, então fecha (estava salvo) e reabre
  if (action === 'list' && hwnd && hwnd === selectReadyHwnd) {
    onStep('Reabrindo o PoB2 para buscar a lista de novo');
    win32().PostMessageW(hwnd, 0x10, 0, 0);
    for (let i = 0; i < 50 && findPobWindow(); i++) await sleep(100);
    if (findPobWindow()) throw new PobError('nao_fechou');
    hwnd = 0;
  }
  let fresh = false;
  if (!hwnd) {
    onStep('Abrindo o Path of Building 2');
    spawn(exe, [], { cwd: pobDir, detached: true, stdio: 'ignore' }).unref();
    const end = Date.now() + 40000;
    while (!hwnd && Date.now() < end) {
      await sleep(150);
      guard?.check();
      hwnd = findPobWindow();
    }
    if (!hwnd) throw new PobError('nao_abriu');
    if (!(await waitPobReady(hwnd, guard))) throw new PobError('nao_abriu');
    await sleep(300);
    fresh = true;
    selectReadyHwnd = 0;
  }
  const pob = new PobController(hwnd, onStep, guard);
  await pob.ensureFront();

  pob.step('Abrindo a importação de personagem');
  await pob.key('esc'); // fecha um aviso ou menu que tenha ficado aberto
  await pob.key('i', true); // Ctrl+I
  await pob.key('back'); // apaga o "i" que o atalho deixa no campo de código

  let t;
  if (hwnd !== selectReadyHwnd) {
    pob.step('Pedindo a lista de personagens à GGG');
    let r = null;
    // Se a pessoa abriu o PoB2 e ele já estava na escolha de personagem, o Start não existe: espera pouco
    const tries = fresh || action === 'list' ? [8, 10] : [2];
    for (const seconds of tries) {
      t = respTime(resp);
      await pob.click(...P.start);
      if (await waitResp(resp, t, seconds, guard)) {
        r = readResp(resp);
        break;
      }
    }
    if (r && Array.isArray(r.characters)) selectReadyHwnd = hwnd;
    if (action === 'list') {
      pob.minimize();
      if (r && Array.isArray(r.characters)) return { fresh: true };
      if (fresh) throw new PobError('sem_lista');
      return { fresh: false }; // já estava na escolha de personagem: fica a última lista conhecida
    }
  }

  if (!name) throw new PobError('sem_nome');
  const selectCharacter = async () => {
    pob.step(`Escolhendo ${name}`);
    await pob.click(...P.league);
    await pob.click(P.league[0], P.leagueBottom + ROW * (allRow - 1) + ROW / 2 + 2); // liga "All"
    await pob.click(...P.char);
    await pob.type(name); // filtra a lista pelo nome
    await pob.click(P.char[0], P.charBottom + ROW / 2 + 2);
  };
  // Clica em importar e espera a resposta; se o clique se perdeu, clica de novo uma vez
  const importPart = async (label, pos, confirm) => {
    pob.step(label);
    for (const seconds of [8, 25]) {
      t = respTime(resp);
      await pob.click(...pos);
      // A árvore pede confirmação ("vai substituir a árvore atual"): Enter confirma. Sem aviso, não faz nada.
      if (confirm) await pob.key('enter');
      if (await waitResp(resp, t, seconds, guard)) {
        const r = readResp(resp);
        if (!r || !r.character) throw new PobError('sem_importacao', label);
        return r.character.name;
      }
      pob.step(`${label} (tentando de novo)`);
    }
    throw new PobError('sem_importacao', label);
  };

  await selectCharacter();
  let got = await importPart('Importando árvore e jewels', P.tree, true);
  if (got !== name) {
    // Escolheu o personagem errado (clique fora do lugar): escolhe de novo antes de salvar qualquer coisa
    await selectCharacter();
    got = await importPart('Importando árvore e jewels', P.tree, true);
    if (got !== name) throw new PobError('personagem_errado', got);
  }
  await pob.wait(250); // o PoB2 monta a build com a resposta
  got = await importPart('Importando itens e gemas', P.items, false);
  if (got !== name) throw new PobError('personagem_errado', got);
  await pob.wait(250);

  pob.step('Salvando a build');
  for (let i = 0; i < 2; i++) {
    const since = Date.now() - 500;
    await pob.key('s', true); // Ctrl+S
    if (!isSaved) break;
    let ok = false;
    for (let j = 0; j < 15 && !ok; j++) {
      await sleep(100);
      ok = isSaved(since);
    }
    if (ok) break;
    if (i === 1) throw new PobError('sem_salvar');
  }
  pob.minimize(); // fica aberto em segundo plano: a próxima importação não precisa abrir de novo
  return {};
}

module.exports = { controlPob, findPobWindow, PobError, InputGuard };

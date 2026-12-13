'use strict';
const $ = (id) => document.getElementById(id);
const api = window.overlay;

const messages = $('messages');
const input = $('input');
let current = null; // bolha da resposta em andamento
let currentText = '';
let sending = false;

// Ícones SVG de linha (sem emojis). Os paths são fixos, nada vem de entrada do usuário.
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  sword: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6M16 16l4 4M19 21l2-2"/>',
};
function icon(name, cls = 'icon sm') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.innerHTML = ICONS[name];
  return svg;
}

// Markdown mínimo e seguro: escapa HTML e trata **negrito** e `código`
function render(text) {
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/^#{1,4} (.*)$/gm, '<strong>$1</strong>');
}

function add(kind, text) {
  const el = document.createElement('div');
  el.className = 'msg ' + kind;
  if (kind === 'bot') el.innerHTML = render(text);
  else el.textContent = text;
  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
  return el;
}

function setSending(v) {
  sending = v;
  $('btn-send').disabled = v;
  $('btn-send').textContent = v ? '…' : 'Enviar';
}

async function sendText(text) {
  text = text.trim();
  if (!text || sending) return;
  add('user', text);
  input.value = '';
  $('pending').classList.add('hidden');
  current = add('bot', '');
  currentText = '';
  setSending(true);
  const res = await api.send(text);
  if (!res.ok && current && !currentText) current.remove();
  setSending(false);
}

api.onDelta((d) => {
  if (!current) current = add('bot', '');
  currentText += d;
  current.innerHTML = render(currentText);
  messages.scrollTop = messages.scrollHeight;
});
const TOOL_LABEL = {
  notaveis_proximos: 'olhando notáveis próximos na árvore',
  buscar_passivas: 'procurando na árvore',
  caminho_ate_no: 'calculando caminho na árvore',
  detalhes_dos_nos: 'lendo detalhes dos nós',
};
api.onTool(({ name, input }) => {
  const extra = input && (input.filtro || input.consulta) ? ` (“${input.filtro || input.consulta}”)` : '';
  const t = document.createElement('div');
  t.className = 'tool';
  t.append(icon('search'), ' ' + (TOOL_LABEL[name] || name) + extra + '…');
  (current || messages).appendChild(t);
  // nova bolha para o texto depois da ferramenta
  current = null;
  currentText = '';
});
api.onDone(() => {
  current = null;
});
api.onError((msg) => {
  add('err', msg);
  current = null;
  setSending(false);
});

function showChar(info) {
  const parts = [`${info.className}${info.ascendancy ? ' / ' + info.ascendancy : ''}`, `nível ${info.level}`];
  if (info.life) parts.push(`vida ${Math.round(info.life)}`);
  if (info.es) parts.push(`ES ${Math.round(info.es)}`);
  if (info.dps) parts.push(`DPS ${Math.round(info.dps).toLocaleString('pt-BR')}`);
  parts.push(`${info.nodes} passivas`);
  $('char-info').replaceChildren(icon('sword', 'icon'), document.createTextNode(parts.join(' · ')));
}
api.onBuild((info) => {
  showChar(info);
  $('clip-hint').classList.add('hidden');
});
api.onStatus((s) => {
  if (s.kind === 'screenshot') {
    const p = $('pending');
    p.innerHTML = '';
    const img = document.createElement('img');
    img.src = s.dataUrl;
    const span = document.createElement('span');
    span.textContent = 'Print anexado: vai junto com a próxima mensagem.';
    p.append(img, span);
    p.classList.remove('hidden');
    if (!input.value) input.value = 'Leia este print do meu personagem e me diga o que melhorar.';
    input.focus();
  }
});
api.onShown(({ clipboardBuild }) => {
  $('clip-hint').classList.toggle('hidden', !clipboardBuild);
  input.focus();
});

async function loadBuild(promise) {
  $('btn-load').disabled = true;
  const res = await promise;
  $('btn-load').disabled = false;
  if (res.ok) {
    $('build-input').value = '';
    add('sys', 'Personagem carregado. Ele vai junto com a próxima mensagem.');
  } else add('err', res.error);
}
// Campo vazio: tenta a área de transferência (o código do PoB2 costuma estar copiado)
$('btn-load').onclick = () => {
  const text = $('build-input').value.trim();
  loadBuild(text ? api.loadBuild(text) : api.loadFromClipboard());
};
$('build-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('btn-load').click();
});
$('btn-clip').onclick = (e) => {
  e.preventDefault();
  loadBuild(api.loadFromClipboard());
};

$('composer').addEventListener('submit', (e) => {
  e.preventDefault();
  sendText(input.value);
});
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendText(input.value);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') api.hide();
});
document.querySelectorAll('.quick button').forEach((b) => (b.onclick = () => sendText(b.dataset.q)));

$('btn-hide').onclick = () => api.hide();
$('btn-quit').onclick = () => api.quit();
$('btn-new').onclick = async () => {
  await api.reset();
  messages.innerHTML = '';
  add('sys', 'Nova conversa.');
};
$('btn-shot').onclick = async () => {
  const r = await api.screenshot();
  if (!r.ok) add('err', r.error);
};

async function refreshSettings() {
  const s = await api.getSettings();
  $('set-model').value = s.model;
  $('set-effort').value = s.effort;
  $('key-state').textContent = s.hasKey
    ? 'Chave salva (criptografada pelo Windows).'
    : s.keyRef
      ? `Chave lida do 1Password: ${s.keyRef}` + (s.keySource === 'erro' ? ' (falhou: confira o 1Password)' : '')
      : 'Sem chave: cole a chave ou uma referência op:// do 1Password. Sem nada, o app usa ANTHROPIC_API_KEY ou o `ant auth login`.';
  s.hasKey = s.hasKey || !!s.keyRef;
  return s;
}
$('btn-settings').onclick = () => {
  $('settings').classList.toggle('hidden');
  refreshSettings();
};
$('btn-save').onclick = async () => {
  const key = $('set-key').value;
  const r = await api.setSettings({ apiKey: key ? key : undefined, model: $('set-model').value, effort: $('set-effort').value });
  $('set-key').value = '';
  if (!r.ok) return add('err', r.error);
  await refreshSettings();
  $('settings').classList.add('hidden');
  add('sys', 'Configurações salvas.');
};
$('btn-clear-key').onclick = async () => {
  await api.setSettings({ apiKey: '' });
  refreshSettings();
};

api.onHotkeys(({ toggle, screenshot }) => {
  const parts = [];
  if (toggle) parts.push(`${toggle} mostra/esconde`);
  if (screenshot) parts.push(`${screenshot} tira print da tela do personagem`);
  parts.push('Esc esconde');
  add('sys', parts.join(' · ') + '.\nNo PoE2 use Opções › Gráficos › Modo de exibição: Tela cheia em janela.');
  if (screenshot) $('btn-shot').title = `Print da tela (${screenshot})`;
  if (toggle) $('btn-hide').title = `Esconder (Esc ou ${toggle})`;
});

(async () => {
  const s = await refreshSettings();
  if (!s.hasKey) $('settings').classList.remove('hidden');
})();

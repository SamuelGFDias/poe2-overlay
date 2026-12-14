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
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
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
const render = window.renderMarkdown; // src/renderer/markdown.js

// ---------- rolagem ----------
// Só acompanha o texto novo se você já estiver no fim. Rolou para cima? Fica onde está,
// e a seta leva de volta para o fim.
let stickToBottom = true;
const NEAR_BOTTOM = 40;
const atBottom = () => messages.scrollHeight - messages.scrollTop - messages.clientHeight <= NEAR_BOTTOM;
function scrollToEnd(force = false) {
  if (force) stickToBottom = true;
  if (stickToBottom) messages.scrollTop = messages.scrollHeight;
  updateBottomButton();
}
function updateBottomButton() {
  $('btn-bottom').classList.toggle('hidden', atBottom());
}
messages.addEventListener('scroll', () => {
  stickToBottom = atBottom();
  updateBottomButton();
});
$('btn-bottom').onclick = () => {
  scrollToEnd(true);
  input.focus();
};

// ---------- copiar ----------
// Cada resposta tem "Copiar" (o texto inteiro, como o Claude escreveu) e cada bloco de código/prompt tem o seu
// (só o que está dentro do bloco). A cópia passa pelo processo principal (área de transferência do Electron).
function copyButton(label, getText, cls) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'copy ' + cls;
  b.title = label;
  b.append(icon('copy'), ' Copiar');
  b.onclick = (e) => {
    e.stopPropagation();
    api.copyText(getText());
    b.replaceChildren(icon('check'), ' Copiado');
    clearTimeout(b._t);
    b._t = setTimeout(() => b.replaceChildren(icon('copy'), ' Copiar'), 1500);
  };
  return b;
}
function renderBot(el, text) {
  el.innerHTML = render(text);
  el._raw = text;
  for (const pre of el.querySelectorAll('pre')) {
    const code = pre.querySelector('code') || pre;
    pre.appendChild(copyButton('Copiar só este bloco', () => code.textContent, 'copy-block'));
  }
  if (text && text.trim()) {
    const bar = document.createElement('div');
    bar.className = 'msg-actions';
    bar.appendChild(copyButton('Copiar a resposta inteira', () => el._raw, 'copy-msg'));
    el.appendChild(bar);
  }
}

function add(kind, text, images) {
  const el = document.createElement('div');
  el.className = 'msg ' + kind;
  if (kind === 'bot') renderBot(el, text);
  else el.textContent = text;
  if (images && images.length) addShots(el, images);
  messages.appendChild(el);
  scrollToEnd(kind === 'user');
  return el;
}

// Miniaturas das imagens que foram junto com a mensagem; clique amplia
function addShots(el, images) {
  const box = document.createElement('div');
  box.className = 'shots';
  images.forEach((src, i) => {
    const img = document.createElement('img');
    img.src = src;
    img.alt = `Imagem ${i + 1} enviada`;
    img.title = 'Clique para ampliar';
    img.onclick = () => openLightbox(src);
    box.appendChild(img);
  });
  el.prepend(box);
}
function openLightbox(src) {
  $('lightbox-img').src = src;
  $('lightbox').classList.remove('hidden');
}
function closeLightbox() {
  $('lightbox').classList.add('hidden');
  $('lightbox-img').removeAttribute('src');
}
$('lightbox').onclick = closeLightbox;

function setSending(v) {
  sending = v;
  const b = $('btn-send');
  b.classList.toggle('queue', v);
  b.title = v ? 'Pôr na fila (vai quando a resposta terminar)' : 'Enviar';
}

// ---------- fila de mensagens ----------
// Enquanto ele responde, o que você mandar espera aqui e é enviado assim que a resposta termina.
const queue = [];
function renderQueue() {
  const box = $('queue');
  box.replaceChildren();
  queue.forEach((text, i) => {
    const row = document.createElement('div');
    row.className = 'queued';
    const label = document.createElement('span');
    label.textContent = `Na fila ${i + 1}: ${text}`;
    const rm = document.createElement('button');
    rm.title = 'Tirar da fila';
    rm.setAttribute('aria-label', 'Tirar da fila');
    const svg = icon('search');
    svg.innerHTML = '<path d="M18 6 6 18M6 6l12 12"/>';
    rm.appendChild(svg);
    rm.onclick = () => {
      queue.splice(i, 1);
      renderQueue();
    };
    row.append(label, rm);
    box.appendChild(row);
  });
  box.classList.toggle('hidden', !queue.length);
}
function clearQueue() {
  queue.length = 0;
  renderQueue();
}

async function sendText(text) {
  text = text.trim();
  // Sem texto, só vale se houver print anexado: ele vai sozinho
  const hasShots = !$('pending').classList.contains('hidden');
  if (!text && (!hasShots || sending)) return;
  if (sending) {
    queue.push(text);
    input.value = '';
    fitInput();
    renderQueue();
    return;
  }
  const shots = hasShots ? await api.pendingImages() : [];
  add('user', text, shots);
  input.value = '';
  fitInput();
  $('pending').classList.add('hidden');
  current = null;
  toolGroup = null; // a bolha da resposta aparece com o primeiro texto; até lá, a linha de status mostra o que está acontecendo
  currentText = '';
  setStatus('Enviando');
  setSending(true);
  const res = await api.send(text);
  setStatus(null);
  if (!res.ok && current && !currentText) current.remove();
  setSending(false);
  if (!res.ok && queue.length) {
    add('sys', 'A fila parou por causa do erro acima. Remova ou mande de novo quando quiser.');
    return;
  }
  if (queue.length) {
    const next = queue.shift();
    renderQueue();
    sendText(next);
  }
}

api.onDelta((d) => {
  currentText += d;
  // só espaço/quebra de linha antes de uma ferramenta não vira bolha (senão sobra uma caixa vazia com "Copiar")
  if (!currentText.trim()) return;
  if (!current) {
    current = add('bot', '');
    toolGroup = null; // texto novo encerra o grupo de consultas
  }
  renderBot(current, currentText);
  scrollToEnd();
});
const TOOL_LABEL = {
  notaveis_proximos: 'olhando notáveis próximos na árvore',
  buscar_passivas: 'procurando na árvore',
  caminho_ate_no: 'calculando caminho na árvore',
  detalhes_dos_nos: 'lendo detalhes dos nós',
  lembrar_preferencia: 'guardando na memória',
  esquecer_preferencia: 'apagando da memória',
  salvar_skill: 'salvando skill de build',
  usar_skill: 'trocando a skill ativa',
  ler_skill: 'lendo a skill',
  excluir_skill: 'preparando a exclusão da skill',
  listar_planos: 'procurando os seus planos',
  ler_plano: 'lendo o plano',
  excluir_plano: 'preparando a exclusão do plano',
  definir_nivel: 'guardando o seu nível de experiência',
  traduzir_nomes: 'traduzindo nomes',
  ler_guia: 'lendo a skill do overlay',
  dados_filtro: 'consultando nomes para o filtro',
  listar_filtros: 'procurando os seus filtros',
  ler_filtro: 'lendo o filtro',
  propor_filtro: 'preparando o filtro',
  propor_plano_arvore: 'montando o plano da árvore',
};
const KB_TOOLS = ['lembrar_preferencia', 'esquecer_preferencia', 'salvar_skill', 'usar_skill', 'definir_nivel', 'excluir_skill'];
// Consultas seguidas (sem texto entre elas) ficam num grupo só: uma linha de resumo, com a lista ao clicar.
let toolGroup = null;
function renderToolGroup(g) {
  const counts = new Map();
  for (const c of g._calls) counts.set(c.label, (counts.get(c.label) || 0) + 1);
  const parts = [...counts].map(([label, k]) => (k > 1 ? `${label} (${k}×)` : label));
  const only = g._calls.length === 1 && g._calls[0].detail ? ` (“${g._calls[0].detail}”)` : '';
  g._summary.replaceChildren(icon('search'), ' ' + parts.join(' · ') + only + (g._calls.length > 1 ? '' : '…'));
  g._list.replaceChildren(
    ...g._calls.map((c) => {
      const li = document.createElement('li');
      li.textContent = c.detail ? `${c.label}: ${c.detail}` : c.label;
      return li;
    })
  );
  g.classList.toggle('single', g._calls.length === 1);
}
api.onTool(({ name, detail }) => {
  if (KB_TOOLS.includes(name)) kbDirty = true;
  if (!toolGroup) {
    toolGroup = document.createElement('details');
    toolGroup.className = 'tool';
    toolGroup._summary = document.createElement('summary');
    toolGroup._list = document.createElement('ul');
    toolGroup._calls = [];
    toolGroup.append(toolGroup._summary, toolGroup._list);
    (current || messages).appendChild(toolGroup);
  }
  toolGroup._calls.push({ label: TOOL_LABEL[name] || name, detail: detail || '' });
  renderToolGroup(toolGroup);
  scrollToEnd();
  // nova bolha para o texto depois da ferramenta
  current = null;
  currentText = '';
});
// ---------- propostas de filtro / plano (só gravam com o seu clique) ----------
api.onProposal((p) => {
  const card = document.createElement('div');
  card.className = 'proposal';
  const title = document.createElement('div');
  title.className = 'proposal-title';
  const what = { filter: 'Filtro de loot', build: 'Plano do Planejador de Arquétipo', skill: 'Skill de build' }[p.kind] || 'Arquivo';
  const remove = p.action === 'delete';
  title.textContent = `${what}: ${p.name} (${remove ? 'excluir' : p.exists ? 'alterar' : 'novo'})`;
  if (remove) card.classList.add('remove');
  card.appendChild(title);
  if (p.summary) {
    const s = document.createElement('div');
    s.textContent = p.summary;
    card.appendChild(s);
  }
  const info = document.createElement('div');
  info.className = 'hint';
  const n = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;
  info.textContent = [
    p.detail,
    p.diff && `${n(p.diff.added, 'linha nova ou mudada', 'linhas novas ou mudadas')}, ${n(p.diff.removed, 'removida', 'removidas')}`,
    remove && (p.kind === 'skill' ? 'Só é excluída se você clicar em Excluir.' : 'Só é excluído se você clicar em Excluir; uma cópia fica guardada.'),
  ]
    .filter(Boolean)
    .join(' · ');
  card.appendChild(info);
  if (p.diff && p.diff.text) {
    const det = document.createElement('details');
    const sum = document.createElement('summary');
    sum.textContent = 'Ver mudanças';
    // Diff com cara de código: fundo escuro, linha tirada em vermelho e linha nova em verde
    const pre = document.createElement('pre');
    pre.className = 'diff';
    for (const line of p.diff.text.split('\n')) {
      const span = document.createElement('span');
      span.className = line.startsWith('+ ') ? 'add' : line.startsWith('- ') ? 'del' : 'note';
      span.textContent = line;
      pre.appendChild(span);
    }
    det.append(sum, pre);
    card.appendChild(det);
  }
  const row = document.createElement('div');
  row.className = 'row';
  const ok = document.createElement('button');
  ok.textContent = remove ? 'Excluir' : 'Aplicar';
  if (remove) ok.className = 'danger';
  const no = document.createElement('button');
  no.className = 'ghost';
  no.textContent = 'Descartar';
  const status = document.createElement('div');
  status.className = 'hint';
  // Depois de decidir, os botões somem (só fica o resultado e, se gravou, "Abrir pasta")
  const done = (text) => {
    ok.remove();
    no.remove();
    card.classList.add('decided');
    status.textContent = text;
  };
  ok.onclick = async () => {
    ok.disabled = no.disabled = true;
    const r = await api.applyProposal(p.id);
    if (!r.ok) {
      // não gravou: mantém os botões para tentar de novo ou descartar
      ok.disabled = no.disabled = false;
      status.textContent = 'Não gravou: ' + r.error;
      return;
    }
    if (r.kind === 'skill') {
      refreshKnowledge();
      return done(r.action === 'delete' ? 'Skill excluída.' : 'Skill alterada.');
    }
    if (r.action === 'delete') return done('Excluído. Uma cópia ficou guardada nas cópias do overlay.');
    const tip = r.kind === 'filter' ? ' No jogo: Opções › Jogo › Loot Filter › Reload.' : ' No jogo: abra o planejador e escolha o plano na lista.';
    done(`Gravado.${r.backup ? ' A versão anterior ficou guardada nas cópias do overlay.' : ''}${tip}`);
    const open = document.createElement('button');
    open.className = 'ghost';
    open.textContent = 'Abrir pasta';
    open.onclick = () => api.openGameFolder(r.kind);
    row.appendChild(open);
  };
  no.onclick = async () => {
    await api.discardProposal(p.id);
    done(remove ? 'Cancelado. Nada foi excluído.' : 'Descartado. Nada foi gravado.');
  };
  row.append(ok, no);
  card.append(row, status);
  messages.appendChild(card);
  current = null;
  toolGroup = null; // o texto seguinte vem numa bolha nova, depois do cartão
  currentText = '';
  scrollToEnd();
});

function setStatus(text) {
  $('status').classList.toggle('hidden', !text);
  $('status-text').textContent = text ? text.replace(/[.…]+$/, '') + '…' : '';
}
api.onChatStatus((t) => setStatus(t));
api.onDone(() => {
  setStatus(null);
  current = null;
  toolGroup = null;
  if (kbDirty) refreshKnowledge();
});
api.onError((msg) => {
  setStatus(null);
  add('err', msg);
  current = null;
  toolGroup = null;
  setSending(false);
});

// Resistência abaixo disso aparece em vermelho (o limite padrão é 75%)
const RES_LOW = 30;
const RES_INFO = [
  ['fire', 'Fogo', '#e0785f'],
  ['cold', 'Frio', '#6fb3e0'],
  ['lightning', 'Elétrica', '#e8cf5a'],
  ['chaos', 'Caos', '#b07ad8'],
];
let charName = null;
let charList = []; // personagens da conta, para marcar o carregado
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
let lastInfo = null;
function showChar(info) {
  lastInfo = info;
  const cls = `${info.className}${info.ascendancy ? ' · ' + info.ascendancy : ''}`;
  // O PoB2 chama de "Unnamed build" a build sem nome: aí vale o nome do personagem importado
  if (info.name && !/^Unnamed build$/i.test(info.name)) charName = info.name;
  const name = charName || info.className;
  if (charList.length) renderCharacters(charList);
  const res = info.resists || null;
  const weak = res ? RES_INFO.slice(0, 3).filter(([k]) => res[k] < RES_LOW).sort((a, b) => res[a[0]] - res[b[0]])[0] : null;
  // faixa do chat: nome, nível e o ponto mais fraco
  const strip = $('char-info');
  strip.replaceChildren(el('b', '', name), document.createTextNode(` ${info.className} ${info.level}`));
  if (weak) strip.append(el('span', 'weak', ` · ${weak[1].toLowerCase()} ${res[weak[0]]}%`));
  strip.title = `${name} · ${cls} · nível ${info.level}`;
  // aba Personagem
  $('char-hero').classList.remove('empty');
  $('hero-avatar').textContent = (info.className || '?')[0];
  $('hero-name').textContent = name;
  $('hero-sub').textContent = `${cls} · nível ${info.level}`;
  const stats = [
    [info.life, 'Vida'],
    [info.es, 'ES'],
    [info.dps, 'DPS'],
    [info.nodes, 'Passivas'],
  ];
  $('hero-stats').replaceChildren(
    ...stats.map(([v, k]) => {
      const d = el('div', 'stat');
      d.append(el('div', 'v', v ? Math.round(v).toLocaleString('pt-BR') : '–'), el('div', 'k', k));
      return d;
    })
  );
  const box = $('hero-res');
  box.replaceChildren();
  if (res) {
    for (const [k, label, color] of RES_INFO) {
      const v = Math.round(res[k] || 0);
      const row = el('div', 'rb');
      const bar = el('span', 'bar');
      const fill = el('i');
      fill.style.width = `${Math.max(0, Math.min(100, (v / 75) * 100))}%`;
      fill.style.background = color;
      bar.appendChild(fill);
      row.append(el('span', 'l', label), bar, el('span', 'v' + (v < RES_LOW && k !== 'chaos' ? ' low' : ''), `${v}%`));
      box.appendChild(row);
    }
  }
}
api.onBuild((info) => {
  showChar(info);
  $('clip-hint').classList.add('hidden');
});
api.onStatus((s) => {
  if (s.kind === 'tip') add('sys', s.text);
  if (s.kind === 'pob') add('sys', `Build atualizada pelo Path of Building 2 (${s.name}). Ela vai junto com a próxima mensagem.`);
  if (s.kind === 'screenshot') {
    showView('chat');
    showPending(s.items);
    input.focus();
  }
});

// Prints anexados à próxima mensagem: cada um com botão de remover
const X_ICON = '<path d="M18 6 6 18M6 6l12 12"/>';
function showPending(items) {
  const p = $('pending');
  p.replaceChildren();
  if (!items || !items.length) {
    p.classList.add('hidden');
    return;
  }
  items.forEach((thumb, i) => {
    const box = document.createElement('div');
    box.className = 'thumb';
    const img = document.createElement('img');
    img.src = thumb;
    img.alt = `Print ${i + 1}`;
    const rm = document.createElement('button');
    rm.title = 'Remover este print';
    rm.setAttribute('aria-label', 'Remover este print');
    const svg = icon('search');
    svg.innerHTML = X_ICON;
    rm.appendChild(svg);
    rm.onclick = () => removePending(i);
    box.append(img, rm);
    p.appendChild(box);
  });
  const info = document.createElement('span');
  info.textContent = items.length === 1 ? 'Print anexado: vai junto com a próxima mensagem.' : `${items.length} prints anexados: vão juntos com a próxima mensagem.`;
  p.appendChild(info);
  if (items.length > 1) {
    const all = document.createElement('button');
    all.className = 'ghost';
    all.textContent = 'Remover todos';
    all.onclick = () => removePending('all');
    p.appendChild(all);
  }
  p.classList.remove('hidden');
}
async function removePending(index) {
  const r = await api.removeScreenshot(index);
  if (!r.ok) add('err', r.error);
  showPending(r.items);
}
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
    showView('chat');
    add('sys', 'Personagem carregado. Ele vai junto com a próxima mensagem.');
  } else {
    showView('chat');
    add('err', res.error);
  }
}
// Campo vazio: tenta a área de transferência (o código do PoB2 costuma estar copiado)
$('btn-load').onclick = () => {
  const text = $('build-input').value.trim();
  loadBuild(text ? api.loadBuild(text) : api.loadFromClipboard());
};
$('build-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('btn-load').click();
});
$('btn-pob').onclick = () => loadBuild(api.loadFromPob());

// ---------- personagens da conta, importados pelo PoB2 ----------
let pobWorking = false;
// O destaque e o "Atualizar" vão para o personagem carregado no overlay; o último jogado é só informação
const isLoaded = (c) => !!charName && c.name.toLowerCase() === charName.toLowerCase();
function renderCharacters(list) {
  charList = list;
  const ul = $('chars-list');
  ul.replaceChildren();
  if (!list.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Nenhum personagem ainda. Clique em "Atualizar lista": o PoB2 busca os seus personagens na GGG.';
    ul.appendChild(li);
    return;
  }
  for (const c of list) {
    const li = document.createElement('li');
    const loaded = isLoaded(c);
    if (loaded) li.classList.add('active');
    const txt = document.createElement('span');
    txt.className = 'txt';
    txt.textContent = c.name;
    const small = document.createElement('small');
    // A lista é uma cópia salva da GGG e fica velha; o personagem carregado tem o nível mais novo
    const lvl = loaded && lastInfo && Number(lastInfo.level) > Number(c.level) ? lastInfo.level : c.level;
    small.textContent = `${c.className} nível ${lvl} ·${c.league}${c.current ? ' · último jogado' : ''}`;
    txt.appendChild(small);
    const btn = document.createElement('button');
    btn.textContent = loaded ? 'Atualizar' : 'Importar';
    if (!loaded) btn.className = 'primary';
    btn.onclick = () => importCharacter(c.name);
    li.append(txt, btn);
    ul.appendChild(li);
  }
}
function setPobWorking(v) {
  pobWorking = v;
  for (const b of document.querySelectorAll('#chars-list button, #btn-chars-refresh')) b.disabled = v;
}
async function refreshCharacters() {
  if (pobWorking) return;
  setPobWorking(true);
  const r = await api.pobCharacters(true);
  setPobWorking(false);
  if (r.ok) {
    renderCharacters(r.characters);
    if (r.note) add('sys', r.note);
  } else add('err', r.error);
}
async function importCharacter(name) {
  if (pobWorking) return;
  setPobWorking(true);
  const r = await api.pobImport(name);
  setPobWorking(false);
  if (r.ok) {
    charName = name;
    if (lastInfo) showChar(lastInfo);
    else renderCharacters(charList);
    showView('chat');
    add('sys', `${name} importado pelo PoB2 e carregado. Ele vai junto com a próxima mensagem.`);
  } else add('err', r.error);
}
async function loadCharacterList() {
  const r = await api.pobCharacters(false);
  renderCharacters(r.ok ? r.characters : []);
}
$('btn-chars-refresh').onclick = refreshCharacters;
api.onPobStep((text) => {
  if (!sending) setStatus(text);
});
// Quanto levou cada passo do PoB2 (para saber se a demora é dele ou do overlay)
const secs = (ms) => (ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s';
api.onPobTiming(({ ok, total, steps }) => {
  if (!steps || !steps.length) return;
  const g = { calls: steps.map((s) => ({ label: s.label, detail: secs(s.ms) })) };
  const d = document.createElement('details');
  d.className = 'tool';
  const sum = document.createElement('summary');
  sum.textContent = `PoB2 ${ok ? 'levou' : 'parou depois de'} ${secs(total)} · ver tempo de cada passo`;
  const ul = document.createElement('ul');
  for (const c of g.calls) {
    const li = document.createElement('li');
    li.textContent = `${c.label}: ${c.detail}`;
    ul.appendChild(li);
  }
  d.append(sum, ul);
  $('messages').appendChild(d);
  scrollToEnd();
});
$('btn-clip').onclick = (e) => {
  e.preventDefault();
  loadBuild(api.loadFromClipboard());
};

function fitInput() {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight + 2, 140) + 'px';
  input.style.overflowY = input.scrollHeight > 140 ? 'auto' : 'hidden';
}
input.addEventListener('input', fitInput);
// Imagens anexadas: Ctrl+V (ex.: recorte do Win+Shift+S), botão + ou arrastar para o chat. Vão como print.
async function attachImages(files) {
  const imgs = [...files].filter((f) => f && f.type.startsWith('image/'));
  if (!imgs.length) return add('err', 'Isso não é uma imagem. Use PNG, JPG, WEBP, GIF ou BMP.');
  let r = null;
  for (const f of imgs) {
    r = await api.pasteImage(new Uint8Array(await f.arrayBuffer()));
    if (!r.ok) {
      add('err', r.error);
      break;
    }
  }
  showView('chat');
  if (r && r.items) showPending(r.items);
  input.focus();
}
document.addEventListener('paste', (e) => {
  const files = [...(e.clipboardData ? e.clipboardData.items : [])]
    .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
    .map((it) => it.getAsFile());
  if (!files.length) return; // texto: cola normal
  e.preventDefault();
  attachImages(files);
});
$('btn-attach').onclick = () => $('file-input').click();
$('file-input').onchange = (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (files.length) attachImages(files);
};
// Arrastar arquivo para a janela: mostra a área de soltar e anexa
let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
document.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  if (dragDepth++ === 0) {
    showView('chat');
    $('drop-hint').classList.remove('hidden');
  }
});
document.addEventListener('dragover', (e) => {
  if (hasFiles(e)) e.preventDefault();
});
document.addEventListener('dragleave', (e) => {
  if (!hasFiles(e)) return;
  if (--dragDepth <= 0) {
    dragDepth = 0;
    $('drop-hint').classList.add('hidden');
  }
});
document.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault(); // não deixa a janela abrir o arquivo no lugar do overlay
  dragDepth = 0;
  $('drop-hint').classList.add('hidden');
  attachImages(e.dataTransfer.files);
});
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
  if (e.key !== 'Escape') return;
  // com uma imagem ampliada, Esc fecha só ela
  if (!$('lightbox').classList.contains('hidden')) return closeLightbox();
  api.hide();
});
// Atalhos só preenchem a caixa com o texto padrão (trocando o de outro atalho); o jogador ajusta e envia
document.querySelectorAll('.quick button').forEach(
  (b) =>
    (b.onclick = () => {
      input.value = b.dataset.q;
      fitInput();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    })
);

$('btn-quit').onclick = () => api.quit();
$('btn-new').onclick = async () => {
  await api.reset();
  messages.innerHTML = '';
  showPending([]);
  clearQueue();
  stickToBottom = true;
  updateBottomButton();
  showView('chat');
  add('sys', 'Nova conversa.');
};

// ---------- histórico de conversas ----------
function showHistory({ items, current }) {
  const list = $('history-list');
  list.replaceChildren();
  for (const c of items) {
    const when = new Date(c.updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const sub = [when, `${c.messages} mensagens`, c.character].filter(Boolean).join(' · ');
    const isCurrent = c.id === current;
    list.appendChild(
      kbItem(c.title + (isCurrent ? ' (atual)' : ''), sub, [
        ['Abrir', () => openConversation(c.id)],
        ['Apagar', async () => {
          if (!confirm(`Apagar a conversa "${c.title}"?`)) return;
          const r = await api.removeConversation(c.id);
          if (!r.ok) return add('err', r.error);
          if (isCurrent) {
            messages.innerHTML = '';
            add('sys', 'Conversa apagada. Nova conversa.');
          }
          showHistory(r);
        }],
      ], isCurrent)
    );
  }
  if (!items.length) list.appendChild(emptyItem('Nenhuma conversa salva ainda. Elas aparecem aqui depois da primeira resposta.'));
}
async function openConversation(id) {
  if (sending) return add('err', 'Espere a resposta atual terminar.');
  const r = await api.openConversation(id);
  if (!r.ok) return add('err', r.error);
  messages.innerHTML = '';
  showPending([]);
  clearQueue();
  for (const m of r.messages) if (m.kind !== 'bot' || (m.text || '').trim()) add(m.kind, m.text, m.images);
  showView('chat');
  add('sys', 'Conversa reaberta. Continue de onde parou.');
  scrollToEnd(true);
}
async function loadHistory() {
  const r = await api.listConversations();
  if (r.ok) showHistory(r);
}
$('btn-shot').onclick = async () => {
  const r = await api.screenshot();
  if (!r.ok) add('err', r.error);
};

// ---------- abas ----------
const VIEWS = {
  chat: ['Assistente de build', 'Path of Exile 2'],
  char: ['Personagem', 'vai junto com cada mensagem'],
  kb: ['Conhecimento', 'o que o assistente sabe de você'],
  history: ['Histórico', 'as 40 conversas mais recentes, no seu PC'],
  settings: ['Ajustes', 'as mudanças valem na hora'],
};
let view = 'chat';
function showView(name) {
  if (!VIEWS[name]) return;
  view = name;
  for (const k of Object.keys(VIEWS)) $('view-' + k).classList.toggle('hidden', k !== name);
  for (const b of document.querySelectorAll('#nav button')) b.classList.toggle('on', b.dataset.view === name);
  $('view-title').textContent = VIEWS[name][0];
  $('view-sub').textContent = VIEWS[name][1];
  if (name === 'chat') {
    scrollToEnd();
    input.focus();
  }
  if (name === 'char') loadCharacterList();
  if (name === 'kb') refreshKnowledge();
  if (name === 'history') loadHistory();
  if (name === 'settings') refreshSettings();
}
for (const b of document.querySelectorAll('#nav button')) b.onclick = () => showView(b.dataset.view);
$('char-strip').onclick = () => showView('char');
function askInChat(text) {
  showView('chat');
  sendText(text);
}
// Skills padrão do overlay: só leitura; o botão pede ao assistente uma cópia que o jogador pode mudar
document.querySelectorAll('[data-copy-skill]').forEach(
  (b) => (b.onclick = () => askInChat(`Quero uma cópia da skill padrão "${b.dataset.copySkill}" para mudar do meu jeito. Leia a skill e me pergunte o que mudar.`))
);
$('btn-new-skill').onclick = () => {
  showView('chat');
  sendText('Quero criar uma skill de build com o meu estilo de jogo. Me faça as perguntas necessárias.');
};

// ---------- memória e skills ----------
let kbDirty = false;
function kbItem(main, sub, buttons, active) {
  const li = document.createElement('li');
  if (active) li.className = 'active';
  const t = document.createElement('div');
  t.className = 'txt';
  t.textContent = main;
  if (sub) {
    const sm = document.createElement('small');
    sm.textContent = sub;
    t.appendChild(sm);
  }
  li.appendChild(t);
  for (const [label, fn] of buttons) {
    const b = document.createElement('button');
    b.textContent = label;
    if (label === 'Apagar') b.className = 'danger';
    b.onclick = fn;
    li.appendChild(b);
  }
  return li;
}
function emptyItem(text) {
  const li = document.createElement('li');
  li.className = 'empty';
  li.textContent = text;
  return li;
}
function showKnowledge(data) {
  const skills = $('kb-skills');
  skills.replaceChildren();
  for (const s of data.skills) {
    const active = s.id === data.activeSkill;
    skills.appendChild(
      kbItem(s.name + (active ? ' (ativa)' : ''), s.description, [
        [active ? 'Desativar' : 'Ativar', () => kbAction(api.setActiveSkill(active ? null : s.id))],
        ['Alterar', () => askInChat(`Quero alterar a skill de build "${s.name}". Leia como ela está e me pergunte o que mudar.`)],
        ['Apagar', () => confirm(`Apagar a skill "${s.name}"?`) && kbAction(api.removeSkill(s.id))],
      ], active)
    );
  }
  if (!data.skills.length) skills.appendChild(emptyItem('Nenhuma skill ainda. Use o botão "Criar skill de build".'));
  const mem = $('kb-memories');
  mem.replaceChildren();
  for (const m of data.memories) mem.appendChild(kbItem(m.text, '', [['Apagar', () => kbAction(api.removeMemory(m.id))]]));
  if (!data.memories.length) mem.appendChild(emptyItem('Nada guardado ainda.'));
  const active = data.skills.find((s) => s.id === data.activeSkill);
  $('skill-info').textContent = active ? `Skill de build ativa: ${active.name}` : '';
  $('skill-info').classList.toggle('hidden', !active);
}
async function kbAction(promise) {
  const r = await promise;
  if (!r.ok) add('err', r.error);
  showKnowledge(r.data);
}
async function refreshKnowledge() {
  kbDirty = false;
  const r = await api.getKnowledge();
  if (r.ok) showKnowledge(r.data);
}

// Provedor de IA: lista de provedores, formas de conectar (as que ainda não existem aparecem desativadas) e modelos
function fillSelect(sel, items, value) {
  sel.replaceChildren(
    ...items.map((it) => {
      const o = new Option(it.label, it.id);
      if (it.available === false) o.disabled = true;
      return o;
    })
  );
  sel.value = value;
}
function showProviders(s) {
  const list = s.providers || [];
  const p = list.find((x) => x.id === s.provider) || list[0];
  if (!p) return;
  fillSelect($('set-provider'), list, p.id);
  fillSelect($('set-auth'), p.authModes, s.authMode);
  fillSelect($('set-model'), p.models, s.model);
  $('model-hint').textContent = p.modelHint;
  $('key-label').textContent = 'Chave da API do ' + p.label.replace(/ \(.*\)$/, '');
  $('set-key').placeholder = p.keyPlaceholder || 'Cole a chave';
}

async function refreshSettings() {
  const s = await api.getSettings();
  showProviders(s);
  $('set-model').value = s.model;
  $('set-effort').value = s.effort;
  $('set-experience').value = s.experience || '';
  if (s.opacity) {
    $('set-opacity').value = s.opacity;
    applyOpacity(s.opacity);
  }
  $('set-lang').value = s.gameLanguage || 'pt';
  const sel = $('set-resist');
  if (![...sel.options].some((o) => Number(o.value) === s.resistPenalty)) sel.add(new Option(`Personalizada (${s.resistPenalty}%)`, String(s.resistPenalty)));
  sel.value = String(s.resistPenalty);
  $('resist-state').textContent =
    s.resistPenaltyBuild !== null && s.resistPenaltyBuild !== undefined
      ? `A build define ${s.resistPenaltyBuild}% no PoB2 e vale no lugar desta`
      : 'Penalidade de resistência';
  $('key-state').textContent = s.hasKey
    ? 'Chave salva (criptografada pelo Windows).'
    : s.keyRef
      ? `Chave lida do 1Password: ${s.keyRef}` + (s.keySource === 'erro' ? ' (falhou: confira o 1Password)' : '')
      : 'Sem chave: cole a chave ou uma referência op:// do 1Password. Sem nada, o app usa ANTHROPIC_API_KEY ou o `ant auth login`.';
  s.hasKey = s.hasKey || !!s.keyRef;
  return s;
}
// Cada ajuste salva assim que muda (sem botão Salvar)
let savedTimer = null;
function settingsSaved(ok, error) {
  const n = $('settings-saved');
  clearTimeout(savedTimer);
  n.classList.toggle('ok', ok);
  n.textContent = ok ? 'Salvo.' : 'Não salvou: ' + error;
  savedTimer = setTimeout(() => {
    n.classList.remove('ok');
    n.textContent = 'As mudanças valem na hora.';
  }, 2500);
}
async function saveSetting(patch) {
  const r = await api.setSettings(patch);
  settingsSaved(r.ok, r.error);
  await refreshSettings();
}
$('set-provider').onchange = (e) => saveSetting({ provider: e.target.value });
$('set-auth').onchange = (e) => saveSetting({ authMode: e.target.value });
$('set-model').onchange = (e) => saveSetting({ model: e.target.value });
$('set-effort').onchange = (e) => saveSetting({ effort: e.target.value });
$('set-lang').onchange = (e) => saveSetting({ gameLanguage: e.target.value });
$('set-resist').onchange = (e) => saveSetting({ resistPenalty: Number(e.target.value) });
$('set-experience').onchange = (e) => saveSetting({ experience: e.target.value });
// Transparência: muda na hora ao arrastar e salva ao soltar
function applyOpacity(v) {
  document.documentElement.style.setProperty('--alpha', String(Number(v) / 100));
  $('opacity-val').textContent = `${v}%`;
}
$('set-opacity').addEventListener('input', (e) => applyOpacity(e.target.value));
$('set-opacity').onchange = (e) => saveSetting({ opacity: Number(e.target.value) });
$('btn-save-key').onclick = async () => {
  const key = $('set-key').value.trim();
  if (!key) return settingsSaved(false, 'cole a chave ou a referência op:// primeiro.');
  $('set-key').value = '';
  await saveSetting({ apiKey: key });
};
$('set-key').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('btn-save-key').click();
});
$('btn-clear-key').onclick = async () => {
  if (!confirm('Apagar a chave salva?')) return;
  await saveSetting({ apiKey: '' });
};

api.onHotkeys(({ toggle, screenshot }) => {
  const parts = [];
  if (toggle) parts.push(`${toggle} mostra/esconde`);
  if (screenshot) parts.push(`${screenshot} tira print da tela do personagem`);
  parts.push('Esc esconde');
  add('sys', parts.join(' · ') + '.\nNo PoE2 use Opções › Gráficos › Modo de exibição: Tela cheia em janela.');
  if (screenshot) $('btn-shot').title = `Print da tela (${screenshot})`;
  if (toggle) $('btn-quit').title = `Esconder (Esc ou ${toggle}). Continua na área de notificação; para sair, clique com o botão direito no ícone perto do relógio`;
});

(async () => {
  refreshKnowledge();
  const s = await refreshSettings();
  if (!s.hasKey) showView('settings');
})();

// ---------- voz para texto (Whisper no seu PC) ----------
// Clique no microfone para gravar e de novo para parar. O texto entra no campo para você revisar e enviar.
const voice = { stream: null, ctx: null, node: null, chunks: [], timer: null, busy: false, ready: false };
const MAX_REC_S = 90;
const micBtn = $('btn-mic');

function setMic(state) {
  micBtn.classList.toggle('rec', state === 'rec');
  micBtn.classList.toggle('busy', state === 'busy');
  micBtn.setAttribute('aria-pressed', state === 'rec' ? 'true' : 'false');
  micBtn.title = state === 'rec' ? 'Gravando: clique para parar' : 'Falar (clique para gravar, clique de novo para parar)';
}

api.onVoiceProgress(({ loaded, total }) => {
  if (voice.ready || sending) return;
  const pct = Math.min(100, Math.floor((loaded / total) * 100));
  setStatus(`Baixando o modelo de voz, só na primeira vez (${pct}% de ${Math.round(total / 1e6)} MB)`);
});

async function startRecording() {
  try {
    voice.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    add('err', 'Não consegui usar o microfone. Confira em Configurações do Windows > Privacidade > Microfone se apps da área de trabalho podem usar o microfone. (' + e.message + ')');
    return;
  }
  voice.ctx = new AudioContext({ sampleRate: 16000 }); // o Whisper espera 16 kHz mono
  const src = voice.ctx.createMediaStreamSource(voice.stream);
  voice.node = voice.ctx.createScriptProcessor(4096, 1, 1);
  voice.chunks = [];
  voice.node.onaudioprocess = (e) => voice.chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  src.connect(voice.node);
  voice.node.connect(voice.ctx.destination);
  voice.timer = setTimeout(stopRecording, MAX_REC_S * 1000);
  setMic('rec');
  if (!sending) setStatus('Ouvindo… clique no microfone para parar');
  if (!voice.ready) api.prepareVoice(); // começa a carregar o modelo enquanto você fala
}

async function stopRecording() {
  clearTimeout(voice.timer);
  if (voice.node) voice.node.disconnect();
  if (voice.stream) voice.stream.getTracks().forEach((t) => t.stop());
  if (voice.ctx) await voice.ctx.close();
  voice.stream = voice.ctx = voice.node = null;
  const total = voice.chunks.reduce((n, c) => n + c.length, 0);
  const samples = new Float32Array(total);
  let off = 0;
  for (const c of voice.chunks) {
    samples.set(c, off);
    off += c.length;
  }
  voice.chunks = [];
  voice.busy = true;
  setMic('busy');
  if (!sending) setStatus(voice.ready ? 'Transcrevendo a sua fala' : 'Preparando o reconhecimento de voz');
  const r = await api.transcribe(samples);
  voice.busy = false;
  voice.ready = voice.ready || r.ok;
  setMic('idle');
  if (!sending) setStatus(null);
  if (!r.ok) return add('err', r.error);
  if (!r.text) return add('sys', 'Não ouvi nada. Fale um pouco mais perto do microfone e tente de novo.');
  input.value = input.value.trim() ? input.value.trimEnd() + ' ' + r.text : r.text;
  fitInput();
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

micBtn.onclick = () => {
  if (voice.busy) return;
  if (voice.stream) stopRecording();
  else startRecording();
};

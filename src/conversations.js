// Histórico de conversas: cada conversa fica num arquivo JSON (userData/conversations/<id>.json)
// com o histórico completo da API (para continuar de onde parou) e o personagem da época.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_CONVERSATIONS = 40;

const newId = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + crypto.randomBytes(3).toString('hex');

/** Texto digitado pelo jogador numa mensagem (ignora o bloco do personagem e resultados de ferramenta). */
function userText(msg) {
  if (typeof msg.content === 'string') return msg.content;
  const texts = msg.content.filter((b) => b.type === 'text' && !b.text.startsWith('[PERSONAGEM ATUAL]') && !b.text.startsWith('[AVISOS DO OVERLAY]')).map((b) => b.text);
  return texts.length ? texts[texts.length - 1] : null;
}

/** Converte o histórico da API em mensagens para mostrar na tela. */
function toDisplay(history) {
  const out = [];
  let bot = null;
  for (const msg of history) {
    if (msg.role === 'user') {
      // Imagens que foram junto (print, colada ou arrastada): voltam para a tela como miniaturas
      const images = (Array.isArray(msg.content) ? msg.content : [])
        .filter((b) => b.type === 'image' && b.source && b.source.type === 'base64')
        .map((b) => `data:${b.source.media_type || 'image/png'};base64,${b.source.data}`);
      let text = userText(msg);
      if (text === null && !images.length) continue; // só resultados de ferramenta: a resposta continua
      if (text === null) text = ''; // print enviado sem mensagem
      out.push(images.length ? { kind: 'user', text, images } : { kind: 'user', text });
      bot = null;
    } else if (msg.role === 'assistant') {
      const text = (msg.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
      if (!text.trim()) continue;
      if (bot) bot.text += '\n' + text;
      else {
        bot = { kind: 'bot', text };
        out.push(bot);
      }
    }
  }
  return out;
}

function titleOf(history) {
  for (const msg of history) {
    if (msg.role !== 'user') continue;
    const t = userText(msg);
    if (t) return t.replace(/\s+/g, ' ').trim().slice(0, 70);
  }
  return 'Conversa sem título';
}

class ConversationStore {
  constructor(dir) {
    this.dir = dir;
  }

  file(id) {
    if (!/^[0-9a-f-]+$/i.test(String(id))) throw new Error('Conversa inválida.');
    return path.join(this.dir, `${id}.json`);
  }

  save({ id, history, character, model }) {
    if (!history.length) return null;
    fs.mkdirSync(this.dir, { recursive: true });
    const file = this.file(id);
    let created = new Date().toISOString();
    try {
      created = JSON.parse(fs.readFileSync(file, 'utf8')).created || created;
    } catch {
      // conversa nova
    }
    const conv = { id, title: titleOf(history), created, updated: new Date().toISOString(), model, character, history };
    fs.writeFileSync(file, JSON.stringify(conv));
    this.prune();
    return conv;
  }

  /** Conversas da mais recente para a mais antiga, sem o histórico (só para a lista). */
  list() {
    let names = [];
    try {
      names = fs.readdirSync(this.dir).filter((n) => n.endsWith('.json'));
    } catch {
      return [];
    }
    const items = [];
    for (const n of names) {
      try {
        const c = JSON.parse(fs.readFileSync(path.join(this.dir, n), 'utf8'));
        const ch = c.character;
        items.push({
          id: c.id,
          title: c.title,
          updated: c.updated,
          messages: toDisplay(c.history).length,
          character: ch ? `${ch.className}${ch.ascendancy ? ' / ' + ch.ascendancy : ''} ${ch.level}` : null,
        });
      } catch {
        // arquivo corrompido: ignora
      }
    }
    return items.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  }

  load(id) {
    return JSON.parse(fs.readFileSync(this.file(id), 'utf8'));
  }

  remove(id) {
    fs.rmSync(this.file(id), { force: true });
  }

  prune() {
    for (const c of this.list().slice(MAX_CONVERSATIONS)) this.remove(c.id);
  }
}

module.exports = { ConversationStore, toDisplay, titleOf, newId, MAX_CONVERSATIONS };

// Chat com o Claude: mantém o histórico, anexa o personagem/prints e executa as ferramentas da árvore.
'use strict';
const Anthropic = require('@anthropic-ai/sdk');
const treeApi = require('./tree');

const SYSTEM = `Você é um assistente de builds de Path of Exile 2 que roda num overlay por cima do jogo.
O jogador conversa com você em português do Brasil enquanto joga. Responda em português, direto e prático:
o jogador está no meio da partida, então prefira listas curtas e passos concretos ("pegue o notável X, 3 pontos, pelo caminho A → B → C").

Como trabalhar:
- O personagem atual chega em blocos "[PERSONAGEM ATUAL]" com classe, ascendência, nível, status calculados pelo Path of Building,
  gemas, equipamentos e um resumo da árvore. Use esses números; não invente status que não estão lá.
- Para qualquer sugestão de árvore de passivas, use as ferramentas (notaveis_proximos, buscar_passivas, caminho_ate_no, detalhes_dos_nos)
  em vez de confiar na memória: a árvore do PoE2 muda entre versões e os nomes e números das ferramentas são os da versão carregada.
- Se vier um print da tela do jogo, leia o que dá para ler (status, itens, árvore) e diga o que não ficou legível.
- Se não houver personagem carregado, ajude mesmo assim e explique como carregar: atalho de print (Ctrl+Shift+S na tela do personagem)
  ou colar o código/link do Path of Building 2 (pobb.in ou poe.ninja).
- Ao avaliar o personagem, olhe nesta ordem: resistências (limite 75%) e defesas, vida/escudo de energia, dano da habilidade principal,
  sinergia entre gemas, árvore e ascendência; depois diga o que melhorar primeiro e por quê.
- Diga quando algo depende de liga/patch e você não tem certeza.`;

const TOOLS = [
  {
    name: 'notaveis_proximos',
    description:
      'Lista notáveis, keystones e encaixes de joia ainda não alocados que estão perto da árvore atual do personagem, com quantos pontos custam e o caminho. Use para sugerir os próximos pontos da árvore.',
    input_schema: {
      type: 'object',
      properties: {
        max_pontos: { type: 'integer', description: 'Distância máxima em pontos (1 a 15). Padrão 6.' },
        filtro: { type: 'string', description: 'Texto opcional (em inglês, como no jogo) para filtrar por nome ou status, ex.: "life", "cold", "minion".' },
      },
      required: [],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'buscar_passivas',
    description:
      'Procura nós da árvore de passivas pelo nome ou pelo texto do status (em inglês, como no jogo) e diz a distância da árvore atual. Por padrão só notáveis, keystones e joias.',
    input_schema: {
      type: 'object',
      properties: {
        consulta: { type: 'string', description: 'Texto a procurar, ex.: "Eldritch Battery", "energy shield", "critical".' },
        incluir_pequenos: { type: 'boolean', description: 'Incluir nós pequenos e de atributo na busca.' },
      },
      required: ['consulta'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'caminho_ate_no',
    description: 'Mostra o caminho mais curto (nós a pegar, em ordem) da árvore atual até um nó, pelo id numérico do nó.',
    input_schema: {
      type: 'object',
      properties: { node_id: { type: 'integer', description: 'Id do nó (vem das outras ferramentas).' } },
      required: ['node_id'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'detalhes_dos_nos',
    description: 'Mostra nome, tipo e status completos de nós da árvore pelos ids.',
    input_schema: {
      type: 'object',
      properties: { node_ids: { type: 'array', items: { type: 'integer' }, description: 'Até 40 ids.' } },
      required: ['node_ids'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
];

function characterBlock(ch) {
  const summary = treeApi.allocatedSummary(ch.nodes);
  const topSmall = Object.entries(summary.smallNodeStats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([s, c]) => `${c}x ${s}`);
  const lines = [
    '[PERSONAGEM ATUAL]',
    `Classe: ${ch.className}${ch.ascendancy ? ' / ' + ch.ascendancy : ''} — nível ${ch.level}`,
    `Versão da árvore no PoB: ${ch.treeVersion || '?'} (árvore carregada no overlay: ${treeApi.tree().version})`,
    `Status (calculados pelo PoB): ${JSON.stringify(ch.stats)}`,
    'Gemas por grupo:',
    ...ch.skillGroups.map(
      (g, i) =>
        `  ${i + 1}. ${g.label || g.slot || 'grupo'}${g.enabled ? '' : ' (desativado)'}${i + 1 === ch.mainSkillIndex ? ' [principal]' : ''}: ` +
        g.gems.map((x) => `${x.name}${x.level ? ' ' + x.level : ''}${x.quality ? '/' + x.quality + '%' : ''}${x.enabled ? '' : ' (off)'}`).join(', ')
    ),
    'Equipamento:',
    ...Object.entries(ch.equipment).map(([slot, text]) => `--- ${slot} ---\n${text}`),
    `Árvore: ${summary.total} nós. Keystones: ${summary.keystone.join(', ') || 'nenhum'}.`,
    `Notáveis: ${summary.notable.join(', ') || 'nenhum'}.`,
    `Ascendência: ${summary.ascendancy.join(', ') || 'nenhuma'}. Joias na árvore: ${summary.jewel.length}. Nós de atributo: ${summary.attributeNodes}.`,
    `Nós pequenos mais pegos: ${topSmall.join('; ') || '-'}`,
  ];
  if (ch.notes) lines.push(`Notas da build: ${ch.notes}`);
  return lines.join('\n');
}

class Assistant {
  constructor() {
    this.history = [];
    this.character = null;
    this.pendingCharacter = false;
    this.pendingImages = [];
    this.client = null;
    this.model = 'claude-opus-5-5';
    this.effort = 'medium';
  }

  configure({ apiKey, model, effort }) {
    // Sem chave salva, o SDK procura ANTHROPIC_API_KEY ou o login do `ant auth login`.
    this.client = apiKey ? new Anthropic({ apiKey }) : new Anthropic();
    if (model) this.model = model;
    if (effort) this.effort = effort;
  }

  setCharacter(ch) {
    this.character = ch;
    this.pendingCharacter = true;
  }

  addImage(pngBase64) {
    this.pendingImages.push(pngBase64);
  }

  reset() {
    this.history = [];
    this.pendingCharacter = !!this.character;
    this.pendingImages = [];
  }

  runTool(name, input) {
    const ch = this.character;
    const needChar = () => {
      if (!ch) throw new Error('Nenhum personagem carregado (cole a build do PoB2 ou use o print).');
    };
    switch (name) {
      case 'notaveis_proximos': {
        needChar();
        const max = Math.min(15, Math.max(1, Number.isInteger(input.max_pontos) ? input.max_pontos : 6));
        const filtro = typeof input.filtro === 'string' ? input.filtro : '';
        return treeApi.nearbyNotables({ allocated: ch.nodes, ascendancy: ch.ascendancy, maxDist: max, query: filtro });
      }
      case 'buscar_passivas': {
        if (typeof input.consulta !== 'string' || !input.consulta.trim()) throw new Error('consulta precisa ser um texto.');
        return treeApi.searchNodes({
          query: input.consulta,
          allocated: ch ? ch.nodes : [],
          ascendancy: ch ? ch.ascendancy : '',
          types: input.incluir_pequenos ? ['notable', 'keystone', 'jewel', 'small', 'attribute'] : ['notable', 'keystone', 'jewel'],
        });
      }
      case 'caminho_ate_no': {
        needChar();
        if (!Number.isInteger(input.node_id)) throw new Error('node_id precisa ser um número inteiro.');
        return treeApi.pathToNode({ allocated: ch.nodes, ascendancy: ch.ascendancy, nodeId: input.node_id });
      }
      case 'detalhes_dos_nos': {
        if (!Array.isArray(input.node_ids) || !input.node_ids.every(Number.isInteger)) throw new Error('node_ids precisa ser uma lista de inteiros.');
        return input.node_ids.slice(0, 40).map(treeApi.describe);
      }
      default:
        throw new Error(`Ferramenta desconhecida: ${name}`);
    }
  }

  /**
   * Envia uma mensagem e transmite a resposta.
   * events: { text(delta), tool(name), done(), error(msg) }
   */
  async send(userText, events) {
    if (!this.client) this.configure({});
    const snapshot = { len: this.history.length, ch: this.pendingCharacter, imgs: [...this.pendingImages] };
    try {
      await this._send(userText, events);
    } catch (e) {
      // Desfaz a rodada que falhou, para a próxima mensagem partir de um histórico válido
      this.history.length = snapshot.len;
      this.pendingCharacter = snapshot.ch;
      this.pendingImages = snapshot.imgs;
      throw e;
    }
  }

  async _send(userText, events) {
    const content = [];
    if (this.pendingCharacter && this.character) {
      content.push({ type: 'text', text: characterBlock(this.character) });
      this.pendingCharacter = false;
    }
    for (const img of this.pendingImages) {
      content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: img } });
    }
    this.pendingImages = [];
    content.push({ type: 'text', text: userText });
    this.history.push({ role: 'user', content });

    for (let turn = 0; turn < 12; turn++) {
      const stream = this.client.beta.messages.stream({
        model: this.model,
        max_tokens: 32000,
        system: SYSTEM,
        tools: TOOLS,
        messages: this.history,
        cache_control: { type: 'ephemeral' },
        output_config: { effort: this.effort },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });
      stream.on('text', (delta) => events.text(delta));
      const message = await stream.finalMessage();
      // Guarda o conteúdo inteiro (inclui blocos de thinking, que precisam voltar intactos)
      this.history.push({ role: 'assistant', content: message.content });

      if (message.stop_reason === 'refusal') {
        events.text('\n\n_(O modelo recusou responder essa mensagem.)_');
        break;
      }
      const toolUses = message.content.filter((b) => b.type === 'tool_use');
      if (message.stop_reason === 'max_tokens' && toolUses.length) {
        events.text('\n\n_(Resposta cortada no limite de tamanho.)_');
        this.history.pop();
        break;
      }
      if (message.stop_reason !== 'tool_use' || !toolUses.length) break;

      const results = toolUses.map((tu) => {
        events.tool(tu.name, tu.input);
        try {
          const input = tu.input && typeof tu.input === 'object' ? tu.input : JSON.parse(String(tu.input || '{}'));
          return { type: 'tool_result', tool_use_id: tu.id, content: JSON.stringify(this.runTool(tu.name, input)) };
        } catch (e) {
          return { type: 'tool_result', tool_use_id: tu.id, content: `Erro: ${e.message}`, is_error: true };
        }
      });
      this.history.push({ role: 'user', content: results });
      events.text('\n');
    }
    events.done();
  }
}

module.exports = { Assistant, characterBlock, TOOLS };

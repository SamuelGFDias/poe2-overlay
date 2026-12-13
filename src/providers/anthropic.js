// Provedor Claude (Anthropic) pela API de Mensagens, com a chave do jogador.
// O histórico fica no formato da API da Anthropic (o mesmo que o overlay sempre usou).
'use strict';
const Anthropic = require('@anthropic-ai/sdk');

// Opus e Sonnet 5.5 devolvem notas curtas de progresso entre ferramentas com display "updates";
// nos outros modelos o pensamento fica oculto e a linha de status mostra só as fases.
const UPDATES_BETA = 'thinking-display-updates-2026-08-18';
const supportsUpdates = (model) => /^claude-(opus|sonnet)-5-5/.test(model);

// Os blocos de pensamento ficam presos ao prompt e às ferramentas da conversa em que nasceram.
// Quando o overlay muda um dos dois (atualização, ferramenta nova), uma conversa reaberta
// voltaria com erro 400; com "drop_block" a API descarta esses blocos e a conversa segue.
const BINDING_BETA = 'thinking-binding-controls-2026-08-01';
const BLOCK_BINDING = { prefix_mismatch_behavior: 'drop_block' };

const STOP = { end_turn: 'end', stop_sequence: 'end', tool_use: 'tool_use', max_tokens: 'max_tokens', refusal: 'refusal' };

class AnthropicProvider {
  constructor({ apiKey } = {}) {
    // Sem chave salva, o SDK procura ANTHROPIC_API_KEY ou o login do `ant auth login`.
    this.client = apiKey ? new Anthropic({ apiKey }) : new Anthropic();
  }

  /**
   * Uma rodada do modelo. Devolve { message, stopReason, toolCalls } e transmite o texto por events.
   * events: { text(delta), status(texto), toolStart(nome), thinking(nota) }
   */
  async turn({ model, effort, system, tools, messages }, events = {}) {
    const updates = supportsUpdates(model);
    const stream = this.client.beta.messages.stream({
      model,
      max_tokens: 32000,
      system,
      tools,
      messages,
      cache_control: { type: 'ephemeral' },
      output_config: { effort },
      thinking: { type: 'adaptive', ...(updates ? { display: 'updates' } : {}), block_binding: BLOCK_BINDING },
      betas: ['server-side-fallback-2026-07-01', BINDING_BETA, ...(updates ? [UPDATES_BETA] : [])],
      fallbacks: 'default',
    });
    stream.on('text', (delta) => events.text && events.text(delta));
    stream.on('streamEvent', (ev) => {
      if (ev.type !== 'content_block_start') return;
      const t = ev.content_block && ev.content_block.type;
      if (t === 'thinking' || t === 'redacted_thinking') events.status && events.status('Pensando');
      else if (t === 'tool_use') events.toolStart && events.toolStart(ev.content_block.name);
      else if (t === 'text') events.status && events.status('Escrevendo a resposta');
    });
    stream.on('thinking', (_delta, snapshot) => events.thinking && events.thinking(String(snapshot || '')));
    const message = await stream.finalMessage();
    return {
      // Conteúdo inteiro (inclui blocos de thinking, que precisam voltar intactos)
      message: { role: 'assistant', content: message.content },
      stopReason: STOP[message.stop_reason] || 'end',
      toolCalls: message.content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, input: b.input })),
    };
  }

  /** Mensagem com os resultados das ferramentas, no formato deste provedor. */
  toolResults(results) {
    return {
      role: 'user',
      content: results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.content, ...(r.isError ? { is_error: true } : {}) })),
    };
  }
}

module.exports = {
  id: 'anthropic',
  label: 'Claude (Anthropic)',
  // Formas de conectar. Só a chave da API por enquanto; o login do Claude Code CLI está em estudo (issue #8).
  authModes: [
    { id: 'api', label: 'Chave da API', available: true },
    { id: 'cli', label: 'Login do Claude Code (em estudo)', available: false },
  ],
  models: [
    { id: 'claude-opus-5-5', label: 'Opus 5.5' },
    { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5' },
    { id: 'claude-haiku-5-5', label: 'Haiku 5.5' },
  ],
  defaultModel: 'claude-opus-5-5',
  modelHint: 'Opus analisa melhor; Haiku é bem mais barato',
  keyPlaceholder: 'sk-ant-... ou op://cofre/item/campo',
  create: (opts) => new AnthropicProvider(opts),
  AnthropicProvider,
};

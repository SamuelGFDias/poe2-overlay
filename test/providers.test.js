'use strict';
const test = require('node:test');
const assert = require('node:assert');
const providers = require('../src/providers');
const { AnthropicProvider } = require('../src/providers/anthropic');

test('provedores: escolhe provedor, forma de conectar e modelo válidos', () => {
  assert.deepStrictEqual(
    (({ provider, authMode, model }) => ({ provider: provider.id, authMode, model }))(providers.resolve({})),
    { provider: 'anthropic', authMode: 'api', model: 'claude-opus-5-5' }
  );
  // Provedor desconhecido cai no padrão; modo ainda não liberado (CLI) cai na chave da API
  const r = providers.resolve({ provider: 'outro', authMode: 'cli', model: 'claude-haiku-5-5' });
  assert.strictEqual(r.provider.id, 'anthropic');
  assert.strictEqual(r.authMode, 'api');
  assert.strictEqual(r.model, 'claude-haiku-5-5');
  // Modelo que o provedor não oferece volta para o padrão dele
  assert.strictEqual(providers.resolve({ model: 'gpt-qualquer' }).model, 'claude-opus-5-5');
});

test('provedores: catálogo para a tela de Ajustes', () => {
  const [claude] = providers.catalog();
  assert.strictEqual(claude.id, 'anthropic');
  assert.deepStrictEqual(claude.authModes.filter((m) => m.available).map((m) => m.id), ['api']);
  assert.ok(claude.models.some((m) => m.id === claude.defaultModel));
});

test('provedor Claude: normaliza a rodada e monta os resultados das ferramentas', async () => {
  const p = Object.assign(Object.create(AnthropicProvider.prototype), {
    client: {
      beta: {
        messages: {
          stream: () => ({
            on() {},
            finalMessage: async () => ({ content: [{ type: 'tool_use', id: 't1', name: 'buscar_passivas', input: { consulta: 'vida' } }], stop_reason: 'tool_use' }),
          }),
        },
      },
    },
  });
  const r = await p.turn({ model: 'claude-opus-5-5', effort: 'medium', system: 's', tools: [], messages: [] });
  assert.strictEqual(r.stopReason, 'tool_use');
  assert.deepStrictEqual(r.toolCalls, [{ id: 't1', name: 'buscar_passivas', input: { consulta: 'vida' } }]);
  assert.deepStrictEqual(p.toolResults([{ id: 't1', content: '[]' }, { id: 't2', content: 'Erro', isError: true }]), {
    role: 'user',
    content: [
      { type: 'tool_result', tool_use_id: 't1', content: '[]' },
      { type: 'tool_result', tool_use_id: 't2', content: 'Erro', is_error: true },
    ],
  });
});

test('anthropic: pede drop_block para conversas reabertas com prompt ou ferramentas diferentes', async () => {
  for (const model of ['claude-opus-5-5', 'claude-haiku-5-5']) {
    const p = new AnthropicProvider({ apiKey: 'teste' });
    let req;
    p.client = { beta: { messages: { stream: (r) => { req = r; throw new Error('parar'); } } } };
    await assert.rejects(p.turn({ model, effort: 'high', system: 's', tools: [], messages: [] }));
    assert.equal(req.thinking.type, 'adaptive');
    assert.deepEqual(req.thinking.block_binding, { prefix_mismatch_behavior: 'drop_block' });
    assert.ok(req.betas.includes('thinking-binding-controls-2026-08-01'));
  }
});

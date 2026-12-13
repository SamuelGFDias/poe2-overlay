// Provedores de IA do chat. Cada provedor sabe conversar com o seu modelo (uma rodada por vez,
// com ferramentas) e descreve as formas de conectar e os modelos que oferece.
// Hoje só o Claude (Anthropic) está liberado; para adicionar outro, crie um arquivo aqui com a
// mesma forma do anthropic.js e registre em PROVIDERS.
'use strict';

const PROVIDERS = [require('./anthropic')];
const DEFAULT_PROVIDER = 'anthropic';

function get(id) {
  return PROVIDERS.find((p) => p.id === id) || PROVIDERS.find((p) => p.id === DEFAULT_PROVIDER);
}

/** Escolha válida a partir da configuração salva: provedor, forma de conectar e modelo. */
function resolve(cfg = {}) {
  const p = get(cfg.provider);
  const mode = p.authModes.find((m) => m.id === cfg.authMode && m.available) || p.authModes.find((m) => m.available);
  const model = p.models.some((m) => m.id === cfg.model) ? cfg.model : p.defaultModel;
  return { provider: p, authMode: mode.id, model };
}

/** O que a tela de Ajustes precisa saber de cada provedor. */
function catalog() {
  return PROVIDERS.map((p) => ({
    id: p.id,
    label: p.label,
    authModes: p.authModes.map(({ id, label, available }) => ({ id, label, available })),
    models: p.models,
    defaultModel: p.defaultModel,
    modelHint: p.modelHint || '',
    keyPlaceholder: p.keyPlaceholder || '',
  }));
}

module.exports = { get, resolve, catalog, DEFAULT_PROVIDER };

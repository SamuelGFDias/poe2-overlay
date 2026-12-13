# PoE2 Overlay: instruções para agentes de IA

Overlay para Windows (Electron, JavaScript CommonJS sem etapa de build) com um chat do Claude que ajuda a montar builds do Path of Exile 2. O código, a interface e a documentação são em **português do Brasil**.

## Onde estão as regras

Este arquivo não repete as regras de colaboração: elas mudam com o tempo e ficam num lugar só.

- **[CONTRIBUTING.md](CONTRIBUTING.md)** é a fonte da verdade: regras do projeto, testes, commits, pull requests, regras da branch `main` e release. **Leia antes de mudar qualquer coisa** e siga a versão que está no repositório, não o que você lembra dela.
- **[SECURITY.md](SECURITY.md)**: o que o overlay acessa no PC do jogador e como tratar segredos.
- **[.github/pull_request_template.md](.github/pull_request_template.md)**: o que um PR precisa mostrar.
- **README.md › Estrutura**: mapa dos arquivos de `src/`, `scripts/` e `test/`.

## Skills deste repositório (`.claude/skills/`)

- **contribuir**: da ideia ao pull request (nova funcionalidade ou correção).
- **revisar-pr**: revisar um PR de outra pessoa antes do merge.
- **atualizar-arvore**, **configurar-overlay**, **diagnosticar-overlay**: manutenção e uso.

As skills de colaboração leem o CONTRIBUTING na hora em que rodam, então mudar a política é só editar o CONTRIBUTING.

## Comandos

```powershell
npm install          # dependências
npm test             # testes (node --test); não chamam a API nem abrem o jogo
npm start            # abre o overlay (precisa de Windows e da chave da Anthropic)
npm run ui-preview   # prints de todas as abas com dados de exemplo, sem jogo nem API
```

## Pontos que confundem quem chega

- A pasta `skills/` (sem ponto) são guias que o **assistente do overlay** lê durante a conversa com o jogador. A `.claude/skills/` são para o **agente que mexe no código**.
- Alguns nós da árvore mudam de nome e efeito conforme a classe (campo `o` em `data/tree.json`); as funções de `src/tree.js` recebem a classe do personagem.
- `data/*.json` são gerados por scripts (`npm run build-tree`, `build-i18n`, `build-filter-data`); não edite à mão.
- A interface segue o tema escuro e dourado de `src/renderer/style.css` e a CSP proíbe estilo e script inline no HTML.

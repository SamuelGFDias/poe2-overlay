# Como contribuir

Obrigado pelo interesse! Issues e pull requests são bem-vindos. O projeto é escrito e
documentado em **português do Brasil**; issues em inglês também são aceitas.

## Ambiente de desenvolvimento

Requisitos: Windows 10/11, [Node.js](https://nodejs.org/) 20 ou mais novo (testado no 26) e
Git. O overlay depende de APIs do Windows (`user32.dll`, registro), então só roda no Windows;
os testes rodam em qualquer sistema.

```powershell
git clone https://github.com/SamuelGFDias/poe2-overlay.git
cd poe2-overlay
npm install
npm test
npm start
```

Para usar o chat você precisa de uma chave da API da Anthropic (veja o README).

## Contribuir com um agente de IA

Dá para contribuir com a ajuda de um agente (Claude Code, Codex, Cursor, Copilot e outros):

- **[CLAUDE.md](CLAUDE.md)** e **[AGENTS.md](AGENTS.md)** apresentam o projeto ao agente e apontam para este arquivo.
- A skill **contribuir** (`.claude/skills/contribuir/`) leva o agente da ideia ao pull request; a **revisar-pr** revisa um PR. No Claude Code, peça algo como "quero adicionar X ao overlay"; em outros agentes, peça para seguir o arquivo `SKILL.md` da skill.
- As skills não copiam regras: **este arquivo é a fonte da verdade**, e elas o leem na hora. Para mudar a política de colaboração, edite só o CONTRIBUTING.
- Para ver a interface sem o jogo e sem a chave, rode `npm run ui-preview`: ele salva um print de cada aba em `out/ui-preview/`. Para atualizar os prints do README, rode `npm run ui-preview -- docs`.

O agente não substitui a sua revisão: confira o diff e teste antes de abrir o PR, como faria sem ele.

## Testes

```powershell
npm test
```

Os testes ficam em `test/` e usam o runner nativo do Node (`node --test`). Não chamam a API
da Anthropic nem abrem o jogo. Todo PR deve manter `npm test` passando; mudanças de
comportamento devem vir com teste.

## Dados gerados

Os arquivos de `data/` são gerados por scripts e versionados para o app funcionar sem rede:

| Comando | Gera | Fonte |
|---|---|---|
| `npm run build-tree` | `data/tree.json` | Path of Building 2 (repositório da comunidade) |
| `npm run build-i18n` | `data/i18n-pt.json` | Dados públicos de trade da GGG (inglês e português) |
| `npm run build-filter-data` | `data/filter-data.json` | RePoE (fork para PoE2) e filtro do NeverSink |

Depois de um patch do jogo, rode o script, confira o diff e rode `npm test`.

## Regras do projeto

- **Nada de segredos no repositório.** Chaves e tokens nunca vão para arquivo versionado;
  `config.local.json` é ignorado pelo Git. Use exemplos genéricos. Veja o [SECURITY.md](SECURITY.md).
- **Respeite as regras da GGG para ferramentas de terceiros.** O overlay não lê nem altera
  arquivos do jogo, exceto `.filter` e `.build` do usuário, e só grava com aprovação e cópia
  de segurança. Não use o login OAuth do Path of Building nem APIs protegidas do poe.ninja.
- **Mudanças em arquivos do usuário passam por aprovação** (cartão com diff e botões
  Aplicar/Descartar).
- Mantenha o código em JavaScript (CommonJS) sem etapa de build, como o resto do projeto.

## Commits e pull requests

- Mensagens de commit em português, no imperativo ou descritivas e curtas
  (ex.: `Chat: botão + e arrastar para anexar imagens`).
- Um assunto por PR. Descreva o que mudou, por quê e como testou; prints ajudam em mudanças
  de interface.
- Atualize o `README.md` quando mudar algo que o usuário vê, e o `CHANGELOG.md` na seção
  `[Não lançado]`.

## Regras da branch `main`

A `main` é protegida no GitHub. Toda mudança entra por pull request:

| Regra | Valor |
|---|---|
| Exigir pull request para mudar a `main` | Sim, inclusive para administradores |
| Aprovações exigidas | 0: o mantenedor pode fazer merge do próprio PR depois do CI (o GitHub não deixa ninguém aprovar o próprio PR) |
| Descartar aprovações quando chega commit novo | Sim |
| Verificação exigida | `test` (fluxo `CI`, `npm test` no Windows), com a branch atualizada em relação à `main` |
| Conversas do review resolvidas antes do merge | Sim |
| Push forçado | Bloqueado |
| Apagar a branch | Bloqueado |

O comando que aplica essas regras (para refazer ou ajustar), com o JSON em `protecao.json`:

```powershell
gh api -X PUT repos/SamuelGFDias/poe2-overlay/branches/main/protection --input protecao.json
```

```json
{
  "required_status_checks": { "strict": true, "checks": [ { "context": "test" } ] },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "required_approving_review_count": 0,
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false
  },
  "restrictions": null,
  "required_linear_history": false,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
```

O `CODEOWNERS` marca o mantenedor como revisor de tudo, e o Dependabot abre PRs mensais de
atualização de dependências e actions; eles passam pelas mesmas regras.

## Processo de release

1. Atualize `version` no `package.json` seguindo [SemVer](https://semver.org/lang/pt-BR/).
2. Mova as entradas de `[Não lançado]` do `CHANGELOG.md` para `[X.Y.Z] - AAAA-MM-DD` e
   atualize os links de comparação no rodapé.
3. Rode `npm test`.
4. Abra um PR com o commit `Versão X.Y.Z` e faça o merge depois do CI. Na `main` atualizada,
   crie e envie a tag anotada:
   ```powershell
   git tag -a vX.Y.Z -m vX.Y.Z
   git push origin vX.Y.Z
   ```
5. O envio da tag dispara o pipeline **Release** (`.github/workflows/release.yml`): ele roda os
   testes, confere que a tag bate com a versão do `package.json` e que o CHANGELOG tem a seção
   da versão, gera o instalador (`npm run dist`) e publica a release com o
   `PoE2-Overlay-Setup-X.Y.Z.exe`, o `SHA256SUMS.txt` e as notas tiradas do CHANGELOG
   (`npm run release-notes -- vX.Y.Z` mostra essas notas antes).
6. Acompanhe em **Actions** e confira a release publicada.

Para gerar o instalador na sua máquina sem publicar: `npm run dist` (sai em `dist/`).

Erro numa versão publicada vira uma versão de correção nova; nunca reescreva uma tag publicada.

---
name: contribuir
description: Leva uma nova funcionalidade, correção ou melhoria do PoE2 Overlay da ideia até o pull request, seguindo as regras atuais do CONTRIBUTING.md. Use quando a pessoa quiser adicionar uma funcionalidade, corrigir um bug, mudar a interface ou abrir um PR neste repositório.
---

# Contribuir: da ideia ao pull request

As regras de colaboração **não ficam nesta skill**. Elas estão no `CONTRIBUTING.md` e podem mudar; esta skill só diz a ordem do trabalho e onde buscar cada regra.

## 1. Carregue as regras atuais

Leia agora, no repositório (não de memória):

1. `CONTRIBUTING.md` inteiro: regras do projeto, testes, commits, PRs, branch `main`.
2. `.github/pull_request_template.md`: o que o PR precisa mostrar.
3. `SECURITY.md`, se a mudança tocar em chave da API, arquivos do jogador, rede ou automação do Path of Building.
4. A seção **Estrutura** do `README.md`, para achar os arquivos certos.

Se algo abaixo contradizer esses arquivos, **valem os arquivos**.

## 2. Entenda o pedido

- Diga em uma ou duas frases o que vai mudar e para quem (o jogador vê? muda a conversa com o Claude? muda dados?).
- Procure se já existe issue ou PR parecido (`gh issue list --search ...`, `gh pr list --search ...`).
- Se a ideia esbarrar numa regra do CONTRIBUTING (por exemplo, ler arquivos do jogo), pare e explique à pessoa antes de escrever código.

## 3. Branch

Parta da `main` atualizada e crie uma branch com nome curto que descreva a mudança (siga a convenção do CONTRIBUTING, se houver).

## 4. Implemente

- Mexa só no necessário e siga o estilo dos arquivos vizinhos.
- Comportamento novo vem com teste em `test/`.
- Mudou a interface (`src/renderer/`)? Rode `npm run ui-preview` e olhe os prints em `out/ui-preview/`. Se a sua tela precisar de dados de exemplo, acrescente ao script `scripts/ui-preview/run.js`.
- Mudou algo que o jogador vê? Atualize o `README.md` e o `CHANGELOG.md` como o CONTRIBUTING pede.

## 5. Confira antes do PR

- `npm test` passando.
- O diff não tem chave, token, `config.local.json`, referência `op://` real, e-mail ou caminho pessoal.
- Cada item do template de PR está cumprido ou explicado.

## 6. Abra o pull request

- Commit e título no formato do CONTRIBUTING.
- Corpo do PR seguindo o template: o que muda, por quê, como testou, prints se mexeu na interface.
- `gh pr create --base main --fill` e depois edite o corpo, ou `--body-file`.

## 7. Depois de abrir

- Acompanhe o CI e corrija o que falhar.
- Responda os comentários de revisão.
- **Não faça merge** a menos que a pessoa que mantém o projeto peça; a decisão segue as regras da `main` descritas no CONTRIBUTING.

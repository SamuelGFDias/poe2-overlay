# Changelog

Todas as mudanças relevantes deste projeto ficam neste arquivo.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto
usa [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [0.2.1] - 2026-12-14

### Corrigido

- A lista de personagens mostra o nível do personagem carregado quando a cópia salva da GGG está atrasada (#22).

## [0.2.0] - 2026-12-13

### Adicionado

- Provedores de IA: o chat passa por uma camada de provedores, e os Ajustes ganham a seção **Provedor de IA** (provedor, como conectar e chave). Hoje só o Claude pela chave da API; o login do Claude Code CLI está em estudo (#8).
- Planos do Planejador de Arquétipo: o assistente lista, lê, altera e exclui os planos criados pelo overlay (`listar_planos`, `ler_plano`, `excluir_plano`). Alterar mostra as diferenças no cartão; excluir pede confirmação e guarda uma cópia (#11).
- Skills de build: o assistente lê (`ler_skill`), altera e exclui (`excluir_skill`) as skills do jogador, sempre com confirmação na tela. A aba Conhecimento ganha **Alterar** nas skills do jogador e **Copiar** nas skills do overlay (#11).

### Alterado

- Os atalhos do chat (Analisar personagem, Próximos pontos, Gemas...) só colocam o texto padrão na caixa, para você ajustar antes de enviar (#18).
- Print (botão da câmera, atalho ou imagem colada) não preenche mais uma mensagem padrão: vai com o que você escrever, ou sozinho se a caixa estiver vazia (#15).
- Skills do overlay e planos que não começam com "Overlay - " são padrões: não podem ser alterados nem excluídos; para mudar, o assistente cria uma cópia (#11).
- Salvar uma skill de build que já existe não sobrescreve mais na hora: vira um cartão com as diferenças para aprovar (#11).

### Corrigido

- Telas com muitos grupos (como Ajustes) rolam em vez de espremer o conteúdo.
- Conversa reaberta depois de atualizar o overlay não dá mais erro 400 de bloco de pensamento de outra conversa: a API descarta esses blocos e a conversa segue (#13).
- A lista de personagens da conta destaca o personagem carregado no overlay (com **Atualizar**), não o último jogado (#17).

## [0.1.0] - 2026-12-13

Primeira versão pública.

### Instalar

Baixe o `PoE2-Overlay-Setup-0.1.0.exe` abaixo e execute. O instalador não está assinado, então o Windows
pode mostrar "O Windows protegeu o seu PC": clique em **Mais informações** › **Executar assim mesmo**.
Confira o arquivo com o `SHA256SUMS.txt` se quiser. Depois, cole a sua chave da API da Anthropic em **Ajustes**.

### Adicionado

- Instalador para Windows (`PoE2-Overlay-Setup-X.Y.Z.exe`), gerado e publicado pelo pipeline de release quando
  uma tag `vX.Y.Z` é enviada; no app instalado, "Abrir com o Windows" fica no menu do ícone perto do relógio.
- Licença MIT, `CONTRIBUTING.md`, `SECURITY.md`, este changelog, templates de issue e de pull request,
  CI no GitHub Actions, `CODEOWNERS`, Dependabot e proteção da branch `main`.
- `CLAUDE.md`, `AGENTS.md` e as skills **contribuir** e **revisar-pr** para quem contribui com um agente de IA.
- `npm run ui-preview`: prints de todas as abas com dados de exemplo, sem jogo nem chave da API.
- Janela transparente por cima do PoE2 (tela cheia em janela) com chat do Claude, atalhos
  globais, ícone na área de notificação e abertura junto com o jogo.
- Leitura do personagem pelo Path of Building 2: build salva, código ou link (`pobb.in`,
  `poe.ninja`), importação dos personagens da conta comandando a janela do PoB2, e print
  da tela.
- Sugestões na árvore de passivas com caminho calculado nó por nó, nomes em português e
  resistências com a penalidade de cada ato.
- Edição de filtros de loot e planos do Planejador de Arquétipo (Build Planner), sempre com
  aprovação, conferência de sintaxe e cópia de segurança.
- Memória, skills de build, nível de experiência, histórico de conversas, fila de
  mensagens, anexos de imagem e voz para texto local (Whisper).

[Não lançado]: https://github.com/SamuelGFDias/poe2-overlay/compare/v0.2.1...HEAD
[0.2.1]: https://github.com/SamuelGFDias/poe2-overlay/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/SamuelGFDias/poe2-overlay/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/SamuelGFDias/poe2-overlay/releases/tag/v0.1.0

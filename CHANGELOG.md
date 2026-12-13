# Changelog

Todas as mudanças relevantes deste projeto ficam neste arquivo.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto
usa [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado

- Licença MIT, `CONTRIBUTING.md`, `SECURITY.md`, este changelog e templates de issue e de
  pull request, para abrir o projeto à comunidade.
- CI no GitHub Actions (`npm test` no Windows), `CODEOWNERS`, Dependabot e proteção da
  branch `main` (PR obrigatório, CI passando, sem push forçado nem exclusão).
- README com seções para quem chega de fora: requisitos, instalação, configuração da chave
  da Anthropic, licença e créditos dos dados.

- `CLAUDE.md`, `AGENTS.md` e as skills **contribuir** e **revisar-pr** para quem contribui com um agente de IA; as regras ficam só no CONTRIBUTING.
- `npm run ui-preview`: prints de todas as abas com dados de exemplo, sem jogo nem chave da API.
- Prints das abas no README.

### Alterado

- O README usa uma referência `op://` genérica de exemplo.
- `.gitignore` também ignora `config.json`, `.env` e os ajustes locais do Claude Code.

## [0.1.0] - 2026-12-13

Primeira versão.

### Adicionado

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

[Não lançado]: https://github.com/SamuelGFDias/poe2-overlay/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/SamuelGFDias/poe2-overlay/releases/tag/v0.1.0

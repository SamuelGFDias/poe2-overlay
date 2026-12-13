---
name: configurar-overlay
description: Configura o PoE2 Overlay do zero no Windows de quem vai usar - dependências, chave da API da Anthropic (1Password, chave colada ou variável), modo de vídeo do jogo, atalho no menu Iniciar e abertura automática com o Path of Exile 2. Use quando alguém pedir para instalar, configurar, "deixar pronto" ou abrir o overlay pela primeira vez.
---

# Configurar o PoE2 Overlay

Conduza a pessoa por etapas, uma de cada vez, e confira cada uma antes de seguir. Fale em português e sem jargão.

## 1. Pré-requisitos

- Node.js 20 ou mais novo: `node --version`.
- Na pasta do projeto: `npm install`. Se aparecer "Electron failed to install correctly" ao abrir, rode `node node_modules/electron/install.js`.
- Rode `npm test` e confira que todos os testes passam.

## 2. Chave da API da Anthropic

Pergunte qual forma a pessoa prefere. Nunca peça para colar a chave no chat, nunca imprima a chave e nunca grave a chave em arquivo do projeto.

- **1Password (recomendada)**:
  1. Confira o CLI: `op --version`. Se faltar: `winget install AgileBits.1Password.CLI`.
  2. Peça a referência do item (formato `op://Cofre/Item/campo`) e grave em `config.local.json` (copie de `config.local.example.json`). Esse arquivo está no `.gitignore`.
  3. Teste sem mostrar o valor: `op read --no-newline "<referência>" | Measure-Object -Character` (só o tamanho).
  4. Para não pedir Windows Hello a cada abertura, a pessoa pode usar uma conta de serviço do 1Password: a variável `OP_SERVICE_ACCOUNT_TOKEN` no ambiente do usuário do Windows. Só confira se ela existe; nunca leia nem mostre o valor.
- **Colar nas configurações do overlay** (ícone de ajustes): fica criptografada pelo Windows.
- **Variável `ANTHROPIC_API_KEY`** ou `ant auth login`.

## 3. Path of Building 2 (recomendado)

1. Baixe o instalador oficial em https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases (arquivo `PathOfBuildingCommunity-PoE2-Setup.exe`). Confira o SHA-256 com o `digest` do asset (`gh release view -R PathOfBuildingCommunity/PathOfBuilding-PoE2 --json assets`). A pessoa roda o instalador e clica nas telas dele.
2. No PoB2, a pessoa importa o personagem (Import/Export Build › Import from website, com o login dela na GGG) e salva com Ctrl+S. Não faça esse login por ela.
3. Confira que a build apareceu em `Documentos\Path of Building (PoE2)\Builds` e clique em **Do PoB2** no overlay.

## 4. Jogo

No PoE2: Opções › Gráficos › Modo de exibição: **Tela cheia em janela**. Em tela cheia exclusiva o overlay não aparece.

## 5. Menu Iniciar e abertura automática

Rode num terminal normal do Windows (não num app isolado, senão os atalhos ficam numa cópia virtual da pasta do usuário):

```powershell
npm run shortcut       # "PoE2 Overlay" no menu Iniciar
npm run autostart      # inicia com o Windows, escondido, e aparece quando o jogo abre
```

Para desligar: `npm run autostart:off`.

## 6. Conferir

1. Abra "PoE2 Overlay" pelo menu Iniciar.
2. A mensagem de boas-vindas mostra os atalhos ativos. O padrão é **Ctrl + ' (aspas)** para mostrar/esconder e **Ctrl+Shift+S** para o print.
3. Carregue um personagem: código de exportação do Path of Building 2, link `pobb.in` / `poe.ninja/poe2/pob/...`, ou o "Import Code for Path of Building" da página do personagem no poe.ninja.
4. Clique em "Analisar personagem" e confira que a resposta chega.

Se algo falhar, use a skill `diagnosticar-overlay`.

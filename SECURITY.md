# Segurança

## Como reportar uma vulnerabilidade

**Não abra issue pública para falha de segurança.** Use o reporte privado do GitHub:
aba **Security** do repositório › **Report a vulnerability** (GitHub private vulnerability
advisory). Descreva o problema, como reproduzir e o impacto. A resposta vem assim que
possível; é um projeto mantido por uma pessoa, sem prazo garantido.

Se você vazou a sua própria chave da Anthropic num issue, log ou print, revogue-a na hora no
[Console da Anthropic](https://console.anthropic.com/settings/keys) e crie outra.

## Versões com suporte

Só a versão mais recente da branch `main` recebe correções.

## O que o overlay faz no seu PC (modelo de ameaça)

O overlay roda com o seu usuário do Windows, **sem privilégio de administrador**. Ainda
assim, ele tem acesso a coisas sensíveis, e vale saber quais:

| O quê | Como | Risco e proteção |
|---|---|---|
| **Chave da API da Anthropic** | Lida do 1Password CLI (`op read <referência>`), da variável `ANTHROPIC_API_KEY`, do login do `ant` ou colada na aba Ajustes | Colada, fica criptografada com o `safeStorage` do Electron (DPAPI do Windows, atrelada ao seu usuário) em `%APPDATA%\poe2-overlay\config.json`. Pela 1Password, só a referência `op://...` fica em `config.local.json` (ignorado pelo Git); a chave fica só na memória. Qualquer programa rodando como você consegue, em tese, pedir ao Windows para descriptografar. |
| **Token da conta de serviço do 1Password** | Se `OP_SERVICE_ACCOUNT_TOKEN` não estiver no ambiente do processo, o app lê o valor em `HKCU\Environment` (variável de usuário do Windows) e passa só para o processo `op` | O token dá acesso aos cofres que a conta de serviço enxerga. Dê a ela acesso **só ao cofre/item da chave**, nada mais. O overlay nunca grava nem mostra esse token. |
| **Tela e área de transferência** | Print da tela (Ctrl+Shift+S, imagens coladas) e leitura da área de transferência para detectar código de build | Prints e imagens vão para a API da Anthropic junto com a mensagem. Não tire print com dados pessoais na tela. |
| **Mouse e teclado** | A importação de personagens comanda a janela do PoB2 (cliques e teclas via `user32.dll`) e instala um hook de baixo nível que bloqueia a sua entrada por alguns segundos | Esc cancela; a trava se solta sozinha em no máximo 30 s. Só age na janela do Path of Building 2. |
| **Arquivos** | Lê builds do Path of Building 2; grava `.filter` e `.build` na pasta do PoE2 | Só grava esses dois tipos, **sempre depois da sua aprovação** num cartão de diff, e guarda cópia da versão anterior em `%APPDATA%\poe2-overlay\backups`. Não lê nem altera nenhum outro arquivo do jogo. |
| **Rede** | API da Anthropic; `pobb.in` e `poe.ninja` (só o link que você colar); dados públicos de trade da GGG, RePoE e NeverSink (só nos scripts `npm run build-*`); Hugging Face (download único do modelo Whisper) | O áudio do microfone é transcrito **no PC** e não sai dele. Não usa o OAuth do PoB2 nem APIs protegidas do poe.ninja. |
| **Janela (Electron)** | `contextIsolation`, `sandbox` e `nodeIntegration: false` no renderer | O texto do assistente é renderizado como Markdown; um XSS no renderer ficaria limitado ao que o `preload.js` expõe. |

## Boas práticas para quem contribui

- Nunca commite chaves, tokens, `config.local.json`, `config.json` nem referências `op://`
  reais. Use exemplos genéricos (`op://cofre/item/campo`, `sk-ant-...`).
- Não leia nem imprima `OP_SERVICE_ACCOUNT_TOKEN` em logs, testes ou mensagens de erro.
- Não adicione leitura de arquivos do jogo além de `.filter` e `.build` (regra da GGG).

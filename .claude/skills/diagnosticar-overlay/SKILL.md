---
name: diagnosticar-overlay
description: Diagnostica e corrige problemas do PoE2 Overlay - atalho que não abre, overlay que não aparece por cima do jogo, erro de chave da API ou do 1Password, Windows Hello travando cliques, build "não reconhecida", abertura automática que não funciona. Use quando a pessoa disser que o overlay não funciona, não abre, não aparece ou mostra erro.
---

# Diagnosticar o PoE2 Overlay

Comece pelo sintoma que a pessoa descreveu. Confira antes de mudar algo, e só encerre processos que você mesmo iniciou ou que a pessoa pediu.

## O atalho não faz nada

1. O overlay está aberto? `Get-Process electron` (ou procure "PoE2 Overlay" na bandeja/tarefas). Se não, abra pelo menu Iniciar.
2. Qual atalho ficou ativo? A mensagem de boas-vindas mostra. As listas estão em `HOTKEY_TOGGLE` e `HOTKEY_SCREENSHOT` em `src/main.js`; o app registra o primeiro livre.
3. Conflitos conhecidos: Ctrl+Shift+Space costuma estar em uso por outro programa; a Steam captura F1. O padrão é `Control+\`` (no teclado ABNT2 é a tecla de aspas à esquerda do 1, VK_OEM_3).
4. Para testar um atalho sem o jogo, registre-o num script Electron mínimo e simule a tecla com `keybd_event` (Ctrl = 0x11, aspas ABNT2 = 0xC0).

## O overlay não aparece por cima do jogo, ou o jogo minimiza quando ele abre

- O jogo precisa estar em **Tela cheia em janela**. Confira em `Documentos\My Games\Path of Exile 2\poe2_production_Config.ini`: `fullscreen=true` com `borderless_windowed_fullscreen=false` é tela cheia exclusiva, e nesse modo o Windows minimiza o jogo sempre que o overlay pega o foco. O overlay avisa isso no chat. Peça para a pessoa mudar no jogo (Opções › Gráficos › Modo de exibição); não edite o .ini com o jogo aberto, porque o jogo regrava o arquivo ao fechar.
- Se a abertura automática não funcionou: o atalho de inicialização existe em `shell:startup` e aponta para `electron.exe "<pasta>" --background`? O processo do jogo bate com `/^"PathOfExile[^"]*\.exe"/` em `tasklist /FO CSV /NH`?

## Erro de chave / 1Password

- `op` instalado e no PATH? `op --version`.
- A referência em `config.local.json` (ou nas configurações) existe? Teste com `op read` medindo só o tamanho, nunca mostrando o valor.
- Windows Hello abrindo e travando os cliques: configure a conta de serviço (`OP_SERVICE_ACCOUNT_TOKEN` no ambiente do usuário). O app lê essa variável do registro (HKCU\Environment) mesmo se foi aberto antes dela existir. Só confira se ela existe.

## "Não reconheci isso como build"

- Aceita: código de exportação do PoB2, `pobb.in/<id>`, `poe.ninja/poe2/pob/<id>`, ou XML do PoB.
- Link da página do personagem no poe.ninja não carrega direto: copie o campo "Import Code for Path of Building" da página.
- Nome de conta ou de personagem não funciona: a GGG exige OAuth registrado para ler perfis.

## Memória ou skill de build estranha

- Os dados ficam em `%APPDATA%\poe2-overlay\knowledge.json` (memórias, skills e qual está ativa). A tela de ajustes do overlay mostra e apaga tudo.
- Se o assistente segue uma regra que a pessoa não quer mais, confira a skill ativa e as memórias antes de mexer no código.

## Depois de corrigir

Rode `npm test`, peça para a pessoa reabrir o overlay pelo menu Iniciar e confirme o sintoma original.

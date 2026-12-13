# PoE2 Overlay — assistente de build com Claude

[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)
![Plataforma: Windows](https://img.shields.io/badge/plataforma-Windows%2010%2F11-0078d4.svg)
[![Release](https://img.shields.io/github/v/release/SamuelGFDias/poe2-overlay?label=release)](https://github.com/SamuelGFDias/poe2-overlay/releases/latest)
[![CI](https://github.com/SamuelGFDias/poe2-overlay/actions/workflows/ci.yml/badge.svg)](https://github.com/SamuelGFDias/poe2-overlay/actions/workflows/ci.yml)

Janela transparente que fica por cima do Path of Exile 2 com um chat de IA (Claude). Ela lê o seu personagem pelo Path of Building 2 ou por um print da tela e sugere melhorias na árvore de passivas, nas gemas e nos equipamentos. Também edita os seus filtros de loot e monta planos para o Planejador de Arquétipo do jogo, sempre com a sua aprovação.

O app **não mexe no cliente do jogo**: é uma janela separada, como os overlays de preço. Assim não viola os termos da GGG.

> Este produto não é afiliado nem endossado pela Grinding Gear Games de forma alguma. *(This product isn't affiliated with or endorsed by Grinding Gear Games in any way.)* Path of Exile é marca da Grinding Gear Games.

*English summary: a Windows overlay for Path of Exile 2 with a Claude chat that reads your character from Path of Building 2, suggests passive-tree paths, edits loot filters and writes Build Planner plans. The app and docs are in Brazilian Portuguese; issues in English are welcome. You need your own Anthropic API key (usage is billed by Anthropic).*

| Chat | Personagem | Conhecimento | Ajustes |
|---|---|---|---|
| <img src="docs/chat.png" width="220" alt="Chat com sugestão de passivas e proposta de filtro"> | <img src="docs/personagem.png" width="220" alt="Aba Personagem com status e resistências"> | <img src="docs/conhecimento.png" width="220" alt="Aba Conhecimento com skills e memória"> | <img src="docs/ajustes.png" width="220" alt="Aba Ajustes"> |

<sub>Telas com dados de exemplo. No jogo, a janela fica por cima do Path of Exile 2, com a transparência que você escolher.</sub>

## Sumário

- [Requisitos](#requisitos)
- [Instalação](#instala%C3%A7%C3%A3o)
- [Chave da API da Anthropic](#chave-da-api-da-anthropic)
- [Primeira vez](#primeira-vez)
- [Como carregar o personagem](#como-carregar-o-personagem)
- [Limitações conhecidas](#limita%C3%A7%C3%B5es-conhecidas)
- [Custos e modelo](#custos-e-modelo)
- [Contribuir, segurança e licença](#contribuir-seguran%C3%A7a-e-licen%C3%A7a)

## Requisitos

- **Windows 10 ou 11** (o overlay usa APIs do Windows; não roda em Linux nem macOS).
- **[Node.js](https://nodejs.org/) 20 ou mais novo** e **[Git](https://git-scm.com/)**.
- **Path of Exile 2** em **Tela cheia em janela** (veja [Primeira vez](#primeira-vez)).
- **Uma chave da API da Anthropic**, com crédito na conta. Cada mensagem é cobrada por uso pela Anthropic.
- Recomendado: **[Path of Building 2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases)** instalado, para o overlay ler o personagem com os status calculados.
- Opcional: **[1Password CLI](https://developer.1password.com/docs/cli/)** (`op`), para guardar a chave no 1Password.

## Instalação

### Pelo instalador (recomendado)

1. Baixe o `PoE2-Overlay-Setup-X.Y.Z.exe` da [última release](https://github.com/SamuelGFDias/poe2-overlay/releases/latest) e execute. Ele instala só para o seu usuário, sem pedir administrador, e cria os atalhos no menu Iniciar e na área de trabalho.
2. O instalador ainda não é assinado digitalmente, então o Windows pode mostrar "O Windows protegeu o seu PC". Clique em **Mais informações** › **Executar assim mesmo**. Se quiser conferir o arquivo, compare o hash com o `SHA256SUMS.txt` da release:
   ```powershell
   Get-FileHash .\PoE2-Overlay-Setup-*.exe -Algorithm SHA256
   ```
3. Abra o PoE2 Overlay e cole a sua chave da API em **Ajustes** (veja [Chave da API da Anthropic](#chave-da-api-da-anthropic)).

Para abrir junto com o Windows (e aparecer sozinho quando o jogo abrir), clique com o botão direito no ícone do overlay perto do relógio e marque **Abrir com o Windows**. Para atualizar, instale a versão nova por cima. Para desinstalar, use **Configurações do Windows › Aplicativos**; as configurações, conversas e o modelo de voz ficam em `%APPDATA%\poe2-overlay` (apague a pasta se quiser removê-los também).

### Pelo código

Para quem vai mexer no projeto ou prefere rodar do código:

```powershell
git clone https://github.com/SamuelGFDias/poe2-overlay.git
cd poe2-overlay
npm install
npm start
```

Para abrir pelo menu Iniciar e junto com o jogo, veja [Abrir pelo menu Iniciar e junto com o jogo](#abrir-pelo-menu-iniciar-e-junto-com-o-jogo). Para atualizar: `git pull` e `npm install` de novo. Para desinstalar: `npm run autostart:off`, apague o atalho "PoE2 Overlay" do menu Iniciar, a pasta do projeto e, se quiser apagar também configurações, conversas e modelo de voz, a pasta `%APPDATA%\poe2-overlay`.

Quem usa o [Claude Code](https://claude.com/claude-code) pode abrir a pasta do projeto e pedir "configura o overlay para mim": a skill `configurar-overlay` faz esses passos e confere cada um (veja [Skills de IA](#skills-de-ia-para-configurar-manter-e-contribuir)).

## Chave da API da Anthropic

Crie uma chave em [console.anthropic.com](https://console.anthropic.com/settings/keys) e escolha **uma** destas formas (o app tenta nesta ordem de preferência):

1. **Colar na aba Ajustes** (mais simples): a chave fica guardada criptografada pelo Windows (DPAPI) em `%APPDATA%\poe2-overlay\config.json`, fora da pasta do projeto.
2. **1Password**: copie o exemplo e ponha a referência do item onde a chave está guardada:
   ```powershell
   Copy-Item config.local.example.json config.local.json
   ```
   ```json
   { "apiKeyRef": "op://cofre/item/campo" }
   ```
   Troque `cofre`, `item` e `campo` pelos nomes do seu cofre, item e campo. Esse arquivo guarda só a referência e é ignorado pelo Git; a chave é lida com `op read` quando o app abre e fica só na memória. Detalhes abaixo, no passo 3 de [Primeira vez](#primeira-vez).
3. **Variável de ambiente** `ANTHROPIC_API_KEY` ou o login do `ant auth login`.

**Nunca** commite a chave nem a cole em issues. Se ela vazar, revogue no Console da Anthropic e crie outra.

## Primeira vez

1. No PoE2: **Opções › Gráficos › Modo de exibição: Tela cheia em janela**. O jogo tem dois modos de tela cheia, e só esse funciona com o overlay (testado com o jogo aberto):

   | Modo no jogo | Com o overlay |
   |---|---|
   | **Tela cheia em janela** (Windowed Fullscreen) | Funciona: o overlay aparece por cima e o jogo continua aberto atrás. |
   | **Tela cheia** (exclusiva) | Não funciona: o jogo minimiza quando o overlay abre, porque o Windows minimiza jogos nesse modo sempre que outra janela pega o foco. |

   O visual do jogo é o mesmo nos dois modos. Se o jogo estiver em tela cheia exclusiva, o overlay avisa no chat.
2. Instale as dependências e abra o app:
   ```powershell
   npm install
   npm start
   ```
3. Chave da API da Anthropic, em uma destas formas:
   - **1Password (recomendado)**: copie `config.local.example.json` para `config.local.json` e ponha nele a referência da chave (por exemplo `op://cofre/item/campo`). Esse arquivo guarda só a referência e não vai para o Git. Quando o app abre, ele lê a chave com o 1Password CLI (`op read`), e a chave nunca é gravada em arquivo. Com a conta de serviço do 1Password (`OP_SERVICE_ACCOUNT_TOKEN` no ambiente do usuário do Windows), ele lê a chave sem pedir Windows Hello, mesmo se for aberto por um terminal antigo. Sem conta de serviço, o 1Password pede aprovação, e o overlay só aparece depois que você aprova, para não ficar na frente da janela do Windows Hello. Também dá para colar outra referência `op://...` nas configurações.
   - Colar a chave na aba **Ajustes**: ela fica guardada criptografada pelo Windows.
   - A variável `ANTHROPIC_API_KEY` ou o login do `ant auth login`.

## Abrir pelo menu Iniciar e junto com o jogo

No app instalado, os atalhos já vêm do instalador e a opção fica no menu do ícone perto do relógio. Rodando do código:

```powershell
npm run shortcut       # cria "PoE2 Overlay" no menu Iniciar
npm run autostart      # também inicia com o Windows, escondido, e aparece sozinho quando o PoE2 abre
npm run autostart:off  # desliga a inicialização com o Windows
```

No modo automático, o overlay confere a cada 4 segundos se o jogo (`PathOfExile*.exe`, inclusive a versão da Steam) está aberto. Ele aparece cerca de 8 segundos depois que o jogo abre, sem tirar o foco do jogo, e se esconde quando o jogo fecha.

## Área de notificação (perto do relógio)

O overlay fica sempre com um ícone na área de notificação do Windows (a setinha **^** perto do relógio, se estiver escondido).

- **Clique no ícone**: mostra o overlay.
- **Botão direito no ícone**: Mostrar, Esconder ou **Sair do PoE2 Overlay**.
- O **X** do topo (e o Esc) só esconde o overlay; ele continua rodando e respondendo ao atalho. Para fechar de verdade (por exemplo, para abrir uma versão nova), use **Sair** no ícone.

Dica: para o ícone ficar sempre visível, arraste-o da setinha **^** para a barra de tarefas.

## Atalhos

| Atalho | O que faz |
|---|---|
| Ctrl + ' (aspas, à esquerda do 1) | Mostra ou esconde o overlay |
| Ctrl+Shift+S | Tira print da tela (abra antes a tela do personagem ou a árvore) e anexa à próxima mensagem |
| Esc | Esconde o overlay |

Se outro programa já usar o atalho padrão, o overlay usa o próximo livre: Ctrl+Shift+Space, Ctrl+Alt+Space ou Ctrl+Shift+F1 (a Steam costuma capturar o F1) para mostrar/esconder, e Ctrl+Alt+S ou Ctrl+Shift+F2 para o print. A mensagem de boas-vindas mostra quais ficaram ativos.

## As abas

Embaixo ficam cinco abas; no topo, só print, nova conversa e fechar.

- **Chat**: a conversa. Uma faixa no topo mostra o personagem e a resistência mais fraca; clicar nela abre a aba Personagem. Os atalhos ficam acima do campo.
- **Personagem**: vida, ES, DPS, passivas e as resistências em barras (em vermelho abaixo de 30%), os personagens da sua conta, o botão **Do PoB2** e o campo para colar código ou link.
- **Conhecimento**: skills de build, skills do overlay e memória.
- **Histórico**: conversas anteriores.
- **Ajustes**: provedor de IA e como conectar, chave da API, modelo, esforço, transparência do fundo (de 30% a 100% de opacidade, no fundo e nos cartões; o texto e os botões dourados continuam sólidos), idioma, penalidade de resistência e experiência. Cada mudança vale na hora, sem botão Salvar.

## Como carregar o personagem

O PoE2 não libera mais o perfil público sem login OAuth registrado na GGG, então o overlay usa uma destas opções:

- **Path of Building 2 instalado (recomendado)**: instale o PoB2 ([GitHub oficial](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases)), importe o personagem nele (*Import/Export Build* › *Import from website*, entrando com a sua conta da GGG) e salve com **Ctrl+S**. O overlay lê a build salva em `Documentos\Path of Building (PoE2)\Builds` (ou na pasta escolhida no PoB2):
  - o botão **Do PoB2** carrega a build salva mais recente;
  - com o overlay aberto, toda vez que você salva no PoB2 ele recarrega sozinho e avisa no chat. Para atualizar o personagem depois de jogar, reimporte no PoB2 e salve.

  O login na GGG é feito pelo próprio PoB2; o overlay não usa esse login, só lê o arquivo.

  **Aba Personagem › Personagens da sua conta (importa sem você abrir o PoB2):** o overlay comanda a janela do PoB2 por você, com os mesmos cliques que você faria. Quem fala com a GGG continua sendo o PoB2, com o login dele.
  1. Clique em **Personagens** › **Atualizar lista**. O overlay sai da frente, abre o PoB2, aperta *Start* na importação e mostra os seus personagens de todas as ligas: nome, ascendência, nível e liga. O último jogado fica destacado. Leva uns 7 a 8 segundos, quase tudo o próprio PoB2 abrindo.
  2. Clique em **Importar** no personagem. O PoB2 escolhe a liga *All*, procura o personagem pelo nome, importa árvore, jewels, itens e gemas, confirma o aviso, salva (Ctrl+S) e fica minimizado. O overlay volta já com a build nova em cerca de **5 segundos**.

  O PoB2 fica aberto e minimizado entre as importações, para não gastar tempo abrindo de novo. Atualizar a lista com ele já aberto faz ele fechar e reabrir, porque o PoB2 só busca a lista uma vez por vez que abre.

  Durante esses segundos **o mouse e o teclado ficam travados**: o PoB2 desenha a própria tela e só aceita cliques com o mouse de verdade, então o cursor vai até cada botão e volta para onde estava, e um clique seu no meio tiraria o foco dele. Só os cliques da automação passam. **Esc cancela na hora** (nada é salvo), e a trava se solta sozinha em no máximo 30 segundos, mesmo se algo travar. Se mesmo assim um passo falhar, o overlay tenta de novo: traz o PoB2 de volta para a frente, repete o clique de importar e escolhe o personagem de novo se veio outro. Também confere se o Ctrl+S gravou o arquivo e aperta de novo se não. Antes de salvar, o overlay confere se o PoB2 importou o personagem escolhido e não salva nada se vier outro. Se algo der errado, o chat explica: falta de login da GGG no PoB2 (*Import/Export Build* › *Authorize with Path of Exile*), um aviso aberto na janela dele ou uma build que ainda não tem arquivo salvo. A lista vem do arquivo `poe_api_response.json` que o PoB2 grava na pasta dele depois de cada busca; o overlay não lê o login do PoB2. Se uma atualização do PoB2 mudar a tela de importação, os cliques podem errar. Nesse caso use o PoB2 à mão e salve, que o overlay carrega igual.
- **Código ou link do Path of Building 2**: importe o personagem no PoB2, clique em *Export* › *Generate* e cole o código (ou um link `pobb.in/...` / `poe.ninja/poe2/pob/...`) no campo do topo. Se o código já estiver copiado, o overlay oferece carregar sozinho.
  O PoB2 traz os status calculados (vida, resistências, DPS), então é a opção mais precisa.
- **Página do personagem no poe.ninja** (`poe.ninja/poe2/builds/<liga>/character/<conta>/<personagem>`): o link em si não carrega, mas a página tem o campo *Import Code for Path of Building*. Copie esse código e cole no overlay. Funciona com personagens que aparecem no ranking do poe.ninja.
- **Print da tela** (Ctrl+Shift+S): o Claude lê a imagem. Não precisa de nada instalado, mas é menos preciso e só pega o que está na tela, então às vezes precisa de vários prints. Os prints ficam em miniatura acima do campo de mensagem até você enviar: o **X** em cada um remove aquele print (para trocar por um melhor, remova e tire outro), e **Remover todos** limpa a lista.

Com o campo vazio, o botão **Carregar** usa o que estiver na área de transferência. Se o que foi colado não for uma build, a mensagem de erro diz o motivo (campo vazio, nome de personagem, link de outro site, link da página do personagem no poe.ninja).

**Personagem na campanha ou fora do ranking:** o poe.ninja só tem personagens do ranking da liga. Para o seu personagem atual, use o Path of Building 2 (*Import/Export Build* › importar da sua conta, que o PoB2 faz com o login dele na GGG) e cole o código exportado, ou use o print da tela.

A última build carregada volta sozinha quando o app abre.

### Resistências na campanha

O PoE2 tira resistência elemental (Fogo, Frio e Elétrica) conforme você avança: 0% no Ato 1 até -60% no fim do jogo. O PoB2 guarda essa escolha na aba *Configuration* (*Elemental Resistance penalty*) e, se a build não define nada, calcula com -60%. Por isso um personagem no começo da campanha aparecia com resistências negativas.

- Se a build define a penalidade no PoB2, o overlay usa a dela. Mude no PoB2, salve, e o overlay acompanha.
- Se a build não define, vale a escolha da aba **Ajustes** › **Onde você está** (penalidade de resistência) (padrão: Ato 1, sem penalidade).
- O assistente recebe as duas leituras lado a lado, por exemplo: `agora: Fogo 7% ... | no fim do jogo: Fogo -53%`.

Os valores por ato vêm do PoB2 0.25.0. Se a GGG mudar, dá para pôr outro número em `resistPenalty` no `config.json` do overlay. Nenhum outro status é recalculado.

## Limitações conhecidas

- **Só funciona com o jogo em Tela cheia em janela.** Em tela cheia exclusiva nenhuma janela fica por cima do jogo, e ele minimiza quando o overlay pega o foco. Na primeira abertura o overlay mostra essa dica. Ele não lê nem altera nenhum arquivo do jogo: as regras da GGG proíbem apps que mexem nos arquivos do jogo e permitem só ler tela, área de transferência e log, uma vez por tecla apertada.
- **Não lê o personagem sozinho.** Os dados do personagem na GGG exigem um app OAuth registrado por eles, e não reusamos o login do Path of Building. Por isso é preciso colar o código do PoB2 / poe.ninja ou mandar um print.
- **Link da página do personagem no poe.ninja não carrega direto.** A API que a página usa é protegida contra acesso automático; copie o código de importação da página (veja acima).
- **Atalhos podem estar ocupados.** O Ctrl+Shift+Space pode estar em uso por outro programa e a Steam captura o F1; por isso o padrão é Ctrl + aspas, com reservas.
- **Abertura automática com o jogo:** a detecção do processo do jogo foi testada, mas o aparecimento automático ainda não foi validado com o jogo aberto.
- **A análise depende dos dados do PoB2.** Os status vêm do cálculo do PoB2 salvo no código; mudanças feitas no jogo depois do export não aparecem até exportar de novo.
- **Custa por uso** da API da Anthropic (veja Custos).
- **Comandos de instalação no Windows:** o `npm run shortcut` e o `npm run autostart` usam PowerShell por meio do Node (não precisa liberar scripts `.ps1`). Rode-os num terminal normal, fora de apps isolados.

## O que o chat faz

- Analisa o personagem (defesas, resistências, dano, sinergia de gemas).
- Sugere os próximos pontos da árvore usando a árvore real do PoE2: acha notáveis e keystones perto da sua árvore, conta os pontos e mostra o caminho nó por nó.
- Procura nós por nome ou status ("energy shield", "minion", "Eldritch Battery").

## Idioma do jogo

Na aba **Ajustes**, **Idioma do jogo** (padrão: Português) faz o assistente citar itens, bases, gemas, únicos, moedas e modificadores com o nome oficial em português, como aparecem no jogo, com o nome em inglês entre parênteses na primeira vez (o PoB2 e os filtros usam inglês).

- Os nomes vêm dos dados públicos de trade da GGG em inglês e português (`data/i18n-pt.json`). O bloco do personagem já leva o glossário das gemas, itens e modificadores dele, e o assistente consulta os outros com a ferramenta `traduzir_nomes`.
- Passivas da árvore: os notáveis que uma joia pode atribuir têm o nome oficial (ex.: Spiral into Insanity = Cair em Loucura). Os outros não têm nome em português nesses dados; aí o assistente avisa, descreve o nó pelo efeito traduzido e diz uma palavra do efeito para digitar no **Procurar Aqui** da árvore (ex.: "elementais" para o Elemental Force).
- Nos arquivos `.filter` os nomes ficam em inglês.
- Depois de um patch: `npm run build-i18n` atualiza os nomes.

## Filtros de loot e Planejador de Arquétipo

O assistente lê e edita os seus filtros de loot e monta planos para o **Planejador de Arquétipo** do jogo (o Build Planner da GGG, que destaca na árvore os nós do plano). É só pedir: "deixa as bases de cetro maiores no meu filtro necromancer" ou "monta um plano da árvore até o nível 30".

- **Nada é gravado sem você aprovar.** O assistente mostra um cartão com o resumo e as mudanças linha a linha, com os botões **Aplicar** e **Descartar**. O filtro passa por uma conferência de sintaxe antes de chegar ao cartão.
- **Cópia de segurança:** antes de gravar por cima, a versão anterior vai para a pasta `backups` do overlay (`%APPDATA%\poe2-overlay\backups`).
- **Filtro:** fica em `Documentos\My Games\Path of Exile 2\<nome>.filter`. Depois de aplicar, no jogo: Opções › Jogo › Loot Filter › **Reload**.
- **Plano:** fica em `Documentos\My Games\Path of Exile 2\BuildPlanner\Overlay - <nome>.build`, no formato oficial da GGG. Cada nó pode ter a faixa de nível em que deve ser pego e uma nota que aparece ao passar o mouse. Os nós já pegos e as gemas do personagem entram junto. No jogo, escolha o plano na lista do planejador (o jogo percebe arquivos novos nessa pasta).
- **Alterar e excluir planos:** peça no chat ("tira o Raw Power do meu plano", "apaga o plano Lich"). O assistente lista e lê os planos da pasta, e o cartão mostra as diferenças (ou o plano a excluir) antes de você clicar em **Aplicar** ou **Excluir**; o arquivo anterior vai para as cópias do overlay. Só os planos `Overlay - ...` mudam: os outros (do jogo ou de outras ferramentas) são padrões, e o assistente oferece criar uma cópia.
- **Skills do overlay** (pasta `skills/`): antes de propor, o assistente lê a skill certa: `filtros-de-loot.md` (adaptada da skill `poe2-loot-filter`: fluxo, regras e sintaxe) ou `planejador-de-arquetipo.md` (como escolher nós, faixas de nível e notas). Sem ler, o overlay recusa a proposta.
- **Nomes conferidos:** classes, bases e nomes de afixo do filtro são checados contra `data/filter-data.json` (RePoE e filtro do NeverSink, as mesmas fontes da skill do Claude Code), e o assistente consulta esses dados com a ferramenta `dados_filtro`. Depois de um patch: `npm run build-filter-data`.
- O overlay só mexe nesses dois tipos de arquivo. A configuração do jogo e o resto da pasta continuam intocados.

Obs.: o "Export" do PoB2 0.25.0 para o planejador grava nomes de nó em vez dos ids do jogo (ex.: `RANGER`), e o jogo recusa com "Unrecognised passive key". Os planos do overlay usam os ids certos (ex.: `witch_sorceress_notable1`) e deixam de fora o nó de início da classe.

## Anexar imagens

Três jeitos de anexar uma imagem: **Ctrl+V** no chat (por exemplo um recorte do Win+Shift+S), o botão **+** à esquerda do campo de mensagem (escolhe arquivos do computador) ou **arrastar** a imagem para o chat. Ela vai anexada, como o print, junto com a próxima mensagem (até 5 por vez).

## Copiar respostas e prompts

Cada resposta tem um botão **Copiar** no canto de baixo, que copia o texto inteiro como o assistente escreveu. Cada bloco de código ou de prompt tem o seu próprio **Copiar**, que copia só o que está dentro do bloco. Para pedir um prompt pronto (por exemplo, para mandar ao Claude Code), é só pedir: o assistente põe o prompt num bloco separado.

## O que aparece enquanto ele responde

Acima do campo de mensagem, uma linha de status com três pontinhos animados mostra o que o assistente está fazendo: "Lendo o print", "Lendo o seu personagem", "Pensando", "Olhando os notáveis perto da sua árvore", "Escrevendo a resposta". No Opus 5.5 e no Sonnet 5.5, quando o modelo escreve uma nota curta de progresso entre uma consulta e outra (o que achou e o que vai fazer), ela aparece nessa linha. O raciocínio completo continua oculto.

## Falar em vez de digitar

O botão de **microfone** ao lado de Enviar transcreve a sua fala com o Whisper rodando **no seu PC**: é grátis, funciona sem internet depois da primeira vez e o áudio não sai do computador. Clique para gravar, clique de novo para parar (para sozinho depois de 90 s); o texto entra no campo para você revisar e enviar.

- Na primeira vez ele baixa o modelo (`onnx-community/whisper-small`, cerca de 250 MB) para `%APPDATA%\poe2-overlay\models`; a linha de status mostra o progresso.
- Cada fala leva alguns segundos para virar texto, dependendo do processador.
- Se o microfone não funcionar, confira em Configurações do Windows > Privacidade e segurança > Microfone se "Permitir que aplicativos da área de trabalho acessem o microfone" está ligado.
- Alternativa sem nada instalado: clique no campo de mensagem e use o ditado do Windows (**Win + H**).

## Fila de mensagens

Enquanto o assistente responde, você pode continuar mandando mensagens (Enter ou os botões rápidos): elas entram numa fila mostrada acima do campo de mensagem e são enviadas uma por uma assim que cada resposta termina. O **X** tira uma mensagem da fila. Se uma resposta der erro, a fila para e espera você. Nova conversa ou abrir uma conversa antiga limpa a fila.

## Histórico de conversas

A aba **Histórico** mostra as conversas anteriores (as 40 mais recentes), com data, quantidade de mensagens e o personagem da época. **Abrir** volta para a conversa e você continua de onde parou; **Apagar** remove. Cada conversa é salva depois de cada resposta em `%APPDATA%\poe2-overlay\conversations`. Ao reabrir, o personagem daquela conversa volta junto; se quiser usar o personagem atualizado, carregue a build de novo.

## Nível de experiência

Na aba **Ajustes**, **Sua experiência** muda o quanto o assistente explica:

| Nível | Como ele responde |
|---|---|
| Iniciante | Cada sugestão vem com o passo a passo (tecla, aba ou botão no jogo e no PoB2), explica os termos do jogo e dá no máximo 3 ações por vez |
| Intermediário | Passo a passo só do que não é rotina, sem explicar termos básicos |
| Experiente | Só as dicas, com números e trocas, sem tutorial |
| Não informado | Ele deduz pelo jeito que você escreve ou pergunta uma vez e guarda a resposta |

Também dá para dizer no chat ("sou iniciante"). Em qualquer nível, "como faço isso?" traz o passo a passo completo. Esse jeito de ensinar vem embutido e vale junto com as suas skills de build. O assistente também sabe onde ficam as coisas no PoB2: por exemplo, a habilidade principal se escolhe na caixa **Main Skill** do painel esquerdo, e depois se salva com Ctrl+S.

## Memória e skills de build

O assistente aprende o seu jeito de jogar e guarda isso no seu PC (`%APPDATA%\poe2-overlay\knowledge.json`), valendo em todas as conversas:

- **Memória**: diga algo que deve valer sempre ("lembra que eu jogo hardcore", "não gosto de builds de crítico") e ele salva. Se ele notar um padrão (por exemplo, você sempre recusa sugestões de crítico), ele pergunta se deve lembrar e só salva se você concordar.
- **Skills de build**: guias reutilizáveis com o seu estilo, por exemplo "Lich de minions barato" com objetivo, prioridades de defesa e dano, notáveis e gemas desejados ou proibidos, ordem de progressão e orçamento. Clique em **Criar skill de build**: o assistente faz as perguntas, mostra um resumo e salva depois que você aprovar. A skill ativa orienta todas as sugestões e aparece embaixo do personagem. Para mudar ou excluir uma skill, peça no chat (ou clique em **Alterar** na aba Conhecimento): a mudança aparece num cartão com as diferenças e só vale quando você clicar em **Aplicar** (ou **Excluir**).
- As skills do overlay (filtros e planejador) são padrões: não dá para alterar nem excluir. O botão **Copiar** pede ao assistente uma skill de build sua feita a partir delas.
- Na aba Conhecimento dá para ativar, desativar, alterar e apagar skills e apagar itens da memória.

Por dentro: a memória e a skill ativa vão para o Claude como mensagem de sistema no começo de cada conversa e quando mudam pela aba Conhecimento. O prompt fixo não muda, então o cache continua valendo. O assistente tem as ferramentas `lembrar_preferencia`, `esquecer_preferencia`, `salvar_skill`, `ler_skill`, `excluir_skill` e `usar_skill`. Chaves, senhas e dados pessoais não devem ir para a memória.

## Provedor, custos e modelo

Na aba **Ajustes** › **Provedor de IA** você escolhe quem responde no chat e como conectar. Hoje o único provedor é o **Claude (Anthropic)**, pela **chave da API**; o app já tem a estrutura para outros provedores e outras formas de conectar (o login do Claude Code está em estudo na [issue #8](https://github.com/SamuelGFDias/poe2-overlay/issues/8)).

Cada mensagem usa a API da Anthropic e é cobrada por uso. Em **Ajustes** › **Assistente** dá para escolher o modelo e o esforço:

- **Opus 5.5** (padrão): a melhor análise.
- **Sonnet 5.5**: mais barato.
- **Haiku 5.5**: bem mais barato, para perguntas rápidas.

O app usa cache de prompt para baratear as conversas longas.

## Skills de IA para configurar, manter e contribuir

A pasta `.claude/skills/` traz skills do Claude Code. Abra o Claude Code na pasta do projeto e peça em português, por exemplo "configura o overlay para mim":

- **configurar-overlay**: instalação do zero (dependências, chave pela 1Password ou outra forma, modo de vídeo do jogo, menu Iniciar e abertura com o jogo), conferindo cada passo.
- **diagnosticar-overlay**: atalho que não abre, overlay que não aparece, erro de chave ou do 1Password, build não reconhecida.
- **atualizar-arvore**: atualiza a árvore de passivas depois de patch ou liga nova e confere com os testes.
- **contribuir**: leva uma funcionalidade nova ou uma correção da ideia até o pull request ("quero adicionar X ao overlay").
- **revisar-pr**: revisa um pull request antes do merge.

As skills de colaboração não guardam as regras: elas leem o [CONTRIBUTING.md](CONTRIBUTING.md) na hora em que rodam, então quem mantém o projeto muda a política só nele. O [CLAUDE.md](CLAUDE.md) (e o [AGENTS.md](AGENTS.md), para outros agentes como Codex, Cursor e Copilot) apresenta o projeto ao agente e aponta para esses arquivos.

## Atualizar a árvore de passivas

Quando sair uma nova versão da árvore no PoB2:

```powershell
npm run build-tree
```

## Estrutura

- `src/main.js`: janela, atalhos, configurações e print da tela
- `src/assistant.js`: conversa do chat (histórico, personagem, prints) e as ferramentas da árvore
- `src/providers/`: provedores de IA (hoje só o Claude pela API, em `anthropic.js`); para adicionar um, siga o formato desse arquivo e registre em `index.js`
- `src/pob.js`: leitura de builds do Path of Building 2
- `src/tree.js`: consultas na árvore (notáveis próximos, busca, caminho)
- `src/knowledge.js`: memória e skills de build do jogador
- `src/transcriber.js`: voz para texto local (Whisper via transformers.js)
- `src/conversations.js`: histórico de conversas salvo no PC
- `src/i18n.js` e `scripts/build-i18n.js`: nomes oficiais em português (dados de trade da GGG)
- `skills/`, `src/guides.js`: skills do overlay para filtros e para o Planejador de Arquétipo
- `src/filterData.js` e `scripts/build-filter-data.js`: nomes válidos para filtros (classes, bases, afixos)
- `src/gameFiles.js`: filtros de loot e planos do Build Planner (propõe, confere, grava só com aprovação e guarda cópia)
- `src/resists.js`: penalidade de resistência por ato (lê a opção `resistancePenalty` da build do PoB2)
- `src/pobFolder.js`: leitura das builds salvas pelo Path of Building 2 instalado
- `src/pobControl.js` e `src/pobAutomation.js`: personagens da conta (aba Personagem), que comanda a janela do PoB2 (cliques e teclas via user32.dll, com o koffi) e lê a lista de personagens que ele grava
- `scripts/build-tree.js`: gera `data/tree.json` a partir dos dados do PoB2
- `test/`: testes (`npm test`)
- `scripts/ui-preview/`: prints de todas as abas com dados de exemplo (`npm run ui-preview`)
- `.claude/skills/`, `CLAUDE.md`, `AGENTS.md`: instruções e skills para agentes de IA (configurar, manter e contribuir)

Ideias para depois: rodar o motor de cálculo do PoB2 para medir o ganho de cada nó (como fazem os projetos `pob2-mcp`) e preço de itens via poe.ninja.

## Contribuir, segurança e licença

- **Contribuir:** veja o [CONTRIBUTING.md](CONTRIBUTING.md) (ambiente, testes, regras do projeto e processo de release). Mudanças por versão ficam no [CHANGELOG.md](CHANGELOG.md).
- **Segurança:** o que o overlay acessa no seu PC e como reportar uma falha estão no [SECURITY.md](SECURITY.md). Não abra issue pública para vulnerabilidades.
- **Licença:** [MIT](LICENSE) © 2026 Samuel Dias.

### Créditos e dados de terceiros

- Árvore de passivas e formato das builds: [Path of Building Community (PoE2)](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), gerados por `npm run build-tree`.
- Nomes em português: dados públicos de trade da GGG (`npm run build-i18n`).
- Classes, bases e afixos para filtros: [RePoE (fork para PoE2)](https://repoe-fork.github.io/poe2/) e o [filtro do NeverSink para PoE2](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2) (`npm run build-filter-data`).
- Voz para texto: [Whisper](https://huggingface.co/onnx-community/whisper-small) via [transformers.js](https://github.com/huggingface/transformers.js).
- Path of Exile, os nomes e os dados do jogo pertencem à Grinding Gear Games.

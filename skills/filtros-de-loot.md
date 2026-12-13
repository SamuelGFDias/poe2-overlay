# Skill do overlay: filtros de loot

Adaptada da skill `poe2-loot-filter` do Claude Code, para as ferramentas do overlay.
Objetivo: um `.filter` que destaque o que a build usa, sem esconder nada valioso por engano
e sem nomes inventados. Um nome errado faz o jogo recusar o arquivo inteiro.

## Fluxo

1. **Entenda o pedido e a build.** Classe, ascensão, mecânicas (ex.: minions + caos), fase do
   jogo (campanha ou mapas). Se faltar algo que muda o filtro, pergunte uma vez.
2. **Leia o filtro atual** com `ler_filtro` (ou `listar_filtros` para achar o nome). Respeite a
   estrutura, a ordem e os comentários do jogador. Mude só o que foi pedido.
3. **Confirme os nomes com `dados_filtro`** antes de escrever: `classes`, `bases` (filtra por
   classe, mostra nível de drop, defesa, requisitos, elemento) e `afixos` (nome do afixo para
   `HasExplicitMod`, texto do mod, onde rola). Busca em inglês: "minion", "spirit", "chaos".
4. **Escreva o arquivo inteiro** e mande com `propor_filtro` (nome sem extensão, conteúdo
   completo, resumo em português). Comente cada bloco novo em português dizendo por que existe.
5. **A conferência roda sozinha.** Se voltar erro, corrija e proponha de novo. Não diga que o
   filtro foi gravado: o jogador decide no cartão (Aplicar/Descartar) e o overlay avisa.
6. **Depois de aplicado:** no jogo, Opções › Jogo › Loot Filter, escolher o filtro e clicar em
   **Reload** (o caminho do menu pode variar; o jogo não recarrega sozinho).

## Regras que evitam os erros mais comuns

- **Primeiro bloco que casa vence.** Mais específico/valioso primeiro. `Continue` (última linha
  do bloco) faz o item seguir para os próximos blocos.
- **`Class "X"` casa por trecho; `Class == "X"` casa exato.** `Class "Staves"` também pega
  `Quarterstaves`. Prefira `==` com o nome exato. Vale para `BaseType`.
- **Destacar é seguro; esconder é arriscado.** Sem `Hide`, o que não casar aparece normal.
  Só use `Hide` se o jogador pedir, restrito (raridade + classe + nível), e nunca para moeda,
  únicos, gemas, waystones ou itens de quest.
- **Mods só valem em item identificado:** toda regra com `HasExplicitMod` leva
  `Identified True`, com a contagem colada: `HasExplicitMod >=1 "Nome"`. Raros caem quase
  sempre não identificados; avise que essas regras pegam pouco no chão.
- **Raros não identificados:** use `UnidentifiedItemTier` (2 a 5, maior é melhor) com
  `Rarity Rare`, lista de bases e `AreaLevel >= 65` no endgame.
- **Guardas:** `Corrupted False` (e `Mirrored False`) em blocos de equipamento para craft.
- **Nomes de afixo se repetem** entre tiers e mods. Confira em `dados_filtro` que o nome não
  traz junto algo indesejado.
- **Nomes sempre em inglês dentro do arquivo**, mesmo com o jogo em português. No texto para o
  jogador, use o nome em português (`traduzir_nomes`) com o inglês entre parênteses.
- **Não reaproveite filtros do PoE1:** classes e bases são outras.
- Linha acima de 4096 caracteres: divida a lista de bases em dois blocos.

## Sintaxe rápida

```
# comentário
Show                         # ou Hide, sozinho na linha
    Class == "Wands" "Foci"
    BaseType == "Withered Wand"
    Rarity Rare              # Normal, Magic, Rare, Unique; aceita >= <=
    ItemLevel >= 75          # também DropLevel, AreaLevel, Quality, StackSize, WaystoneTier
    Identified True          # também Corrupted, Mirrored
    SetTextColor 200 120 255 # R G B [A], 0-255; também SetBorderColor, SetBackgroundColor
    SetFontSize 45           # 1-45
    PlayAlertSound 1 300     # id 1-16, volume 0-300
    MinimapIcon 0 Purple Star   # tamanho 0 (maior) a 2; -1 desliga
    PlayEffect Purple        # cor [Temp] ou None
```

Cores: Red Green Blue Brown White Yellow Cyan Grey Orange Pink Purple.
Formas: Circle Diamond Hexagon Square Star Triangle Cross Moon Raindrop Kite Pentagon UpsideDownHouse.

Padrão do NeverSink (MIT) para mod identificado:
```
Show
    Mirrored False
    Corrupted False
    Identified True
    Rarity Normal Magic Rare
    Class == "Amulets"
    HasExplicitMod >=1 "of the Taskmaster"
    SetFontSize 42
```

## Resposta ao jogador

Curta: o que mudou (tabela por prioridade se forem vários blocos), o que o filtro não faz, o
que ficou sem confirmação no jogo, e o lembrete do Reload depois de aplicar.

# Skill do overlay: plano para o Planejador de Arquétipo

O Planejador de Arquétipo do jogo (Build Planner) lê arquivos `.build` da pasta
`Documentos\My Games\Path of Exile 2\BuildPlanner`. Ele destaca na árvore os nós do plano,
mostra a faixa de nível e a nota de cada nó ao passar o mouse, e lista as gemas.
O overlay monta o arquivo no formato oficial da GGG com `propor_plano_arvore`.

## Fluxo

1. **Combine o objetivo.** Exemplos: "próximos 10 níveis", "até a primeira ascensão",
   "árvore final para mapas". Pergunte só o que mudar o plano (foco de dano, defesa, minions).
2. **Parta da árvore atual.** Use `notaveis_proximos` para opções perto do que já está pego,
   `buscar_passivas` para achar um notável pelo efeito, `detalhes_dos_nos` para conferir o que
   cada nó dá e `caminho_ate_no` para o caminho. **Todo nó do caminho entra no plano**, inclusive
   os de passagem; sem eles o jogador não chega ao notável.
3. **Ordene e dê faixas de nível.** Cada nó leva `nivel_min`/`nivel_max` (quando pegar). Conte
   os pontos: cerca de 1 ponto por nível, mais os pontos de missões da campanha. Diga que a
   conta é estimativa. Ponha antes o que resolve o problema atual (ex.: resistência, vida,
   dano do skill principal).
4. **Notas curtas** (até ~100 caracteres, texto simples, sem chaves) dizendo por que pegar:
   "Mais vida para os lacaios", "Caminho até Raw Power". Não precisa de nota em todo nó de
   passagem.
5. **Ascensão:** nós de ascensão podem entrar com faixa de nível da prova correspondente.
   Só inclua os da ascensão do personagem.
6. **Proponha** com `propor_plano_arvore`: nome curto, descrição (aparece no jogo), resumo em
   etapas para o jogador ler. Os nós já pegos e as gemas do personagem entram sozinhos
   (`incluir_nos_atuais`, `incluir_gemas`). O nó de início da classe fica de fora: o jogo recusa.
7. **Não diga que foi gravado** antes do aviso do overlay. Depois de aplicado: no jogo, abrir o
   Planejador de Arquétipo e escolher o plano na lista ("Overlay - <nome>").
8. **Alterar um plano:** veja os planos com `listar_planos` e leia o escolhido com `ler_plano` (ele devolve
   os nós com os ids da árvore). Proponha de novo com o `nome_para_propor` devolvido, mantendo o que o
   jogador não pediu para mudar; o cartão mostra as diferenças e o arquivo anterior vira cópia de segurança.
9. **Excluir um plano:** use `excluir_plano`; o jogador confirma no cartão e o arquivo vai para as cópias
   do overlay.
10. **Planos padrão:** só os planos "Overlay - ..." podem ser alterados ou excluídos. Os outros (do jogo ou
    de outras ferramentas) são só leitura: para mudar um deles, leia com `ler_plano` e proponha com um nome
    novo, criando uma cópia.

## Cuidados

- Use só ids que as ferramentas devolveram; nunca invente id de nó.
- Plano grande demais confunde no jogo: prefira etapas (um plano por fase) quando passar de ~40
  nós novos.
- Passivas não têm tradução oficial nos dados do overlay: cite o nome em inglês.
- Gemas: o plano lista as gemas atuais e os suportes delas. Para sugerir gemas novas, diga no
  chat; o arquivo não recebe gemas que o personagem não tem.
- Se o jogo mostrar "???" na lista ou um erro ao carregar, peça a mensagem exata ao jogador.
  O "Export" do PoB2 0.25.0 gera nomes errados ("Unrecognised passive key"); os planos do overlay
  usam os ids certos.

## Resposta ao jogador

Etapas com faixa de nível (ex.: "Níveis 11-14: caminho até X; 15-18: Y"), quantos pontos
o plano usa, e o lembrete de escolher o plano no Planejador de Arquétipo depois de aplicar.

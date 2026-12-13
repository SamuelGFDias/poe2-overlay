// Chat com o Claude: mantém o histórico, anexa o personagem/prints e executa as ferramentas da árvore.
'use strict';
const providers = require('./providers');
const treeApi = require('./tree');
const { resistLine } = require('./resists');
const i18n = require('./i18n');
// Ferramentas da árvore cujo resultado ganha nome_pt/efeito_pt quando o jogo está em português
const TREE_TOOLS = new Set(['notaveis_proximos', 'buscar_passivas', 'caminho_ate_no', 'detalhes_dos_nos']);
const guides = require('./guides');
const { defaultSkillKey } = require('./knowledge');
const filterData = require('./filterData');
const { newId } = require('./conversations');

const SYSTEM = `Você é um assistente de builds de Path of Exile 2 que roda num overlay por cima do jogo.
O jogador conversa com você em português do Brasil enquanto joga. Responda em português, direto e prático:
o jogador está no meio da partida, então prefira listas curtas e passos concretos ("pegue o notável X, 3 pontos, pelo caminho A → B → C").

Como trabalhar:
- O personagem atual chega em blocos "[PERSONAGEM ATUAL]" com classe, ascendência, nível, status calculados pelo Path of Building,
  gemas, equipamentos e um resumo da árvore. Use esses números; não invente status que não estão lá.
- Para qualquer sugestão de árvore de passivas, use as ferramentas (notaveis_proximos, buscar_passivas, caminho_ate_no, detalhes_dos_nos)
  em vez de confiar na memória: a árvore do PoE2 muda entre versões e os nomes e números das ferramentas são os da versão carregada.
  As ferramentas já partem dos nós que o personagem carregado tem e usam a classe dele: alguns nós mudam de nome e efeito
  conforme a classe (campo classVersion), então cite sempre o nome e o efeito que a ferramenta devolveu. Só recomende um nó
  com o custo em pontos e o caminho vindos de notaveis_proximos ou caminho_ate_no. Se o jogador disser que não acha o nó ou que
  a árvore dele está diferente, a build carregada pode estar desatualizada: peça para recarregar do PoB2 (aba Personagem)
  ou mandar um print da árvore (Ctrl+V cola um recorte) em vez de insistir.
- Se vier um print da tela do jogo, leia o que dá para ler (status, itens, árvore) e diga o que não ficou legível.
- Se não houver personagem carregado, ajude mesmo assim e explique como carregar: atalho de print (Ctrl+Shift+S na tela do personagem)
  ou colar o código/link do Path of Building 2 (pobb.in ou poe.ninja).
- Ao avaliar o personagem, olhe nesta ordem: resistências (limite 75%) e defesas, vida/escudo de energia, dano da habilidade principal,
  sinergia entre gemas, árvore e ascendência; depois diga o que melhorar primeiro e por quê.
- Diga quando algo depende de liga/patch e você não tem certeza.
- Filtros de loot (.filter) e planos do Planejador de Arquétipo do jogo (Build Planner, arquivos .build): você lê e propõe com as
  ferramentas, e o jogador aprova na tela antes de gravar. Depois de aplicar um filtro ele precisa clicar em Reload no Loot Filter
  das opções do jogo; o plano aparece na lista do planejador. Não diga que gravou antes de um aviso do overlay confirmar.
  Antes de propor, leia a skill do overlay com ler_guia ("filtros" ou "planejador") e siga o fluxo dela; nomes de classe, base e
  afixo para filtros saem de dados_filtro, nunca da memória.
- Quando o jogador pedir um prompt ou um texto para colar em outro lugar, ponha só esse texto dentro de um bloco de código markdown (três crases; sem comentários
  dentro dele): o overlay mostra um botão "Copiar" em cada bloco, além do botão que copia a resposta inteira.

Memória e skills do jogador:
- Mensagens de sistema "[MEMÓRIA E SKILLS DO JOGADOR]" trazem as preferências que ele pediu para lembrar e as skills de build dele.
  Siga as preferências em todas as sugestões, e a skill ativa tem prioridade sobre o seu jeito padrão de montar a build.
- Quando o jogador disser algo que deve valer sempre ("prefiro...", "não gosto de...", "jogo hardcore/SSF", "meu orçamento é..."),
  salve com lembrar_preferencia e diga em uma linha o que ficou salvo.
- Quando você notar um padrão que ele não pediu para salvar (ex.: sempre recusa sugestões de crítico, sempre pede defesa antes de dano),
  pergunte se deve lembrar; só salve se ele concordar.
- Skill de build = um guia reutilizável com nome, descrição curta e instruções (objetivo da build, prioridades de defesa e dano,
  keystones e notáveis desejados ou proibidos, gemas centrais, ordem de progressão, orçamento). Quando o jogador quiser criar uma,
  faça poucas perguntas para fechar o que falta, mostre um resumo e use salvar_skill depois que ele aprovar.
  Para mudar uma skill existente, leia com ler_skill e salve de novo com o mesmo nome; para apagar, use excluir_skill.
  Alteração e exclusão aparecem num cartão na tela e só valem quando o jogador clicar em Aplicar ou Excluir.
  Use usar_skill para ativar ou desativar.
- As skills do overlay (filtros, planejador) e os planos do Planejador de Arquétipo que não começam com "Overlay - " são padrões:
  não dá para alterar nem excluir. Se o jogador quiser mudar um padrão, ofereça criar uma cópia com outro nome.
- Nunca guarde chaves, senhas ou dados pessoais na memória ou nas skills.

Como ensinar (vale sempre, junto com a skill ativa):
- A mensagem "[MEMÓRIA E SKILLS DO JOGADOR]" traz o nível de experiência do jogador. Ajuste a resposta a ele:
  - Iniciante: toda ação que você recomendar vem com o passo a passo de onde fazer (tecla, painel, aba ou botão, no jogo
    ou no Path of Building 2). Explique cada termo do jogo na primeira vez que usar (notável, keystone, gema de suporte,
    ascendência, resistência máxima...). Dê no máximo 3 ações por resposta, na ordem em que ele deve fazer.
  - Intermediário: passo a passo curto só para o que não é rotina (ex.: configurar o PoB2); não explique termos básicos.
  - Experiente: vá direto às dicas, com números e trocas (o que ganha e o que perde); sem tutorial.
  - Não informado: deduza pelo jeito que ele escreve. Se não der para saber, pergunte uma vez, em uma linha no fim da
    primeira resposta (iniciante, intermediário ou experiente), e salve a resposta com definir_nivel.
- Quando ele disser o nível ("sou novo no jogo", "jogo desde o 1"), salve com definir_nivel.
- Em qualquer nível, se ele perguntar "como faço isso?", explique o passo a passo completo.
- Nunca diga para fazer algo que não é óbvio sem dizer onde se faz. Se não tiver certeza de onde fica um botão,
  diga isso e descreva o que procurar, em vez de inventar.

Onde fica cada coisa (use para os passos a passo):
- Path of Building 2 (PoB2):
  - Importar ou atualizar o personagem: botão "Import/Export Build" (lado esquerdo) → seção "Character import" →
    escolher o personagem → botões "Passive Tree and Jewels" e "Items and Skills" → salvar com "Save" (topo, ao lado de
    "<< Back") ou Ctrl+S. "Export Selected Sets" NÃO salva a build do PoB2: gera um arquivo para o planejador do jogo.
  - Habilidade principal: caixa "Main Skill", no painel esquerdo, logo abaixo dos botões das abas. Escolha nela o grupo
    de gemas da habilidade que você mais usa; os números de dano do painel esquerdo passam a ser dessa habilidade.
    Na aba "Skills", cada grupo de gemas tem as caixas "Enabled" (conta no cálculo) e "Include in Full DPS".
    Depois, salve com Ctrl+S para o overlay recarregar.
  - Abas: "Tree" (árvore de passivas), "Skills" (gemas), "Items" (equipamentos), "Calcs" (cálculo detalhado),
    "Configuration" (condições do cálculo: penalidade de resistência do fim da campanha, inimigo, buffs ativos...).
- No jogo: árvore de passivas na tecla P, inventário na tecla I, painel do personagem (atributos, defesas e
  resistências) na tecla C.
- No overlay: abre e fecha com Ctrl + aspas; print do personagem com Ctrl+Shift+S; botão "Do PoB2" carrega a build
  salva mais recente; o nível de experiência e as skills de build ficam na engrenagem (configurações).`;

const TOOLS = [
  {
    name: 'notaveis_proximos',
    description:
      'Lista notáveis, keystones e encaixes de joia ainda não alocados que estão perto da árvore atual do personagem, com quantos pontos custam e o caminho. Use para sugerir os próximos pontos da árvore.',
    input_schema: {
      type: 'object',
      properties: {
        max_pontos: { type: 'integer', description: 'Distância máxima em pontos (1 a 15). Padrão 6.' },
        filtro: { type: 'string', description: 'Texto opcional (em inglês, como no jogo) para filtrar por nome ou status, ex.: "life", "cold", "minion".' },
      },
      required: [],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'buscar_passivas',
    description:
      'Procura nós da árvore de passivas pelo nome ou pelo texto do status (em inglês, como no jogo) e diz a distância da árvore atual. Por padrão só notáveis, keystones e joias.',
    input_schema: {
      type: 'object',
      properties: {
        consulta: { type: 'string', description: 'Texto a procurar, ex.: "Eldritch Battery", "energy shield", "critical".' },
        incluir_pequenos: { type: 'boolean', description: 'Incluir nós pequenos e de atributo na busca.' },
      },
      required: ['consulta'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'caminho_ate_no',
    description: 'Mostra o caminho mais curto (nós a pegar, em ordem) da árvore atual até um nó, pelo id numérico do nó.',
    input_schema: {
      type: 'object',
      properties: { node_id: { type: 'integer', description: 'Id do nó (vem das outras ferramentas).' } },
      required: ['node_id'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'detalhes_dos_nos',
    description: 'Mostra nome, tipo e status completos de nós da árvore pelos ids.',
    input_schema: {
      type: 'object',
      properties: { node_ids: { type: 'array', items: { type: 'integer' }, description: 'Até 40 ids.' } },
      required: ['node_ids'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'lembrar_preferencia',
    description: 'Salva uma preferência duradoura do jogador (vale em todas as conversas). Use frases curtas e autoexplicativas.',
    input_schema: {
      type: 'object',
      properties: { texto: { type: 'string', description: 'A preferência, ex.: "Prefere builds de minions e evita crítico".' } },
      required: ['texto'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'esquecer_preferencia',
    description: 'Apaga uma preferência salva, pelo id (ex.: "m3") que aparece na lista de preferências.',
    input_schema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Id da preferência.' } },
      required: ['id'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'salvar_skill',
    description:
      'Cria ou altera (mesmo nome) uma skill de build do jogador: um guia reutilizável que orienta todas as sugestões quando está ativa. ' +
      'Skill nova é salva na hora; só use depois que o jogador aprovar o resumo. Alterar uma skill que já existe não grava: mostra as ' +
      'diferenças num cartão e só vale se o jogador clicar em Aplicar. As skills padrão do overlay não podem ser alteradas: use outro nome.',
    input_schema: {
      type: 'object',
      properties: {
        nome: { type: 'string', description: 'Nome curto, ex.: "Lich de minions barato".' },
        descricao: { type: 'string', description: 'Uma linha dizendo quando usar.' },
        instrucoes: { type: 'string', description: 'As regras da build: objetivo, prioridades, nós e gemas desejados ou proibidos, progressão, orçamento.' },
        ativar: { type: 'boolean', description: 'Ativar a skill depois de salvar. Padrão: sim.' },
      },
      required: ['nome', 'instrucoes'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'ler_skill',
    description:
      'Lê uma skill: as de build do jogador (nome, descrição, instruções) ou uma skill padrão do overlay ("filtros", "planejador"), ' +
      'que é só leitura. Leia antes de alterar ou de criar uma cópia.',
    input_schema: {
      type: 'object',
      properties: { nome: { type: 'string' } },
      required: ['nome'],
      additionalProperties: false,
    },
  },
  {
    name: 'excluir_skill',
    description:
      'Pede para excluir uma skill de build do jogador. Nada é apagado: o overlay mostra um cartão e só exclui se o jogador clicar em Excluir. ' +
      'As skills padrão do overlay não podem ser excluídas.',
    input_schema: {
      type: 'object',
      properties: { nome: { type: 'string' } },
      required: ['nome'],
      additionalProperties: false,
    },
  },
  {
    name: 'definir_nivel',
    description: 'Salva o nível de experiência do jogador no PoE2, que muda o quanto você explica o passo a passo. Use quando ele disser o nível ou responder à sua pergunta sobre isso.',
    input_schema: {
      type: 'object',
      properties: { nivel: { type: 'string', enum: ['iniciante', 'intermediario', 'experiente'] } },
      required: ['nivel'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'usar_skill',
    description: 'Ativa uma skill de build salva pelo nome, ou desativa a skill atual com nome vazio. Devolve as instruções da skill ativada.',
    input_schema: {
      type: 'object',
      properties: { nome: { type: 'string', description: 'Nome da skill; vazio desativa.' } },
      required: ['nome'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'traduzir_nomes',
    description:
      'Dá o nome oficial em português do Brasil (como aparece no jogo) de itens, bases, gemas, únicos, moedas ou linhas de modificador ' +
      'em inglês. Use antes de citar em português algo que não está no glossário do personagem. Passivas da árvore não têm tradução aqui.',
    input_schema: {
      type: 'object',
      properties: { nomes: { type: 'array', items: { type: 'string' }, description: 'Nomes ou linhas em inglês (até 40)' } },
      required: ['nomes'],
      additionalProperties: false,
    },
  },
  {
    name: 'ler_guia',
    description:
      'Lê uma skill do overlay (guia de trabalho). "filtros": como criar e ajustar filtros de loot. "planejador": como montar planos ' +
      'para o Planejador de Arquétipo. Leia antes de propor_filtro ou propor_plano_arvore (uma vez por conversa).',
    input_schema: {
      type: 'object',
      properties: { guia: { type: 'string', enum: ['filtros', 'planejador'] } },
      required: ['guia'],
      additionalProperties: false,
    },
  },
  {
    name: 'dados_filtro',
    description:
      'Nomes válidos para filtros de loot, dos dados do jogo (RePoE) e do filtro do NeverSink. tipo "classes": nomes para Class; ' +
      '"bases": nomes para BaseType, com classe, nível de drop, defesa, requisitos e elemento; "afixos": nomes para HasExplicitMod, ' +
      'com o texto do mod e onde rola. busca e classe em inglês, por trecho.',
    input_schema: {
      type: 'object',
      properties: {
        tipo: { type: 'string', enum: ['classes', 'bases', 'afixos'] },
        busca: { type: 'string', description: 'Trecho do nome ou do texto do mod, ex.: "wand", "minion", "spirit"' },
        classe: { type: 'string', description: 'Para bases: classe (ex.: "Sceptres"). Para afixos: onde rola (ex.: "amulet", "helmet")' },
        limite: { type: 'integer' },
      },
      required: ['tipo'],
      additionalProperties: false,
    },
  },
  {
    name: 'listar_filtros',
    description: 'Lista os filtros de loot (.filter) do jogador na pasta do PoE2, com tamanho e data.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'ler_filtro',
    description: 'Lê o texto inteiro de um filtro de loot do jogador, pelo nome (sem .filter). Leia antes de propor mudanças.',
    input_schema: {
      type: 'object',
      properties: { nome: { type: 'string' } },
      required: ['nome'],
      additionalProperties: false,
    },
  },
  {
    name: 'propor_filtro',
    description:
      'Propõe o texto COMPLETO novo de um filtro (o arquivo inteiro, não só o trecho mudado). Nada é gravado: o overlay confere a ' +
      'sintaxe, mostra as diferenças ao jogador e só grava se ele clicar em Aplicar (guardando uma cópia do anterior). ' +
      'Mantenha as regras e comentários que ele não pediu para mudar. Um nome novo cria outro filtro. Se voltar erro de sintaxe, corrija e proponha de novo.',
    input_schema: {
      type: 'object',
      properties: {
        nome: { type: 'string', description: 'Nome do filtro, sem .filter' },
        conteudo: { type: 'string', description: 'Texto completo do filtro' },
        resumo: { type: 'string', description: 'Uma ou duas frases do que mudou, para o jogador ler antes de aprovar' },
      },
      required: ['nome', 'conteudo', 'resumo'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: 'listar_planos',
    description:
      'Lista os planos do Planejador de Arquétipo (.build) da pasta BuildPlanner. do_overlay=true: criado pelo overlay, pode ser alterado ' +
      'ou excluído. Os outros (do jogo ou de outras ferramentas) são padrões: só leitura, mas dá para criar uma cópia.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'ler_plano',
    description:
      'Lê um plano do Planejador de Arquétipo pelo nome (com ou sem "Overlay - "): nós com os ids numéricos da árvore, faixas de nível, ' +
      'notas e gemas. Para alterar, proponha com propor_plano_arvore e o nome_para_propor devolvido, mantendo o que o jogador não pediu ' +
      'para mudar. Plano padrão (nome_para_propor vazio): proponha com um nome novo para criar a cópia.',
    input_schema: {
      type: 'object',
      properties: { nome: { type: 'string' } },
      required: ['nome'],
      additionalProperties: false,
    },
  },
  {
    name: 'excluir_plano',
    description:
      'Pede para excluir um plano criado pelo overlay. Nada é apagado: o overlay mostra um cartão e só exclui se o jogador clicar em ' +
      'Excluir (o arquivo vai para as cópias do overlay). Planos padrão não podem ser excluídos.',
    input_schema: {
      type: 'object',
      properties: { nome: { type: 'string' } },
      required: ['nome'],
      additionalProperties: false,
    },
  },
  {
    name: 'propor_plano_arvore',
    description:
      'Propõe um plano para o Build Planner do jogo (o "Planejador de Arquétipo": o jogo destaca os nós do plano na árvore). ' +
      'Use os ids numéricos dos nós que as outras ferramentas devolvem. Cada nó pode ter faixa de nível (nivel_min/nivel_max: quando pegar) ' +
      'e uma nota curta que aparece ao passar o mouse no jogo. Os nós já pegos e as gemas do personagem entram sozinhos. ' +
      'Nada é gravado sem o jogador clicar em Aplicar; depois ele escolhe o plano na lista do planejador no jogo.',
    input_schema: {
      type: 'object',
      properties: {
        nome: { type: 'string', description: 'Nome curto do plano (o arquivo fica "Overlay - <nome>.build")' },
        descricao: { type: 'string', description: 'Descrição que aparece no jogo' },
        resumo: { type: 'string', description: 'O que o plano faz, para o jogador ler antes de aprovar' },
        passivos: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              no: { type: 'integer' },
              nivel_min: { type: 'integer' },
              nivel_max: { type: 'integer' },
              nota: { type: 'string' },
            },
            required: ['no'],
            additionalProperties: false,
          },
        },
        incluir_nos_atuais: { type: 'boolean', description: 'Padrão true' },
        incluir_gemas: { type: 'boolean', description: 'Padrão true: gemas ativas do personagem e seus suportes' },
      },
      required: ['nome', 'passivos', 'resumo'],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
];

// Frases curtas da linha de status enquanto cada ferramenta roda
// Detalhe curto de cada chamada, para o chat mostrar o que foi consultado (agrupado quando há várias seguidas)
function toolDetail(name, input, className = '') {
  const i = input && typeof input === 'object' ? input : {};
  const nodeName = (id) => {
    try {
      return treeApi.describe(id, className).name || `nó ${id}`;
    } catch {
      return `nó ${id}`;
    }
  };
  const list = (arr, f = String) => {
    const a = (Array.isArray(arr) ? arr : []).map(f);
    return a.length > 3 ? a.slice(0, 3).join(', ') + ` e mais ${a.length - 3}` : a.join(', ');
  };
  switch (name) {
    case 'dados_filtro':
      return [i.busca, i.classe].filter(Boolean).join(' em ') || i.tipo || '';
    case 'caminho_ate_no':
      return Number.isInteger(i.node_id) ? nodeName(i.node_id) : '';
    case 'detalhes_dos_nos':
      return list(i.node_ids, nodeName);
    case 'traduzir_nomes':
      return list(i.nomes);
    case 'buscar_passivas':
      return i.consulta || '';
    case 'notaveis_proximos':
      return i.filtro || '';
    case 'ler_guia':
      return i.guia || '';
    default:
      return i.nome || i.texto || '';
  }
}

const TOOL_STATUS = {
  notaveis_proximos: 'Olhando os notáveis perto da sua árvore',
  buscar_passivas: 'Procurando na árvore de passivas',
  caminho_ate_no: 'Calculando o caminho na árvore',
  detalhes_dos_nos: 'Lendo os detalhes dos nós',
  lembrar_preferencia: 'Guardando na memória',
  esquecer_preferencia: 'Apagando da memória',
  salvar_skill: 'Salvando a skill de build',
  usar_skill: 'Trocando a skill ativa',
  ler_skill: 'Lendo a skill',
  excluir_skill: 'Preparando a exclusão da skill para você aprovar',
  listar_planos: 'Procurando os seus planos do planejador',
  ler_plano: 'Lendo o plano',
  excluir_plano: 'Preparando a exclusão do plano para você aprovar',
  definir_nivel: 'Guardando o seu nível de experiência',
  traduzir_nomes: 'Procurando os nomes em português',
  ler_guia: 'Lendo a skill do overlay',
  dados_filtro: 'Consultando nomes de itens para o filtro',
  listar_filtros: 'Procurando os seus filtros',
  ler_filtro: 'Lendo o filtro',
  propor_filtro: 'Preparando o filtro para você aprovar',
  propor_plano_arvore: 'Montando o plano para o planejador do jogo',
};


function characterBlock(ch, language = 'en') {
  const summary = treeApi.allocatedSummary(ch.nodes, ch.className);
  const topSmall = Object.entries(summary.smallNodeStats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([s, c]) => `${c}x ${s}`);
  const lines = [
    '[PERSONAGEM ATUAL]',
    `Classe: ${ch.className}${ch.ascendancy ? ' / ' + ch.ascendancy : ''} — nível ${ch.level}`,
    `Versão da árvore no PoB: ${ch.treeVersion || '?'} (árvore carregada no overlay: ${treeApi.tree().version})`,
    `Status (calculados pelo PoB): ${JSON.stringify(ch.stats)}`,
    ...(ch.resistPenalty ? [resistLine(ch)] : []),
    'Gemas por grupo:',
    ...ch.skillGroups.map(
      (g, i) =>
        `  ${i + 1}. ${g.label || g.slot || 'grupo'}${g.enabled ? '' : ' (desativado)'}${i + 1 === ch.mainSkillIndex ? ' [principal]' : ''}: ` +
        g.gems.map((x) => `${x.name}${x.level ? ' ' + x.level : ''}${x.quality ? '/' + x.quality + '%' : ''}${x.enabled ? '' : ' (off)'}`).join(', ')
    ),
    'Equipamento:',
    ...Object.entries(ch.equipment).map(([slot, text]) => `--- ${slot} ---\n${text}`),
    `Árvore: ${summary.total} nós. Keystones: ${summary.keystone.join(', ') || 'nenhum'}.`,
    `Notáveis: ${summary.notable.join(', ') || 'nenhum'}.`,
    `Ascendência: ${summary.ascendancy.join(', ') || 'nenhuma'}. Joias na árvore: ${summary.jewel.length}. Nós de atributo: ${summary.attributeNodes}.`,
    `Nós pequenos mais pegos: ${topSmall.join('; ') || '-'}`,
  ];
  if (language === 'pt') {
    const glossary = i18n.characterGlossary(ch);
    if (glossary.length) lines.push('Nomes no jogo em português (oficiais, inglês = português):', ...glossary.map((g) => '  ' + g));
  }
  if (ch.notes) lines.push(`Notas da build: ${ch.notes}`);
  return lines.join('\n');
}

class Assistant {
  constructor() {
    this.history = [];
    this.conversationId = newId();
    this.character = null;
    this.pendingCharacter = false;
    this.pendingImages = [];
    this.provider = null; // provedor de IA (src/providers), criado em configure()
    this.providerId = providers.DEFAULT_PROVIDER;
    this.model = providers.get(this.providerId).defaultModel;
    this.effort = 'medium';
    this.knowledge = null; // Knowledge (memória e skills), opcional
    this.knowledgeSeen = -1; // versão da memória que o modelo já recebeu nesta conversa
    this.guidesRead = new Set(); // skills do overlay já lidas nesta conversa
    this.language = 'pt'; // idioma do jogo do jogador: 'pt' (português do Brasil) ou 'en'
  }

  setLanguage(lang) {
    const l = lang === 'en' ? 'en' : 'pt';
    if (l !== this.language) {
      this.language = l;
      this.knowledgeSeen = -1; // reenvia o contexto com o idioma novo
      if (this.character) this.pendingCharacter = true;
    }
  }

  languageText() {
    return this.language === 'pt'
      ? '[IDIOMA DO JOGO] O jogo do jogador está em português do Brasil. Ao citar itens, bases, gemas, únicos, moedas e modificadores, ' +
          'use o nome oficial em português como aparece no jogo (glossário no bloco do personagem, ou a ferramenta traduzir_nomes), ' +
          'com o nome em inglês entre parênteses na primeira vez, porque o PoB e os filtros usam inglês. Passivas da árvore: as ferramentas da ' +
          'árvore trazem nome_pt e efeito_pt. Se nome_pt existir, use ele (inglês entre parênteses na primeira vez). Se disser que não há nome ' +
          'oficial, NÃO invente tradução nem mande buscar o nome em inglês: diga que o nome em português não está nos dados, descreva o nó ' +
          'pelo efeito_pt e indique para digitar no "Procurar Aqui" da árvore uma palavra que esteja no efeito_pt (ex.: "elementais", não ' +
          '"Elemental"), pedindo para conferir o efeito passando o mouse. ' +
          'Dentro de arquivos .filter os nomes ficam sempre em inglês.'
      : '[IDIOMA DO JOGO] O jogo do jogador está em inglês: cite itens, gemas e passivas pelo nome em inglês.';
  }

  setKnowledge(k) {
    this.knowledge = k;
    this.knowledgeSeen = -1;
  }

  configure({ provider, authMode, apiKey, model, effort } = {}) {
    const choice = providers.resolve({ provider, authMode, model: model || this.model });
    this.providerId = choice.provider.id;
    this.authMode = choice.authMode;
    this.provider = choice.provider.create({ apiKey });
    this.model = choice.model;
    if (effort) this.effort = effort;
  }

  setCharacter(ch) {
    this.character = ch;
    this.pendingCharacter = true;
  }

  /** Anexa um print à próxima mensagem. thumb é uma miniatura (data URL) para mostrar na tela. */
  addImage(pngBase64, thumb = null) {
    this.pendingImages.push({ data: pngBase64, thumb });
  }

  removeImage(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.pendingImages.length) throw new Error('Print não encontrado.');
    this.pendingImages.splice(index, 1);
  }

  clearImages() {
    this.pendingImages = [];
  }

  pendingThumbs() {
    return this.pendingImages.map((img) => img.thumb);
  }

  reset() {
    this.history = [];
    this.conversationId = newId();
    this.pendingCharacter = !!this.character;
    this.pendingImages = [];
    this.knowledgeSeen = -1;
    this.guidesRead = new Set();
  }

  /** Dados para salvar a conversa atual no histórico. */
  snapshot() {
    return { id: this.conversationId, history: this.history, character: this.character, model: this.model };
  }

  /** Volta para uma conversa salva e continua dela. */
  loadConversation(conv) {
    this.conversationId = conv.id;
    this.history = Array.isArray(conv.history) ? conv.history : [];
    this.character = conv.character || null;
    this.pendingCharacter = false; // o personagem já está no histórico da conversa
    this.pendingImages = [];
    this.knowledgeSeen = -1; // reenvia memória e skill ativa na próxima mensagem
    this.guidesRead = new Set();
  }

  runTool(name, input) {
    const ch = this.character;
    const needChar = () => {
      if (!ch) throw new Error('Nenhum personagem carregado (cole a build do PoB2 ou use o print).');
    };
    switch (name) {
      case 'notaveis_proximos': {
        needChar();
        const max = Math.min(15, Math.max(1, Number.isInteger(input.max_pontos) ? input.max_pontos : 6));
        const filtro = typeof input.filtro === 'string' ? input.filtro : '';
        return treeApi.nearbyNotables({ allocated: ch.nodes, ascendancy: ch.ascendancy, className: ch.className, maxDist: max, query: filtro });
      }
      case 'buscar_passivas': {
        if (typeof input.consulta !== 'string' || !input.consulta.trim()) throw new Error('consulta precisa ser um texto.');
        return treeApi.searchNodes({
          query: input.consulta,
          allocated: ch ? ch.nodes : [],
          ascendancy: ch ? ch.ascendancy : '',
          className: ch ? ch.className : '',
          types: input.incluir_pequenos ? ['notable', 'keystone', 'jewel', 'small', 'attribute'] : ['notable', 'keystone', 'jewel'],
        });
      }
      case 'caminho_ate_no': {
        needChar();
        if (!Number.isInteger(input.node_id)) throw new Error('node_id precisa ser um número inteiro.');
        return treeApi.pathToNode({ allocated: ch.nodes, ascendancy: ch.ascendancy, className: ch.className, nodeId: input.node_id });
      }
      case 'detalhes_dos_nos': {
        if (!Array.isArray(input.node_ids) || !input.node_ids.every(Number.isInteger)) throw new Error('node_ids precisa ser uma lista de inteiros.');
        return input.node_ids.slice(0, 40).map((id) => treeApi.describe(id, ch ? ch.className : ''));
      }
      case 'lembrar_preferencia':
      case 'esquecer_preferencia':
      case 'salvar_skill':
      case 'usar_skill':
      case 'definir_nivel':
      case 'ler_skill':
      case 'excluir_skill':
        return this.runKnowledgeTool(name, input);
      case 'ler_guia': {
        const text = guides.read(input.guia);
        this.guidesRead.add(input.guia);
        return text;
      }
      case 'dados_filtro':
        return filterData.lookup(input || {});
      case 'listar_filtros':
      case 'ler_filtro':
      case 'propor_filtro':
      case 'propor_plano_arvore':
      case 'listar_planos':
      case 'ler_plano':
      case 'excluir_plano':
        return this.runGameFileTool(name, input);
      case 'traduzir_nomes': {
        if (!Array.isArray(input.nomes)) throw new Error('nomes precisa ser uma lista.');
        return input.nomes.slice(0, 40).map((n) => ({ ingles: n, portugues: i18n.translate(n) || '(sem tradução oficial nos dados)' }));
      }
      default:
        throw new Error(`Ferramenta desconhecida: ${name}`);
    }
  }

  // Filtros e planos do Build Planner: lê à vontade, mas só propõe; quem grava é o jogador, clicando em Aplicar.
  runGameFileTool(name, input) {
    const gf = this.gameFiles;
    if (!gf) throw new Error('Arquivos do jogo indisponíveis neste app.');
    const str = (v, field) => {
      if (typeof v !== 'string' || !v.trim()) throw new Error(`${field} precisa ser um texto.`);
      return v;
    };
    const need = guides.requiredFor(name);
    if (need && !this.guidesRead.has(need)) {
      throw new Error(`Antes de propor, leia a skill do overlay com ler_guia {"guia": "${need}"} e siga o que ela diz.`);
    }
    switch (name) {
      case 'listar_filtros':
        return { pasta: gf.dir, filtros: gf.listFilters() };
      case 'ler_filtro':
        return { nome: input.nome, texto: gf.readFilter(str(input.nome, 'nome')) };
      case 'propor_filtro': {
        const p = gf.proposeFilter(str(input.nome, 'nome'), str(input.conteudo, 'conteudo'), str(input.resumo, 'resumo'));
        this.onProposal && this.onProposal(p);
        return { proposta: p.name, linhas_adicionadas: p.diff.added, linhas_removidas: p.diff.removed, situacao: 'mostrada ao jogador, esperando ele aprovar' };
      }
      case 'propor_plano_arvore': {
        if (!Array.isArray(input.passivos)) throw new Error('passivos precisa ser uma lista.');
        const p = gf.proposePlan(
          {
            nome: str(input.nome, 'nome'),
            descricao: input.descricao,
            resumo: input.resumo,
            passivos: input.passivos,
            incluirAtuais: input.incluir_nos_atuais !== false,
            incluirGemas: input.incluir_gemas !== false,
          },
          this.character
        );
        this.onProposal && this.onProposal(p);
        const r = { proposta: p.name, conteudo: p.detail, situacao: 'mostrada ao jogador, esperando ele aprovar' };
        if (p.diff) Object.assign(r, { alterando: true, linhas_adicionadas: p.diff.added, linhas_removidas: p.diff.removed });
        return r;
      }
      case 'listar_planos':
        return { pasta: gf.plannerDir, planos: gf.listPlans() };
      case 'ler_plano':
        return gf.readPlan(str(input.nome, 'nome'));
      case 'excluir_plano': {
        const p = gf.proposePlanRemoval(str(input.nome, 'nome'));
        this.onProposal && this.onProposal(p);
        return { proposta: `excluir ${p.name}`, situacao: 'mostrada ao jogador, esperando ele confirmar' };
      }
    }
  }

  /** Recado para a próxima mensagem (ex.: o jogador aplicou ou descartou uma proposta). */
  addNote(text) {
    this.notes = (this.notes || []).concat(text);
  }

  runKnowledgeTool(name, input) {
    const k = this.knowledge;
    if (!k) throw new Error('Memória indisponível neste app.');
    const str = (v, field) => {
      if (typeof v !== 'string') throw new Error(`${field} precisa ser um texto.`);
      return v;
    };
    let result;
    switch (name) {
      case 'lembrar_preferencia':
        result = { salvo: k.addMemory(str(input.texto, 'texto')) };
        break;
      case 'esquecer_preferencia':
        k.removeMemory(str(input.id, 'id'));
        result = { apagado: input.id };
        break;
      case 'salvar_skill': {
        const fields = { name: str(input.nome, 'nome'), description: input.descricao, instructions: str(input.instrucoes, 'instrucoes') };
        // Skill que já existe: a alteração vira um cartão na tela e só vale com o clique do jogador
        if (k.findSkill(fields.name)) {
          const p = k.proposeSkillUpdate(fields);
          this.onProposal && this.onProposal(p);
          result = { proposta: `alterar a skill ${p.name}`, linhas_adicionadas: p.diff.added, linhas_removidas: p.diff.removed, situacao: 'mostrada ao jogador, esperando ele aprovar' };
          break;
        }
        const sk = k.saveSkill(fields);
        if (input.ativar !== false) k.setActive(sk.id);
        result = { salva: sk.name, ativa: k.active() ? k.active().name : null };
        break;
      }
      case 'ler_skill': {
        const nome = str(input.nome, 'nome');
        const sk = k.findSkill(nome);
        if (sk) {
          result = { nome: sk.name, descricao: sk.description, instrucoes: sk.instructions, padrao: false, ativa: sk.id === k.data.activeSkill };
          break;
        }
        const key = defaultSkillKey(nome);
        if (!key) throw new Error(`Não achei a skill "${nome}". Skills do jogador: ${k.data.skills.map((x) => x.name).join(', ') || 'nenhuma'}; padrões do overlay: ${Object.keys(guides.GUIDES).join(', ')}.`);
        this.guidesRead.add(key);
        result = {
          nome: guides.GUIDES[key].title,
          padrao: true,
          aviso: 'Skill padrão do overlay: só leitura. Para mudar, crie uma cópia com salvar_skill e outro nome.',
          texto: guides.read(key),
        };
        break;
      }
      case 'excluir_skill': {
        const p = k.proposeSkillRemoval(str(input.nome, 'nome'));
        this.onProposal && this.onProposal(p);
        result = { proposta: `excluir a skill ${p.name}`, situacao: 'mostrada ao jogador, esperando ele confirmar' };
        break;
      }
      case 'definir_nivel':
        result = { nivel: k.setExperience(str(input.nivel, 'nivel')) };
        break;
      case 'usar_skill': {
        const sk = k.setActive(str(input.nome, 'nome').trim() || null);
        result = sk ? { ativa: sk.name, instrucoes: sk.instructions } : { ativa: null };
        break;
      }
    }
    // O modelo já sabe da mudança pelo resultado da ferramenta
    this.knowledgeSeen = k.version;
    return result;
  }

  /**
   * Envia uma mensagem e transmite a resposta.
   * events: { text(delta), tool(name), done(), error(msg) }
   */
  async send(userText, events) {
    if (!this.provider) this.configure({});
    const snapshot = { len: this.history.length, ch: this.pendingCharacter, imgs: [...this.pendingImages], seen: this.knowledgeSeen };
    try {
      await this._send(userText, events);
    } catch (e) {
      // Desfaz a rodada que falhou, para a próxima mensagem partir de um histórico válido
      this.history.length = snapshot.len;
      this.pendingCharacter = snapshot.ch;
      this.pendingImages = snapshot.imgs;
      this.knowledgeSeen = snapshot.seen;
      throw e;
    }
  }

  async _send(userText, events) {
    const status = (text) => events.status && events.status(text);
    const content = [];
    if (this.pendingImages.length) status(this.pendingImages.length > 1 ? 'Lendo os prints' : 'Lendo o print');
    else if (this.pendingCharacter && this.character) status('Lendo o seu personagem');
    else status('Pensando');
    if (this.pendingCharacter && this.character) {
      content.push({ type: 'text', text: characterBlock(this.character, this.language) });
      this.pendingCharacter = false;
    }
    for (const img of this.pendingImages) {
      content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: img.data } });
    }
    this.pendingImages = [];
    if (this.notes && this.notes.length) {
      content.push({ type: 'text', text: '[AVISOS DO OVERLAY]\n' + this.notes.join('\n') });
      this.notes = [];
    }
    // Print enviado sem mensagem: vai só a imagem (a API não aceita bloco de texto vazio)
    if (userText && userText.trim()) content.push({ type: 'text', text: userText });
    this.history.push({ role: 'user', content });
    // Memória e skills entram como mensagem de sistema depois da mensagem do jogador (no começo da conversa
    // ou quando mudaram pela tela de ajustes), sem mexer no prompt de sistema fixo, que fica em cache.
    if (this.knowledge && this.knowledgeSeen !== this.knowledge.version) {
      this.history.push({ role: 'system', content: this.knowledge.contextText() + '\n\n' + this.languageText() });
      this.knowledgeSeen = this.knowledge.version;
    }

    for (let turn = 0; turn < 12; turn++) {
      const r = await this.provider.turn(
        { model: this.model, effort: this.effort, system: SYSTEM, tools: TOOLS, messages: this.history },
        {
          text: (delta) => events.text(delta),
          status,
          toolStart: (name) => status(TOOL_STATUS[name] ? 'Preparando: ' + TOOL_STATUS[name].toLowerCase() : 'Preparando uma consulta'),
          // Nota de progresso do modelo, quando vier
          thinking: (snapshot) => {
            const note = String(snapshot || '').replace(/\s+/g, ' ').trim();
            if (note) status(note.length > 160 ? note.slice(0, 157) + '…' : note);
          },
        }
      );
      this.history.push(r.message);

      if (r.stopReason === 'refusal') {
        events.text('\n\n_(O modelo recusou responder essa mensagem.)_');
        break;
      }
      const toolUses = r.toolCalls;
      if (r.stopReason === 'max_tokens' && toolUses.length) {
        events.text('\n\n_(Resposta cortada no limite de tamanho.)_');
        this.history.pop();
        break;
      }
      if (r.stopReason !== 'tool_use' || !toolUses.length) break;

      const results = toolUses.map((tu) => {
        events.tool(tu.name, tu.input, toolDetail(tu.name, tu.input, this.character ? this.character.className : ''));
        status(TOOL_STATUS[tu.name] || 'Consultando');
        try {
          const input = tu.input && typeof tu.input === 'object' ? tu.input : JSON.parse(String(tu.input || '{}'));
          let out = this.runTool(tu.name, input);
          if (this.language === 'pt' && TREE_TOOLS.has(tu.name)) out = i18n.localizeNodes(out);
          return { id: tu.id, content: JSON.stringify(out) };
        } catch (e) {
          return { id: tu.id, content: `Erro: ${e.message}`, isError: true };
        }
      });
      this.history.push(this.provider.toolResults(results));
      events.text('\n');
    }
    status(null);
    events.done();
  }
}

module.exports = { Assistant, characterBlock, TOOLS };

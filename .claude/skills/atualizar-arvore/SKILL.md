---
name: atualizar-arvore
description: Atualiza a árvore de passivas do PoE2 Overlay quando sai um patch ou liga nova do Path of Exile 2 - baixa a versão mais nova do Path of Building 2, regenera data/tree.json e confere com os testes e com uma build real. Use quando a pessoa disser que saiu patch/liga nova, que o overlay sugere nós que não existem ou que a versão da árvore do PoB não bate com a do overlay.
---

# Atualizar a árvore de passivas

1. Rode `npm run build-tree`. O script lê a lista de versões em `src/GameVersions.lua` do repositório do PoB2 e baixa a `tree.lua` mais nova.
2. Confira a saída: versão e quantidade de nós (a 1_0 tinha 5.422). Uma queda grande indica mudança no formato da `tree.lua`; nesse caso ajuste `scripts/build-tree.js` / `scripts/lua-table.js`.
3. Rode `npm test`.
4. Teste com uma build real: carregue um código do PoB2 e confira que todos os nós alocados são reconhecidos (em `src/tree.js`, `tree().nodes[id]` existe para cada nó da build).
5. Reinicie o overlay para ele carregar a árvore nova.

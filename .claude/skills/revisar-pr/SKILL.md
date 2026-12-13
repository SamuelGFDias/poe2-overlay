---
name: revisar-pr
description: Revisa um pull request do PoE2 Overlay antes do merge, conferindo o código, os testes e as regras atuais do CONTRIBUTING.md e do SECURITY.md. Use quando quem mantém o projeto (ou um colaborador) pedir para revisar, aprovar ou avaliar um PR.
---

# Revisar um pull request

Os critérios **não ficam nesta skill**: leia na hora o `CONTRIBUTING.md`, o `SECURITY.md` e o `.github/pull_request_template.md` do repositório e use a versão atual deles.

## Passos

1. **Contexto:** `gh pr view <n>` e `gh pr diff <n>`. Leia a issue ligada, se houver.
2. **Regras:** confira o diff contra cada regra do CONTRIBUTING e do SECURITY. Atenção especial a:
   - segredos no diff (chaves, tokens, `op://` real, e-mail, caminhos pessoais);
   - acesso a arquivos do jogo ou do jogador além do que o CONTRIBUTING permite;
   - gravação em arquivo do jogador sem o cartão de aprovação.
3. **Funciona?** Baixe a branch (`gh pr checkout <n>`), rode `npm test`. Se mexeu na interface, rode `npm run ui-preview` e olhe os prints.
4. **Template:** o PR cumpre o checklist do template? README e CHANGELOG atualizados quando muda algo visível?
5. **CI:** `gh pr checks <n>`.
6. **Parecer:** escreva os achados do mais grave ao mais leve, com arquivo e linha. Separe o que impede o merge do que é sugestão.
7. **Publicar a revisão** (`gh pr review`) ou fazer **merge** só quando quem mantém o projeto pedir.

# modboard — instruções para agentes

Mural de ideias de mods de Terraria. Leia [docs/plano.md](docs/plano.md) antes de começar.

**Este repositório é público.** Nenhum dado do ambiente onde o projeto roda (domínio, proxy, redes, caminhos do
servidor, deploy, tráfego) entra em arquivo versionado, nome de arquivo ou mensagem de commit
([ADR 0004](docs/adr/0004-sem-dados-do-ambiente-no-repositorio.md)). Esses dados ficam em `.env`,
`docker-compose.override.yml`, `ops/` e `CLAUDE.local.md`, todos ignorados pelo git. Na dúvida, escreva de forma
genérica ("o proxy reverso", "o domínio"). Rode `make check-leaks` antes de commitar.

Regras:
- Tudo pelo `Makefile` (`make help`): npm, testes e migrations rodam dentro dos containers. Nada é instalado no host.
- Teste antes do código de produção. Todo bug corrigido ganha um teste de regressão.
- Funções curtas, uma responsabilidade por módulo, tipos explícitos, *early return*, comentários dizem o porquê.
- Toda entrada externa passa por um schema Zod. Logs em JSON estruturado.
- Código em inglês. Docs, commits (Conventional Commits) e interface em pt-BR. A documentação muda no mesmo
  commit que o código.
- Mudança de decisão de arquitetura ganha um ADR em `docs/adr/`.

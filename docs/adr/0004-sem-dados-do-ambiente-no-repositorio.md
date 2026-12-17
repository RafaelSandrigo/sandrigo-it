# 0004 — Nenhum dado do ambiente de execução no repositório

- **Status:** Aceito
- **Data:** 2026-12-17

## Contexto
O repositório é público. Domínio, nomes de rede, proxy, rotas de deploy e caminhos do servidor onde o projeto
roda não podem aparecer em código, documentação, nomes de arquivo nem mensagens de commit.

## Decisão
- O que é versionado descreve o projeto de forma genérica: "proxy reverso", "domínio", "rede do proxy".
- O que é do ambiente fica em arquivos **ignorados pelo git**:
  - `.env` e `.env.admin`: segredos e valores de configuração (inclusive o cabeçalho de IP real do cliente).
  - `docker-compose.override.yml`: liga o `modboard-web` ao proxy reverso (rede externa e regras de roteamento).
    O Docker Compose o carrega automaticamente junto com o `docker-compose.yml`.
  - `ops/`: notas de operação, deploy e a lista de termos proibidos.
  - `CLAUDE.local.md`: instruções para agentes de IA específicas do ambiente.
- Um verificador (`scripts/check-leaks.sh`), instalado como hook de `pre-commit` e `commit-msg` por
  `make hooks`, bloqueia commits cujas linhas adicionadas, nomes de arquivo ou mensagem contenham um termo de
  `ops/leak-terms.txt`. `make check-leaks` varre todos os arquivos versionados.

## Consequências
- Quem clonar o repositório precisa escrever o próprio override para expor o `modboard-web`.
- O verificador só protege clones em que os hooks e a lista de termos existem. Sem a lista, ele avisa e não bloqueia.
- A lista de termos não pode ser versionada: ela seria o próprio vazamento.
- Os `package-lock.json` ficam fora da verificação: são gerados pelo npm e citam pacotes de terceiros, o que daria
  falsos positivos. Eles nunca são editados à mão.

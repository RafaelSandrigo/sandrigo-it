#!/usr/bin/env sh
# Verificador de vazamento (ADR 0004): impede que termos do ambiente de execução (domínios, nomes de
# rede, caminhos do servidor etc.) entrem no repositório, que é público.
#
# A lista de termos fica em ops/leak-terms.txt, fora do git: versioná-la seria o próprio vazamento.
# Um termo por linha, comparação sem diferenciar maiúsculas; linhas vazias e iniciadas por # são ignoradas.
#
# Uso:
#   scripts/check-leaks.sh staged        conteúdo adicionado no commit em preparo (hook pre-commit)
#   scripts/check-leaks.sh msg <arquivo> mensagem de commit (hook commit-msg)
#   scripts/check-leaks.sh all           todos os arquivos versionados (make check-leaks)
set -eu

ROOT=$(git rev-parse --show-toplevel)
TERMS="$ROOT/ops/leak-terms.txt"

if [ ! -f "$TERMS" ]; then
  echo "check-leaks: $TERMS não existe; verificação ignorada (crie-o a partir de ops/README.md)." >&2
  exit 0
fi

# Lockfiles são gerados pelo npm e citam pacotes de terceiros (falsos positivos, como nomes de provedores).
EXCLUDE=':(exclude,glob)**/package-lock.json'

PATTERNS=$(mktemp)
trap 'rm -f "$PATTERNS"' EXIT
grep -v -e '^[[:space:]]*#' -e '^[[:space:]]*$' "$TERMS" > "$PATTERNS" || true
[ -s "$PATTERNS" ] || exit 0

fail() {
  echo "check-leaks: termo do ambiente encontrado ($1). Remova antes de commitar:" >&2
  cat >&2
  exit 1
}

case "${1:-staged}" in
  staged)
    # Só as linhas adicionadas: remover um termo antigo não deve bloquear o commit.
    HITS=$(git -C "$ROOT" diff --cached -U0 --no-color -- . "$EXCLUDE" | grep '^+' | grep -v '^+++' | grep -n -i -F -f "$PATTERNS" || true)
    [ -z "$HITS" ] || echo "$HITS" | fail "alterações em preparo"
    # Nomes de arquivo também contam.
    NAMES=$(git -C "$ROOT" diff --cached --name-only | grep -i -F -f "$PATTERNS" || true)
    [ -z "$NAMES" ] || echo "$NAMES" | fail "nomes de arquivo"
    ;;
  msg)
    HITS=$(grep -n -i -F -f "$PATTERNS" "$2" || true)
    [ -z "$HITS" ] || echo "$HITS" | fail "mensagem de commit"
    ;;
  all)
    HITS=$(git -C "$ROOT" grep -n -i -I -F -f "$PATTERNS" -- . "$EXCLUDE" || true)
    [ -z "$HITS" ] || echo "$HITS" | fail "arquivos versionados"
    ;;
  *)
    echo "uso: $0 staged | msg <arquivo> | all" >&2
    exit 2
    ;;
esac

#!/usr/bin/env sh
# Teste de fumaça da stack no ar (make test-infra). Como nenhum serviço publica porta, as requisições
# saem de dentro do modboard-web, contra o próprio nginx.
#
# Confere: rotas principais, o noindex em toda resposta (docs/adr/0003), os headers de segurança e que
# /uploads só serve nomes no formato gerado pela API (docs/adr/0002).
set -eu

FAILURES=0

# Status e cabeçalhos de uma URL. curl, e não o wget do busybox: o wget não mostra os cabeçalhos de
# respostas de erro, e o noindex precisa valer também nelas.
fetch_headers() {
  docker compose exec -T modboard-web curl -sS -o /dev/null -D - "http://127.0.0.1$1" | tr -d '\r'
}

fetch_body() {
  docker compose exec -T modboard-web curl -sS "http://127.0.0.1$1"
}

check() {
  description=$1
  shift
  if "$@"; then
    echo "ok    $description"
  else
    echo "FALHA $description"
    FAILURES=$((FAILURES + 1))
  fi
}

has_status() { echo "$1" | grep -q "^HTTP/1.1 $2"; }
has_header() { echo "$1" | grep -qi "^$2"; }
has_text() { echo "$1" | grep -qF -- "$2"; }
has_line() { echo "$1" | grep -qx -- "$2"; }

for path in / /api/health /robots.txt /uploads/nao-existe.webp; do
  headers=$(fetch_headers "$path")
  check "X-Robots-Tag noindex em $path" has_header "$headers" "X-Robots-Tag: noindex, nofollow"
  check "Content-Security-Policy em $path" has_header "$headers" "Content-Security-Policy: default-src 'self'"
  check "nosniff em $path" has_header "$headers" "X-Content-Type-Options: nosniff"
done

check "GET / responde 200" has_status "$(fetch_headers /)" 200
check "GET /api/health responde 200" has_status "$(fetch_headers /api/health)" 200
check "GET /api/health não é guardado em cache" has_header "$(fetch_headers /api/health)" "Cache-Control: no-store"
check "rota de SPA desconhecida cai no index.html" has_status "$(fetch_headers /qualquer/rota)" 200
check "rota de API desconhecida responde 404" has_status "$(fetch_headers /api/nao-existe)" 404
check "nome fora do formato em /uploads responde 404" has_status "$(fetch_headers /uploads/x.png)" 404
check "nome no formato, sem arquivo, responde 404" has_status "$(fetch_headers /uploads/0123456789abcdef0123456789abcdef.webp)" 404

check "index.html tem meta robots noindex" has_text "$(fetch_body /)" '<meta name="robots" content="noindex, nofollow" />'
check "robots.txt não bloqueia o rastreamento" has_line "$(fetch_body /robots.txt)" 'Disallow:'

if [ "$FAILURES" -gt 0 ]; then
  echo "smoke: $FAILURES verificação(ões) falharam"
  exit 1
fi
echo "smoke: tudo certo"

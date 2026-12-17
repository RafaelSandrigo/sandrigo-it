#!/usr/bin/env sh
# Instala os hooks locais do git que rodam o verificador de vazamento (ADR 0004).
# Os hooks ficam em .git/hooks, que não é versionado: rode uma vez por clone (make hooks).
set -eu

HOOKS=$(git rev-parse --git-path hooks)
mkdir -p "$HOOKS"

cat > "$HOOKS/pre-commit" <<'EOF'
#!/usr/bin/env sh
exec "$(git rev-parse --show-toplevel)/scripts/check-leaks.sh" staged
EOF

cat > "$HOOKS/commit-msg" <<'EOF'
#!/usr/bin/env sh
exec "$(git rev-parse --show-toplevel)/scripts/check-leaks.sh" msg "$1"
EOF

chmod +x "$HOOKS/pre-commit" "$HOOKS/commit-msg"
echo "hooks instalados em $HOOKS"

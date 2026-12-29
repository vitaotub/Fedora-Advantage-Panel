#!/usr/bin/env bash
# Limpeza do FAP 2.0: remove o aplicativo e, se pedido, preferências e planos salvos.
# NÃO remove pacotes, repositórios, ajustes nem chaves que o FAP tenha aplicado: reverta pelo FAP antes.
#   fap-cleanup.sh            remove o aplicativo
#   fap-cleanup.sh --tudo     remove também ~/.local/state/fap (preferências, planos, histórico)
set -euo pipefail
ARGS=(--uninstall); for a in "$@"; do case "$a" in --tudo) ARGS+=(--purge) ;; --restaurar-avisos|--manter-avisos) ARGS+=("$a") ;; esac; done
exec "$(dirname "$(readlink -f "$0")")/../install.sh" "${ARGS[@]}"

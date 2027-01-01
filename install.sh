#!/usr/bin/env bash
# ============================================================
# FAP 2.0 — instalador
#   bash <(curl -s https://raw.githubusercontent.com/vitaotub/Fedora-Advantage-Panel/main/install.sh)
#   install.sh --update | --uninstall [--purge] [--restaurar-avisos|--manter-avisos] | --local | --destdir DIR
# ============================================================
set -euo pipefail

VERSAO="2.1.4"
REPO_TARBALL="https://github.com/vitaotub/Fedora-Advantage-Panel/archive/refs/heads/main.tar.gz"
# FAP_TAG=v2.1.4 baixa essa versão em vez do ramo principal.
if [ -n "${FAP_TAG:-}" ]; then
  [[ "$FAP_TAG" =~ ^v2\.[0-9]+\.[0-9]+$ ]] || { echo "FAP_TAG inválida: $FAP_TAG" >&2; exit 2; }
  REPO_TARBALL="https://github.com/vitaotub/Fedora-Advantage-Panel/archive/refs/tags/$FAP_TAG.tar.gz"
fi
MODO="instalar"; LOCAL=0; PURGE=0; DESTDIR=""
while [ $# -gt 0 ]; do
  case "$1" in
    --update) MODO="atualizar" ;;
    --uninstall) MODO="desinstalar" ;;
    --purge) PURGE=1 ;;
    --restaurar-avisos) AVISOS=restaurar ;;
    --manter-avisos) AVISOS=manter ;;
    --local) LOCAL=1 ;;
    --destdir) DESTDIR="${2:?informe o diretório}"; shift ;;
    -h|--help) sed -n 2,6p "$0"; exit 0 ;;
    *) echo "Opção desconhecida: $1" >&2; exit 2 ;;
  esac; shift
done

LIB="$DESTDIR/usr/lib/fap"
BIN="$DESTDIR/usr/bin/fap"
HELPER="$DESTDIR/usr/libexec/fap-helper"
POLICY="$DESTDIR/usr/share/polkit-1/actions/org.fap.helper.policy"
DESKTOP="$DESTDIR/usr/share/applications/fap.desktop"
ICONES="$DESTDIR/usr/share/icons/hicolor"
TAMANHOS="16 24 32 48 64 128 256 512"

msg() { printf '\033[1m==> %s\033[0m\n' "$*"; }
erro() { printf '\033[31mErro:\033[0m %s\n' "$*" >&2; exit 1; }
# FAP_VIA_HELPER=1: o próprio FAP já está rodando este instalador como root (uma senha, pelo helper) ao atualizar.
SUDO=""; [ -n "$DESTDIR" ] || [ -n "${FAP_VIA_HELPER:-}" ] || { [ "$(id -u)" -eq 0 ] && erro "Rode como usuário comum; o instalador pede a senha só quando precisa."; SUDO="sudo"; }
raiz() { $SUDO "$@"; }

# ---------- desinstalar ----------
if [ "$MODO" = "desinstalar" ]; then
  msg "Removendo o FAP 2.0"
  # Avisos de atualização por dias do mês (item do FAP): o usuário escolhe restaurar o padrão do Fedora ou manter
  DIAS_AV="$HOME/.config/fap/dias-atualizacoes"
  if [ -z "$DESTDIR" ] && [ -f "$DIAS_AV" ]; then
    echo "O FAP configurou os avisos de atualização do seu desktop só para os dias $(tr -d '[:space:]' < "$DIAS_AV") do mês (timer e arquivos em ~/.config/autostart)."
    if [ -z "${AVISOS:-}" ]; then
      if [ -t 0 ]; then
        read -r -p "Restaurar o padrão do Fedora (r) ou manter as configurações do FAP (m)? [r/M] " R || R=m
        case "$R" in r|R) AVISOS=restaurar ;; *) AVISOS=manter ;; esac
      else AVISOS=manter; echo "Sem terminal interativo: mantendo. Use --restaurar-avisos para restaurar."; fi
    fi
    if [ "$AVISOS" = restaurar ]; then
      systemctl --user disable --now fap-notificadores-atualizacao.timer >/dev/null 2>&1 || true
      for d in org.kde.discover.notifier gnome-software-service org.mageia.dnfdragora-updater pk-update-icon; do
        systemctl --user stop "fap-notificador-$d.service" >/dev/null 2>&1 || true
        f="$HOME/.config/autostart/$d.desktop"; if [ -f "$f" ] && grep -q '^# FAP-gerenciado' "$f"; then rm -f "$f"; fi   # arquivo seu (sem a marca) fica
      done
      rm -f "$HOME/.config/systemd/user/fap-notificadores-atualizacao.timer" "$HOME/.config/systemd/user/fap-notificadores-atualizacao.service" "$HOME/.local/bin/fap-notificadores-atualizacao" "$DIAS_AV" "$HOME/.local/share/fap/ultimo-gatilho"
      systemctl --user daemon-reload >/dev/null 2>&1 || true
      msg "Avisos de atualização restaurados ao padrão do Fedora (o notificador do desktop volta no próximo login)."
    else msg "Avisos de atualização mantidos como o FAP configurou."; fi
  fi
  # Atalhos do FAP na pasta pessoal (cópia na Área de Trabalho, menu do usuário): sem o programa, o desktop mostra erro ao clicar neles.
  DESK_USR="$(xdg-user-dir DESKTOP 2>/dev/null || true)"
  for d in "$HOME/.local/share/applications" "$HOME/Desktop" "$DESK_USR"; do
    [ -n "$d" ] && [ -d "$d" ] || continue
    for f in "$d"/fap.desktop "$d"/fedora-advantage-panel.desktop; do
      if [ -L "$f" ] && readlink "$f" | grep -q 'fap\.desktop$'; then rm -f "$f"; msg "Atalho removido: $f"
      elif [ -f "$f" ] && grep -Eq '^Exec=(/usr/bin/)?fap( |$)' "$f" && grep -q 'Fedora Advantage Panel' "$f"; then rm -f "$f"; msg "Atalho removido: $f"; fi
    done
  done
  echo "Se o FAP ainda aparecer fixado na barra de tarefas, no painel ou no dock, desafixe-o de lá (botão direito)."
  raiz rm -rf "$LIB" "$BIN" "$HELPER" "$POLICY" "$DESKTOP" "$ICONES/scalable/apps/fap.svg"
  for s in $TAMANHOS; do raiz rm -f "$ICONES/${s}x${s}/apps/fap.png"; done
  if [ "$PURGE" = 1 ]; then rm -rf "${XDG_STATE_HOME:-$HOME/.local/state}/fap"; msg "Preferências e planos salvos removidos."; fi
  echo "Pacotes e ajustes aplicados pelo FAP não são removidos. Use o próprio FAP (Desfazer) antes de desinstalar, se quiser reverter."
  exit 0
fi

# ---------- verificações ----------
if [ -z "$DESTDIR" ]; then
  . /etc/os-release
  [ "${ID:-}" = "fedora" ] || erro "O FAP é só para Fedora Linux."
  [ ! -e /run/ostree-booted ] || erro "Fedora Atomic (Silverblue, Kinoite…) não é suportado: o FAP usa o dnf."
  # Só conta como série 1 se a pasta tiver conteúdo (pasta vazia sobrando da limpeza não atrapalha).
  tem_serie1() { [ -d "$1" ] && [ -n "$(ls -A "$1" 2>/dev/null)" ]; }
  if [ -z "${FAP_IGNORAR_SERIE1:-}" ] && { tem_serie1 "$HOME/.local/share/fedora-advantage-panel" || tem_serie1 "$HOME/.local/share/fedora-only-fans"; }; then
    cat >&2 <<MSG
Foi encontrada uma instalação da série 1 do FAP (descontinuada).
O FAP 2.0 é um aplicativo novo, sem migração automática, e o comando "fap" antigo pode abrir a série 1 no lugar dele.

Para instalar o FAP 2.0 agora e remover a série 1 depois (o FAP 2.0 avisa e remove com um botão, sem senha):

  FAP_IGNORAR_SERIE1=1 bash install.sh

Se quiser guardar a série 1 antes, o backup está em:
  https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP
MSG
    exit 1
  fi
fi

# ---------- origem dos arquivos ----------
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
# Em --update a partir da cópia instalada (/usr/lib/fap), os arquivos locais SÃO a versão atual: é preciso baixar a nova.
JA_INSTALADO=0; [ -n "$AQUI" ] && [ "$(realpath "$AQUI")" = "$(realpath -m "$LIB")" ] && JA_INSTALADO=1
if [ "$LOCAL" = 1 ] || [ -n "$DESTDIR" ] || { [ -n "$AQUI" ] && [ -f "$AQUI/server.js" ] && [ -f "$AQUI/manifesto/itens.json" ] && { [ "$MODO" != "atualizar" ] || [ "$JA_INSTALADO" = 0 ]; }; }; then
  SRC="$AQUI"
else
  msg "Baixando o FAP $VERSAO"
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
  curl -fsSL "$REPO_TARBALL" | tar -xz -C "$TMP" --strip-components=1
  SRC="$TMP"
fi
[ -f "$SRC/server.js" ] || erro "Arquivos do FAP não encontrados em $SRC"
# Rodando a cópia que já está instalada (ex.: /usr/lib/fap/install.sh --update): copia para um lugar
# temporário antes de apagar /usr/lib/fap, senão o instalador apagaria a própria origem.
if [ "$(realpath "$SRC")" = "$(realpath -m "$LIB")" ]; then
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT; cp -r "$SRC/." "$TMP/src-copia"; SRC="$TMP/src-copia"
fi

# ---------- dependências e compilação (fora do modo --destdir) ----------
if [ -z "$DESTDIR" ]; then
  msg "Conferindo dependências"
  FALTAM=()
  for p in nodejs polkit gcc pkgconf-pkg-config gtk3-devel webkit2gtk4.1-devel curl tar xdg-utils; do rpm -q "$p" >/dev/null 2>&1 || FALTAM+=("$p"); done
  if [ ${#FALTAM[@]} -gt 0 ]; then msg "Instalando: ${FALTAM[*]}"; raiz dnf install -y "${FALTAM[@]}"; fi
  node -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)' || erro "É preciso Node.js 18 ou mais novo."
  msg "Compilando o container (WebKitGTK)"
  [ -n "${TMP:-}" ] || { TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT; }
  gcc -O2 -Wall -DFAP_VERSION="\"$VERSAO\"" -o "$TMP/fap-container" "$SRC/src/fap-container.c" $(pkg-config --cflags --libs gtk+-3.0 webkit2gtk-4.1)
  CONTAINER="$TMP/fap-container"
else
  CONTAINER=""
fi

# ---------- instalar ----------
msg "Instalando em /usr/lib/fap"
# Se um FAP antigo ainda estiver rodando, o servidor dele guardaria textos e itens da versão anterior.
pkill -u "$(id -u)" -f 'node /usr/lib/fap/server.js' 2>/dev/null || true
raiz rm -rf "$LIB"; raiz install -d -m 755 "$LIB" "$(dirname "$BIN")" "$(dirname "$HELPER")" "$(dirname "$POLICY")" "$(dirname "$DESKTOP")"
for d in lib manifesto helper web locales bin scripts src packaging; do raiz cp -r "$SRC/$d" "$LIB/$d"; done
raiz install -m 644 "$SRC/server.js" "$SRC/package.json" "$LIB/"
raiz install -m 755 "$SRC/install.sh" "$LIB/install.sh"
[ -n "$CONTAINER" ] && raiz install -m 755 "$CONTAINER" "$LIB/fap-container"
raiz chmod -R go-w "$LIB"
raiz install -m 755 "$SRC/packaging/fap" "$BIN"
raiz install -m 644 "$SRC/packaging/org.fap.helper.policy" "$POLICY"
raiz install -m 644 "$SRC/packaging/fap.desktop" "$DESKTOP"
raiz rm -f "$ICONES/scalable/apps/fap.svg"
for s in $TAMANHOS; do raiz install -D -m 644 "$SRC/packaging/icons/fap-$s.png" "$ICONES/${s}x${s}/apps/fap.png"; done

# O helper roda como root via pkexec: wrapper fixo, node por caminho absoluto, código só em /usr/lib/fap.
NODE_BIN="$(command -v node || echo /usr/bin/node)"
printf '#!/bin/sh\nexec %s /usr/lib/fap/helper/fap-helper.js\n' "$NODE_BIN" | raiz tee "$HELPER" >/dev/null
raiz chmod 755 "$HELPER"

if [ -z "$DESTDIR" ]; then
  command -v restorecon >/dev/null 2>&1 && raiz restorecon -R /usr/lib/fap /usr/libexec/fap-helper /usr/bin/fap 2>/dev/null || true
  command -v gtk-update-icon-cache >/dev/null 2>&1 && raiz gtk-update-icon-cache -q /usr/share/icons/hicolor 2>/dev/null || true
  command -v update-desktop-database >/dev/null 2>&1 && raiz update-desktop-database -q /usr/share/applications 2>/dev/null || true
  # KDE guarda o menu em cache; sem isto a entrada pode demorar a aparecer.
  [ -n "${FAP_VIA_HELPER:-}" ] || for k in kbuildsycoca6 kbuildsycoca5; do command -v "$k" >/dev/null 2>&1 && { "$k" >/dev/null 2>&1 || true; break; }; done
fi

# ---------- conferência ----------
FALHOU=0
for f in "$LIB/server.js" ${CONTAINER:+"$LIB/fap-container"} "$BIN" "$HELPER" "$POLICY" "$DESKTOP" "$ICONES/256x256/apps/fap.png"; do
  [ -e "$f" ] || { printf '\033[31mFaltando:\033[0m %s\n' "$f" >&2; FALHOU=1; }
done
[ "$FALHOU" = 0 ] || erro "A instalação ficou incompleta. Rode o instalador de novo e, se repetir, abra uma issue com esta mensagem."
msg "FAP $VERSAO instalado."
cat <<LOCAIS
  Programa:    /usr/lib/fap   (comando: fap)
  Menu:        /usr/share/applications/fap.desktop  ("Fedora Advantage Panel")
  Seus dados:  ~/.local/state/fap   (criado ao abrir o FAP pela primeira vez)
Abra pelo menu de aplicativos ou rode: fap
Se a entrada não aparecer no menu, encerre a sessão e entre de novo.
LOCAIS

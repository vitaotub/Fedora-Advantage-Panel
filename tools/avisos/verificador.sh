#!/bin/sh
# FAP: o notificador de atualizações NATIVO do seu desktop só roda nos dias escolhidos. Não instala nada.
CH="$HOME/.config/fap"; ST="$HOME/.local/share/fap"
DIAS=$(cat "$CH/dias-atualizacoes" 2>/dev/null) || exit 0
[ -n "$DIAS" ] || exit 0
[ -n "${WAYLAND_DISPLAY:-}${DISPLAY:-}" ] || exit 0
HOJE=$(date +%-d); DATA=$(date +%F); UIDN=$(id -u); NOVO=0
case ",$DIAS," in *",$HOJE,"*) HOJE_OK=1 ;; *) HOJE_OK=0 ;; esac
for f in org.kde.discover.notifier.desktop gnome-software-service.desktop org.mageia.dnfdragora-updater.desktop pk-update-icon.desktop; do
  [ -f "/etc/xdg/autostart/$f" ] || continue
  grep -q '^# FAP-gerenciado' "$HOME/.config/autostart/$f" 2>/dev/null || continue
  CMD=$(sed -n 's/^Exec=//p' "/etc/xdg/autostart/$f" | head -n1 | sed 's/ %[a-zA-Z]//g')
  [ -n "$CMD" ] || continue
  N=${f%.desktop}
  if [ "$HOJE_OK" = 1 ]; then
    pgrep -u "$UIDN" -f "$CMD" >/dev/null 2>&1 && continue
    # shellcheck disable=SC2086
    systemd-run --user --quiet --collect --unit="fap-notificador-$N" $CMD >/dev/null 2>&1 && NOVO=1
  else
    case "$CMD" in *gnome-software*) continue ;; esac   # no GNOME o serviço é o mesmo processo da janela: não encerramos
    systemctl --user stop "fap-notificador-$N.service" >/dev/null 2>&1
    pkill -u "$UIDN" -f "$CMD" >/dev/null 2>&1
  fi
done
if [ "$HOJE_OK" = 1 ] && [ "$NOVO" = 1 ] && [ "$(cat "$ST/ultimo-gatilho" 2>/dev/null)" != "$DATA" ]; then
  echo "$DATA" > "$ST/ultimo-gatilho"
  systemd-run --user --quiet --collect --on-active=20s timeout 180 pkcon -n refresh >/dev/null 2>&1
fi
exit 0

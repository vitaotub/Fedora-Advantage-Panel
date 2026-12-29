'use strict';
// Avisos de atualização por dias do mês (item "avisos-atualizacao"): restaura o padrão do Fedora para o usuário.
// Roda como o próprio usuário (sem root) e só apaga o que o FAP criou (arquivos de autostart com a marca "# FAP-gerenciado").
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const MARCA = '# FAP-gerenciado';
const DESKTOPS = ['org.kde.discover.notifier.desktop', 'gnome-software-service.desktop', 'org.mageia.dnfdragora-updater.desktop', 'pk-update-icon.desktop'];
const arquivos = home => ({
  dias: path.join(home, '.config/fap/dias-atualizacoes'),
  gatilho: path.join(home, '.local/share/fap/ultimo-gatilho'),
  bin: path.join(home, '.local/bin/fap-notificadores-atualizacao'),
  unidades: ['timer', 'service'].map(e => path.join(home, `.config/systemd/user/fap-notificadores-atualizacao.${e}`)),
  autostart: DESKTOPS.map(f => path.join(home, '.config/autostart', f)),
});

function ativo(home) { return fs.existsSync(arquivos(home).dias); }

function restaurar(home, { exec = (c, a) => spawnSync(c, a, { stdio: 'ignore' }), simular = false } = {}) {
  const a = arquivos(home), removidos = [];
  const sd = (...args) => { try { exec('systemctl', ['--user', ...args]); } catch { /* sem sessão do systemd: segue */ } };
  if (simular) return { simulado: true, removidos: [a.dias] };
  sd('disable', '--now', 'fap-notificadores-atualizacao.timer');
  for (const f of DESKTOPS) sd('stop', `fap-notificador-${f.replace(/\.desktop$/, '')}.service`);
  for (const f of a.autostart) {
    let txt = ''; try { txt = fs.readFileSync(f, 'utf8'); } catch { continue; }
    if (txt.includes(MARCA)) { fs.rmSync(f, { force: true }); removidos.push(f); }   // arquivo do próprio usuário (sem a marca) é mantido
  }
  for (const f of [...a.unidades, a.bin, a.dias, a.gatilho]) if (fs.existsSync(f)) { fs.rmSync(f, { force: true }); removidos.push(f); }
  sd('daemon-reload');
  return { removidos };
}

module.exports = { ativo, restaurar, MARCA, DESKTOPS };

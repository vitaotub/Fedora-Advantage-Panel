'use strict';
// Atalhos do FAP que ficam na pasta pessoal do usuário (cópia na Área de Trabalho, ~/.local/share/applications, autostart).
// O desinstalador do sistema só remove /usr/share/applications/fap.desktop; estes sobravam e, sem o programa, o desktop mostra um erro ao clicar.
// Só apaga arquivo cujo Exec é exatamente o comando do FAP (fap ou /usr/bin/fap, com ou sem argumentos) e cujo nome é o do FAP.
const fs = require('fs');
const path = require('path');

const NOME_ARQ = /^(fap|fedora-advantage-panel|org\.fap\.[A-Za-z0-9._-]*)\.desktop$/i;
const ehFap = txt => {
  const exec = /^Exec=\s*(\S+)/m.exec(txt), nome = /^Name(?:\[[^\]]*\])?=\s*(.+)$/m.exec(txt);
  return !!(exec && /^(?:\/usr\/bin\/)?fap$/.test(exec[1].replace(/^"|"$/g, '')) && nome && /Fedora Advantage Panel|^FAP$/i.test(nome[1].trim()));
};

// Pastas onde um atalho pessoal pode estar: a Área de Trabalho (nome varia com o idioma; vem de user-dirs.dirs), o menu do usuário e o autostart.
function pastas(home, ler = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } }) {
  const lista = [path.join(home, '.local/share/applications'), path.join(home, 'Desktop'), path.join(home, '.config/autostart')];
  const ud = ler(path.join(home, '.config/user-dirs.dirs'));
  const m = ud && /^XDG_DESKTOP_DIR="?([^"\n]+)"?/m.exec(ud);
  if (m) lista.push(m[1].replace('$HOME', home).replace(/^~(?=\/)/, home));
  return [...new Set(lista.map(p => path.resolve(p)).filter(p => p === home || p.startsWith(home + path.sep)))];
}

function acharAtalhos(home, io = {}) {
  const listar = io.listar || (d => { try { return fs.readdirSync(d); } catch { return []; } });
  const ler = io.ler || (f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } });
  const lstat = io.lstat || (f => { try { return fs.lstatSync(f); } catch { return null; } });
  const lerLink = io.lerLink || (f => { try { return fs.readlinkSync(f); } catch { return null; } });
  const achados = [];
  for (const dir of pastas(home, ler)) {
    for (const nome of listar(dir)) {
      if (!nome.endsWith('.desktop')) continue;
      const f = path.join(dir, nome), st = lstat(f);
      if (!st) continue;
      if (st.isSymbolicLink()) { if (/(^|\/)fap\.desktop$/.test(lerLink(f) || '')) achados.push(f); continue; }   // link para o atalho do sistema
      if (!NOME_ARQ.test(nome) && !(dir.endsWith('Desktop') || /Trabalho/i.test(dir))) continue;
      const txt = ler(f);
      if (txt && ehFap(txt)) achados.push(f);
    }
  }
  return achados;
}
function removerAtalhos(home, io = {}) {
  const rm = io.rm || (f => fs.rmSync(f, { force: true }));
  const achados = acharAtalhos(home, io);
  for (const f of achados) rm(f);
  return achados;
}
module.exports = { acharAtalhos, removerAtalhos, ehFap, pastas };

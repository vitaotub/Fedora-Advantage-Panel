'use strict';
// Detecta o que já está instalado/ativo. Retorna { id: true | false | null } (null = não dá para saber).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rodarLeitura } = require('./exec-seguro');

const PASTAS_FONTES = ['/usr/share/fonts/msttcore', '/usr/share/fonts/microsoft', '/usr/local/share/fonts/microsoft-core', '~/.local/share/fonts/microsoft-core', '~/.local/share/fonts', '~/.fonts'];

async function detectar(itens, opc = {}) {
  const run = opc.run || rodarLeitura;
  const lerArq = opc.ler || (f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } });
  const existe = opc.existe || (f => fs.existsSync(f));
  const listar = opc.listar || (d => { try { return fs.readdirSync(d); } catch { return null; } });
  const home = opc.home || os.homedir();
  const out = {};

  // rpm: uma única consulta para todos os pacotes
  const pkgs = [...new Set(itens.flatMap(i => i.detecta?.tipo === 'rpm' ? [i.detecta.pkg] : (i.detecta?.tipo === 'rpm-algum' || i.detecta?.tipo === 'rpm-todos') ? i.detecta.pkgs : []))];
  let rpmOk = new Set(), rpmSabe = false;
  if (pkgs.length) {
    const r = await run('rpm', ['-q', '--qf', '%{NAME}\\n', ...pkgs]);
    if (r.codigo !== -1 && r.codigo !== 127) { rpmSabe = true; rpmOk = new Set(r.saida.split('\n').map(s => s.trim()).filter(Boolean)); }
  }
  // flatpak (usuário)
  let fpApps = null, fpRemotes = null;
  if (itens.some(i => i.detecta?.tipo === 'flatpak')) {
    const r = await run('flatpak', ['list', '--app', '--columns=application']);
    if (r.ok) fpApps = new Set(r.saida.split('\n').map(s => s.trim()).filter(Boolean));
  }
  if (itens.some(i => ['flatpak-remote', 'flatpak-remote-ausente'].includes(i.detecta?.tipo))) {
    const r = await run('flatpak', ['remotes', '--columns=name']);
    if (r.ok) fpRemotes = new Set(r.saida.split('\n').map(s => s.trim()).filter(Boolean));
  }
  let grupos = null;
  if (itens.some(i => i.detecta?.tipo === 'grupo')) {
    const r = await run('id', ['-nG']);
    if (r.ok) grupos = new Set(r.saida.trim().split(/\s+/));
  }
  const cmdline = lerArq('/proc/cmdline');
  // Famílias de fonte instaladas (fc-list enxerga as do sistema e as do usuário, seja qual for a origem)
  let familias = null;
  if (itens.some(i => i.detecta?.tipo === 'fontes')) {
    const r = await run('fc-list', [':', 'family']);
    if (r.ok && r.saida) familias = new Set(r.saida.split('\n').flatMap(l => l.split(',')).map(s => s.trim().toLowerCase()).filter(Boolean));
  }

  for (const it of itens) {
    const d = it.detecta; let v = null;
    if (d) switch (d.tipo) {
      case 'rpm': v = rpmSabe ? rpmOk.has(d.pkg) : null; break;
      case 'flatpak': v = fpApps ? fpApps.has(d.id) : null; break;
      case 'rpm-todos': v = rpmSabe ? d.pkgs.every(p => rpmOk.has(p)) : null; break;
      case 'rpm-algum': v = rpmSabe ? d.pkgs.some(p => rpmOk.has(p)) : null; break;
      case 'flatpak-remote-ausente': v = fpRemotes ? !d.ids.some(x => fpRemotes.has(x)) : null; break;
      case 'flathub-unico': { const f = opc.flathubRemotos || require('./sistema').flathubRemotos(home); v = !(f.usuario && f.sistema) && !(f.usuario && !f.sistema); break; }
      case 'flatpak-remote': v = fpRemotes ? fpRemotes.has(d.id) : null; break;
      case 'arquivo': v = existe(d.path); break;
      case 'arquivo-usuario': v = existe(path.join(home, d.path)); break;
      case 'grupo': v = grupos ? grupos.has(d.grupo) : null; break;
      case 'modulo': v = existe('/sys/module/' + d.nome); break;
      case 'fontes': {
        // 1) todas as famílias aparecem no fc-list; 2) ou os arquivos das fontes estão nas pastas conhecidas (nome de família diferente do esperado não pode esconder uma instalação feita)
        if (familias && d.familias.every(f => familias.has(f.toLowerCase()))) { v = true; break; }
        const nomes = new Set();
        for (const dir of PASTAS_FONTES.map(x => x.startsWith('~') ? path.join(home, x.slice(1)) : x)) for (const f of listar(dir) || []) nomes.add(f.toLowerCase());
        v = d.arquivos.every(a => nomes.has(a)) ? true : (familias ? false : null);
        break;
      }
      case 'arquivo-contem': { const t = lerArq(d.path); v = t === null ? null : new RegExp(d.regex, 'm').test(t); break; }
      case 'entrada-eac': v = require('./eac').entradaEac({ ler: lerArq, listar, existe, estado: opc.estado }); break;   // entrada Fedora-EAC: do FAP, à mão ou por outro meio
      case 'cmdline': v = cmdline === null ? null : cmdline.split(/\s+/).includes(d.arg); break;
    }
    out[it.id] = v;
  }
  return out;
}

module.exports = { detectar };

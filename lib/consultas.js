'use strict';
// Consultas somente leitura. Conjunto FECHADO: o navegador pede por id.
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');

const run = (bin, args, t = 8000) => new Promise(res =>
  execFile(bin, args, { timeout: t, maxBuffer: 1 << 20 }, (e, out) => res(e ? null : String(out))));
const ler = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };

function osRelease(f = process.env.FAP_OS_RELEASE || '/etc/os-release') {
  const t = ler(f) || '';
  const o = {};
  for (const l of t.split('\n')) { const m = l.match(/^(\w+)="?(.*?)"?$/); if (m) o[m[1]] = m[2]; }
  return o;
}

// Estado do ambiente: alimenta os chips da tela inicial e o bloqueio de dnf no Atomic.
async function ambiente() {
  const r = osRelease();
  const atomic = fs.existsSync('/run/ostree-booted');
  const sb = await run('mokutil', ['--sb-state']);
  return {
    fedora: r.VERSION_ID || null, variante: r.VARIANT_ID || null, nome: r.PRETTY_NAME || null, atomic,
    desktop: process.env.XDG_CURRENT_DESKTOP || null, sessao: process.env.XDG_SESSION_TYPE || null,
    secureBoot: sb ? /enabled/i.test(sb) : null, kernel: os.release(), usuario: os.userInfo().username,
  };
}

const CONSULTAS = {
  'versao-fedora': async () => ({ ...(await ambiente()) }),
  'secureboot-estado': async () => ({ saida: (await run('mokutil', ['--sb-state'])) || 'indisponivel' }),
  'painel-sistema': async () => ({
    cpus: os.cpus().length, carga: os.loadavg(), memTotal: os.totalmem(), memLivre: os.freemem(), uptime: os.uptime(),
  }),
  'top-processos': async () => ({ saida: await run('ps', ['-eo', 'pid,comm,%cpu,%mem', '--sort=-%cpu']) }),
  'armazenamento': async () => ({ saida: await run('df', ['-hT', '-x', 'tmpfs', '-x', 'devtmpfs']) }),
  'erros-recentes': async () => ({ saida: await run('journalctl', ['-p', 'err', '--since', '-24h', '-n', '200', '--no-pager']) }),
  'verificar-aceleracao': async () => ({ saida: await run('vainfo', []) || 'vainfo não instalado' }),
  'selinux-status': async () => ({ saida: await run('getenforce', []) }),
  'zram-estado': async () => {
    const z = await run('zramctl', []);
    const alg = ler('/sys/block/zram0/comp_algorithm');
    const sw = ler('/proc/sys/vm/swappiness'), pc = ler('/proc/sys/vm/page-cluster');
    return { saida: [z ? z.trim() : 'zramctl: sem dispositivo zram ou comando indisponível',
      alg ? 'comp_algorithm: ' + alg.trim() : null, sw ? 'vm.swappiness = ' + sw.trim() : null, pc ? 'vm.page-cluster = ' + pc.trim() : null].filter(Boolean).join('\n') };
  },
  'estado-ajustes': async () => ({}), // preenchido por detecção no servidor (lib/deteccao.js, etapa seguinte)
};

async function consultar(id) {
  const f = CONSULTAS[id];
  if (!f) { const e = new Error('Consulta desconhecida'); e.codigo = 'ITEM_DESCONHECIDO'; throw e; }
  return f();
}

module.exports = { ambiente, consultar, osRelease };

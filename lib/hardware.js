'use strict';
// Detecta hardware relevante (GPU, rede, periféricos) a partir de lspci/lsusb.
const { rodarLeitura } = require('./exec-seguro');

function parseLspci(txt) {
  const gpus = new Set(), outros = new Set();
  for (const l of txt.split('\n')) {
    const m = l.match(/\[([0-9a-f]{4}):([0-9a-f]{4})\]/i); if (!m) continue;
    const ven = m[1].toLowerCase(), dev = m[2].toLowerCase();
    if (/VGA compatible|3D controller|Display controller/i.test(l)) {
      if (ven === '1002') gpus.add('amd'); else if (ven === '10de') gpus.add('nvidia'); else if (ven === '8086') gpus.add('intel');
    }
    if (ven === '10ec' && dev === '8168') outros.add('realtek-r8168');
    if (ven === '14e4' && /Network controller|Wireless/i.test(l)) outros.add('broadcom-wl');
  }
  return { gpus, outros };
}
function parseLsusb(txt) {
  const o = new Set();
  for (const l of txt.split('\n')) {
    const m = l.match(/ID ([0-9a-f]{4}):([0-9a-f]{4})/i); if (!m) continue;
    if (m[1].toLowerCase() === '1532') o.add('razer');
    if (m[1].toLowerCase() === '045e' && /xbox/i.test(l)) o.add('xbox-wireless');
  }
  return o;
}
// Marca/modelo do notebook pelo DMI (sem permissão especial). Em muitos modelos o product_name é só o código da placa (ex.: GA402XV);
// o nome da linha ("ROG Zephyrus G14") vem em product_family. Desktops ficam de fora: estas ferramentas são para notebooks.
const CHASSI_NOTEBOOK = new Set([8, 9, 10, 11, 14, 30, 31, 32]);
function ehNotebook(d) { const c = parseInt(String(d.chassi || '').trim(), 10); return Number.isNaN(c) || CHASSI_NOTEBOOK.has(c); }
// Devolve as etiquetas de notebook que valem para este computador (uma lista, possivelmente vazia).
function marcasDmi(d = {}) {
  if (!ehNotebook(d)) return [];
  const ven = String(d.vendor || ''), nomes = [d.family, d.produto, d.placa].map(x => String(x || '')).join(' '), tudo = ven + ' ' + nomes;
  const o = [];
  if (/ASUS/i.test(ven) && /\b(ROG|TUF)\b/i.test(nomes)) o.push('asus-rog');
  if (/Microsoft/i.test(ven) && /Surface/i.test(nomes)) o.push('surface');
  if (/TUXEDO|CLEVO|TONGFANG|SCHENKER|\bXMG\b/i.test(tudo)) o.push('tuxedo');
  if (/Razer/i.test(ven) && /Blade/i.test(nomes)) o.push('razer');
  if (/LENOVO/i.test(ven) && /Legion/i.test(nomes)) o.push('nb-legion');
  if (/LENOVO/i.test(ven) && /ThinkPad/i.test(nomes)) o.push('nb-thinkpad');
  if (/System76/i.test(ven)) o.push('nb-system76');
  if (/Acer/i.test(ven) && /Predator|Nitro/i.test(nomes)) o.push('nb-acer');
  if (/Micro-Star|MSI/i.test(ven)) o.push('nb-msi');
  if (/Apple/i.test(ven)) o.push('nb-macbook');
  if (/SLIMBOOK|Slimbook/i.test(tudo)) o.push('nb-slimbook');
  return o;
}
function parseDmi(d = {}) { return marcasDmi(d).includes('asus-rog'); }
function lerDmi(ler = f => { try { return require('fs').readFileSync(f, 'utf8').trim(); } catch { return ''; } }) {
  const r = n => ler('/sys/class/dmi/id/' + n);
  return { vendor: r('sys_vendor') || r('board_vendor'), family: r('product_family'), produto: r('product_name'), placa: r('board_name'), chassi: r('chassis_type') };
}
async function detectarHardware(run = rodarLeitura, ler) {
  const a = await run('lspci', ['-nn']), b = await run('lsusb', []);
  const p = a.ok ? parseLspci(a.saida) : { gpus: new Set(), outros: new Set() };
  const u = b.ok ? parseLsusb(b.saida) : new Set();
  const marcas = marcasDmi(lerDmi(ler));
  return { gpus: [...p.gpus], tags: [...new Set([...p.gpus, ...p.outros, ...u, ...marcas])], sabe: a.ok };
}
module.exports = { detectarHardware, parseLspci, parseLsusb, parseDmi, marcasDmi };

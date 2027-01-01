'use strict';
// Prontidão para o Easy Anti-Cheat Linux v2. Verificação + orientação; NUNCA garantia.
// Cada requisito vira: passou | falhou | nao-verificavel. Fonte dos critérios: PESQUISA-EAC-V2.md (anúncio da Epic).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rodarLeitura } = require('./exec-seguro');

// Mesma lista que o `ujust check-anticheat` do Bazzite verifica (kernel, módulos, TPM, Secure Boot, MOKs, measured boot), mais os ajustes de boot do guia do easy.ac.
const REQUISITOS = ['kernel-assinado', 'modulos-assinados', 'tpm', 'secure-boot', 'mok-conhecidas', 'measured-boot', 'iommu', 'lockdown', 'kexec', 'bpf-lsm'];
// O que o FAP corrige (itens do manifesto) e o que só orienta.
const CORRECAO = { kexec: 'eac-entrada-boot', lockdown: 'eac-entrada-boot', 'bpf-lsm': 'eac-entrada-boot', iommu: 'eac-entrada-boot' };
const SO_BIOS = new Set(['tpm', 'secure-boot']);

const mok = require('./mok');
const CHAVES_CONHECIDAS = mok.CHAVES_CONHECIDAS;

// MOKs cadastrados que NÃO estão na lista (ex.: a chave local do akmods, usada para o driver NVIDIA).
// Devolve null se não deu para ler.
async function moksLocais(run) {
  const r = await run('mokutil', ['--list-enrolled']);
  if (!r.ok || !/\[key \d+\]/.test(r.saida)) return r.ok && r.saida ? [] : null;
  return mok.parsearEnrolled(r.saida).filter(c => !mok.conhecida(c.assunto, c.emissor)).map(c => c.nome);
}

// Agrupa nomes repetidos (o mesmo nome costuma aparecer em vários certificados): [{nome, qtd}] em ordem alfabética.
function agruparChaves(locais) {
  const m = new Map();
  for (const n of locais || []) { const k = String(n).trim().toLowerCase(); const g = m.get(k); if (g) g.qtd++; else m.set(k, { nome: String(n).trim(), qtd: 1 }); }
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}

function lerCom(ler) { return ler || (f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } }); }

async function verificar(opc = {}) {
  const ler = lerCom(opc.ler), run = opc.run || rodarLeitura, existe = opc.existe || (f => fs.existsSync(f));
  const lista = opc.listar || (d => { try { return fs.readdirSync(d); } catch { return null; } });
  const r = {};
  const set = (id, estado, detalhe) => { r[id] = { id, estado, detalhe: detalhe || null }; };

  // 3 Secure Boot
  const sb = await run('mokutil', ['--sb-state']);
  if (sb.ok || sb.saida) set('secure-boot', /enabled/i.test(sb.saida) ? 'passou' : (/disabled/i.test(sb.saida) ? 'falhou' : 'nao-verificavel'), sb.saida.trim());
  else {
    const ev = opc.efivar ? opc.efivar() : (() => { try { return fs.readFileSync('/sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c'); } catch { return null; } })();
    set('secure-boot', ev ? (ev[ev.length - 1] === 1 ? 'passou' : 'falhou') : 'nao-verificavel');
  }
  // 2 TPM 2.0
  const tpm = ler('/sys/class/tpm/tpm0/tpm_version_major');
  set('tpm', tpm === null ? 'falhou' : (tpm.trim() === '2' ? 'passou' : 'falhou'), tpm === null ? 'sem-tpm' : 'v' + tpm.trim());
  // 4 Measured boot — sem comando oficial: só indício (log de medições do firmware)
  set('measured-boot', existe('/sys/kernel/security/tpm0/binary_bios_measurements') ? 'passou' : 'nao-verificavel', 'indicio');
  // 5 IOMMU ligado e sem passthrough (sem comando oficial: heurística)
  const cmd = ler('/proc/cmdline') || '';
  const passthrough = /\biommu=pt\b|\biommu\.passthrough=1\b/.test(cmd);
  const grupos = lista('/sys/kernel/iommu_groups');
  if (grupos === null) set('iommu', 'nao-verificavel');
  else if (!grupos.length) set('iommu', 'falhou', 'desligado');
  else if (passthrough) set('iommu', 'falhou', 'passthrough');
  // A Epic pede o passthrough desligado de forma explícita no boot (o launcher mostra iommu.passthrough=0): sem o parâmetro, não damos como atendido.
  else if (!/(?:^|\s)iommu\.passthrough=0(?:\s|$)/.test(cmd)) set('iommu', 'falhou', 'sem-parametro-iommu');
  else set('iommu', 'passou', 'indicio');
  // 6 Lockdown
  const lk = ler('/sys/kernel/security/lockdown');
  set('lockdown', lk === null ? 'nao-verificavel' : (/\[integrity\]/.test(lk) ? 'passou' : 'falhou'), lk && (lk.match(/\[(\w+)\]/) || [])[1]);
  // 7 kexec
  const kx = ler('/proc/sys/kernel/kexec_load_disabled');
  set('kexec', kx === null ? 'nao-verificavel' : (kx.trim() === '1' ? 'passou' : 'falhou'));
  // 8 BPF LSM
  const lsm = ler('/sys/kernel/security/lsm');
  set('bpf-lsm', lsm === null ? 'nao-verificavel' : (lsm.trim().split(',').includes('bpf') ? 'passou' : 'falhou'));
  // 1 Kernel assinado por chave conhecida: lê a assinatura (PE/Authenticode) do vmlinuz em uso
  const k = await kernelAssinado(run, opc);
  set('kernel-assinado', k.estado, k.detalhe);
  // 2 Módulos carregados todos assinados (o kernel do Fedora assina os seus; módulo sem assinatura não carrega com lockdown)
  const an = await analisarModulos(run);
  if (an === null || an.total === 0) set('modulos-assinados', 'nao-verificavel');
  else if (an.semAssinatura.length) { set('modulos-assinados', 'falhou', `${an.semAssinatura.length}/${an.total}`); r['modulos-assinados'].modulos = an.semAssinatura.slice(0, 20); }
  else set('modulos-assinados', 'passou', `${an.total}`);
  // 5 Só chaves MOK conhecidas: qualquer MOK local reprova, mesmo com o kernel do Fedora.
  const locais = await moksLocais(run);
  if (locais && locais.length) { set('mok-conhecidas', 'falhou', 'mok-local'); r['mok-conhecidas'].variante = 'mok-local'; r['mok-conhecidas'].chaves = agruparChaves(locais); r['mok-conhecidas'].total = locais.length; }
  else set('mok-conhecidas', locais === null ? 'nao-verificavel' : 'passou');

  const modulos = an === null ? null : an.externos;
  const requisitos = REQUISITOS.map(id => ({ ...r[id], corrigivel: CORRECAO[id] || null, soBios: SO_BIOS.has(id) }));
  return { requisitos, modulos, resumo: { passou: requisitos.filter(x => x.estado === 'passou').length, total: requisitos.length },
    aviso: 'nao-e-garantia' };
}

// Assinatura do kernel em uso. O vmlinuz do Fedora é um executável EFI (PE) com a assinatura embutida; lemos o certificado dela
// e o comparamos com as chaves conhecidas. Sem leitura ou sem openssl: "não verificável" (nunca chuta).
function certificadoPE(arq, abrir = fs) {
  let fd;
  try {
    fd = abrir.openSync(arq, 'r');
    const cab = Buffer.alloc(4096); const n = abrir.readSync(fd, cab, 0, 4096, 0);
    if (n < 0x100 || cab.readUInt16LE(0) !== 0x5a4d) return { erro: 'nao-pe' };
    const pe = cab.readUInt32LE(0x3c);
    if (pe + 24 + 128 > n || cab.toString('latin1', pe, pe + 4) !== 'PE\0\0') return { erro: 'nao-pe' };
    const opt = pe + 24, dir = opt + (cab.readUInt16LE(opt) === 0x20b ? 112 : 96);
    const off = cab.readUInt32LE(dir + 32), tam = cab.readUInt32LE(dir + 36);   // entrada 4: tabela de certificados
    if (!off || !tam) return { erro: 'sem-assinatura' };
    if (tam > (1 << 20)) return { erro: 'nao-pe' };
    const w = Buffer.alloc(tam); abrir.readSync(fd, w, 0, tam, off);
    const len = w.readUInt32LE(0);
    if (len < 9 || len > tam) return { erro: 'nao-pe' };
    return { der: w.subarray(8, len) };
  } catch (e) { return { erro: e && e.code === 'EACCES' ? 'sem-permissao' : 'ilegivel' }; }
  finally { if (fd !== undefined) try { abrir.closeSync(fd); } catch { /* já fechado */ } }
}
async function kernelAssinado(run, opc = {}) {
  const rel = opc.release || os.release();
  const existe = opc.existe || (f => fs.existsSync(f));
  const arq = (opc.imagens || [`/boot/vmlinuz-${rel}`, `/lib/modules/${rel}/vmlinuz`]).find(f => existe(f));
  if (!arq) return { estado: 'nao-verificavel', detalhe: 'sem-imagem' };
  const c = (opc.certificadoPE || certificadoPE)(arq);
  if (c.erro === 'sem-assinatura') return { estado: 'falhou', detalhe: 'sem-assinatura' };
  if (!c.der) return { estado: 'nao-verificavel', detalhe: c.erro || 'ilegivel' };
  let dir;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-pe-'));
    const f = path.join(dir, 'assinatura.der'); fs.writeFileSync(f, c.der, { mode: 0o600 });
    const o = await run('openssl', ['pkcs7', '-inform', 'DER', '-in', f, '-print_certs']);
    if (!o.ok && !/subject=/.test(o.saida)) return { estado: 'nao-verificavel', detalhe: 'sem-openssl' };
    const certs = [];
    for (const m of o.saida.matchAll(/subject=\s*(.+)\n\s*issuer=\s*(.+)/g)) certs.push({ assunto: m[1].trim(), emissor: m[2].trim() });
    if (!certs.length) return { estado: 'nao-verificavel', detalhe: 'ilegivel' };
    const folha = certs.find(x => !certs.some(y => y !== x && y.emissor === x.assunto && y.assunto !== x.assunto)) || certs[0];
    const nome = mok.nomeDe(folha.assunto);
    return { estado: certs.some(x => mok.conhecida(x.assunto, x.emissor)) ? 'passou' : 'falhou', detalhe: nome };
  } catch { return { estado: 'nao-verificavel', detalhe: 'ilegivel' }; }
  finally { if (dir) try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temporário */ } }
}

// Módulos carregados: quais são de fora da árvore do kernel (NVIDIA proprietário, v4l2loopback, xpadneo, VirtualBox…) e quais não têm assinatura.
// Uma única chamada ao modinfo com todos os nomes. Devolve null se o lsmod não rodou.
async function analisarModulos(run = rodarLeitura) {
  const l = await run('lsmod', []);
  if (!l.ok) return null;
  const nomes = l.saida.split('\n').slice(1).map(x => x.split(/\s+/)[0]).filter(n => /^[A-Za-z0-9_]+$/.test(n));
  const externos = [], semAssinatura = [];
  if (nomes.length) {
    const info = await run('modinfo', nomes, 20000);
    for (const bloco of info.saida.split(/^(?=filename:)/m)) {
      const campo = c => (new RegExp('^' + c + ':\\s*(.*)$', 'm').exec(bloco) || [])[1];
      const nome = (campo('name') || '').trim() || (/([^/]+?)\.ko/.exec(campo('filename') || '') || [])[1];
      if (!nome || !/^[A-Za-z0-9_-]+$/.test(nome)) continue;
      const assinante = (campo('signer') || '').trim() || null;
      if (!assinante) semAssinatura.push(nome);
      if ((campo('intree') || '').trim() !== 'Y') externos.push({ nome, assinante });
    }
  }
  return { total: nomes.length, externos, semAssinatura };
}
async function modulosExternos(run = rodarLeitura) { const a = await analisarModulos(run); return a === null ? null : a.externos; }

// Dados do SISTEMA para a entrada de boot (nunca vêm do navegador).
// Já existe uma entrada "Fedora-EAC" (do FAP, feita à mão ou por outro meio)? Então o FAP não cria outra por cima; o "desfazer" a remove.
// Parâmetros que só a entrada "Fedora-EAC" do FAP (ou o guia manual da Epic) coloca no boot.
const ARGS_ENTRADA = ['lockdown=integrity', 'sysctl.kernel.kexec_load_disabled=1', 'iommu.passthrough=0'];
const MARCA_ENTRADA = 'entrada-eac.json';
// true / false / null (não deu para saber). Camadas, da mais forte para a mais fraca:
// 1) ler as entradas BLS (se o usuário comum puder ler /boot/loader/entries); 2) o boot atual já veio com os parâmetros da entrada; 3) o FAP anotou que a criou.
function entradaEac(opc = {}) {
  const ler = lerCom(opc.ler);
  const lista = opc.listar || (d => { try { return fs.readdirSync(d); } catch { return null; } });
  const arqs = lista('/boot/loader/entries');
  if (arqs) return arqs.filter(f => f.endsWith('.conf')).some(f => /^title\s+["']?Fedora-EAC["']?\s*$/m.test(ler('/boot/loader/entries/' + f) || ''));
  const cmd = (ler('/proc/cmdline') || '').split(/\s+/);
  if (ARGS_ENTRADA.every(a => cmd.includes(a))) return true;
  // Marca do FAP: {"existe": true|false}. Escrita ao aplicar/desfazer e pela verificação como administrador.
  if (opc.estado) { try { const m = JSON.parse(ler(path.join(opc.estado, MARCA_ENTRADA)) || 'null'); if (m && typeof m.existe === 'boolean') return m.existe; } catch { /* marca ilegível: ignora */ } }
  return null;
}
const entradaExiste = (opc = {}) => entradaEac(opc) === true;
// Como ESTE boot foi feito: veio pela entrada Fedora-EAC (parâmetros do FAP no /proc/cmdline) ou pela normal, e o que está de fato valendo agora no kernel.
function bootAtual(opc = {}) {
  const ler = lerCom(opc.ler);
  const lista = opc.listar || (d => { try { return fs.readdirSync(d); } catch { return null; } });
  const cmd = (ler('/proc/cmdline') || '').split(/\s+/).filter(Boolean);
  const lsm = (ler('/sys/kernel/security/lsm') || '').trim().split(',').filter(Boolean);
  const lock = (/\[(\w+)\]/.exec(ler('/sys/kernel/security/lockdown') || '') || [])[1] || null;
  const kexec = (ler('/proc/sys/kernel/kexec_load_disabled') || '').trim();
  const intel = /GenuineIntel/.test(ler('/proc/cpuinfo') || '');
  const iommu = (lista('/sys/class/iommu') || []).length > 0;
  const tem = a => cmd.includes(a);
  const parametros = [
    { id: 'lockdown', arg: 'lockdown=integrity', noParametro: tem('lockdown=integrity'), ativo: lock === null ? null : lock === 'integrity' || lock === 'confidentiality' },
    { id: 'kexec', arg: 'sysctl.kernel.kexec_load_disabled=1', noParametro: tem('sysctl.kernel.kexec_load_disabled=1'), ativo: kexec === '' ? null : kexec === '1' },
    { id: 'iommu-passthrough', arg: 'iommu.passthrough=0', noParametro: tem('iommu.passthrough=0'), ativo: null },
  ];
  if (intel) parametros.push({ id: 'iommu-intel', arg: 'intel_iommu=on', noParametro: tem('intel_iommu=on'), ativo: lista('/sys/class/iommu') === null ? null : iommu, opcional: true });
  const lsmArg = cmd.find(a => a.startsWith('lsm='));
  if (lsmArg || !lsm.includes('bpf')) parametros.push({ id: 'bpf-lsm', arg: lsmArg || 'lsm=…,bpf', noParametro: !!lsmArg, ativo: lsm.length ? lsm.includes('bpf') : null, opcional: true });
  return { viaEntrada: ARGS_ENTRADA.every(tem), cmdlineLido: cmd.length > 0, parametros };
}
function contextoEac(ler, opc = {}) {
  const ler0 = ler; ler = lerCom(ler);
  const lsm = (ler('/sys/kernel/security/lsm') || '').trim();
  const cpu = /GenuineIntel/.test(ler('/proc/cpuinfo') || '') ? 'intel' : (/AuthenticAMD/.test(ler('/proc/cpuinfo') || '') ? 'amd' : null);
  return { kernel: os.release(), lsm: lsm || null, cpu, entradaExiste: entradaExiste({ ...opc, ler: ler0 }) };
}

module.exports = { analisarModulos, kernelAssinado, certificadoPE, bootAtual, entradaEac, entradaExiste, MARCA_ENTRADA, moksLocais, agruparChaves, verificar, modulosExternos, contextoEac, REQUISITOS, CORRECAO };

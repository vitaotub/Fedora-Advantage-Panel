'use strict';
// Prontidão para o Easy Anti-Cheat Linux v2. Verificação + orientação; NUNCA garantia.
// Cada requisito vira: passou | falhou | nao-verificavel. Fonte dos critérios: PESQUISA-EAC-V2.md (anúncio da Epic).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rodarLeitura } = require('./exec-seguro');

const REQUISITOS = ['kernel-assinado', 'tpm', 'secure-boot', 'measured-boot', 'iommu', 'lockdown', 'kexec', 'bpf-lsm'];
// O que o FAP corrige (itens do manifesto) e o que só orienta.
const CORRECAO = { kexec: 'eac-entrada-boot', lockdown: 'eac-entrada-boot', 'bpf-lsm': 'eac-entrada-boot', iommu: 'eac-entrada-boot' };
const SO_BIOS = new Set(['tpm', 'secure-boot']);

// Chaves "conhecidas" segundo a Epic (lista parcial publicada no anúncio; ela diz que vai crescer).
// Toda chave cadastrada como MOK precisa estar nela, porque o Linux confia em todos os MOKs para assinar módulos.
const CHAVES_CONHECIDAS = [/Fedora Secure Boot/i, /Microsoft/i, /Canonical/i, /Debian Secure Boot/i, /openSUSE Secure Boot/i,
  /SUSE Linux Enterprise Secure Boot/i, /Rocky Linux Secure Boot/i, /AlmaLinux Secure Boot/i, /Universal Blue/i];

// MOKs cadastrados que NÃO estão na lista (ex.: a chave local do akmods, usada para o driver NVIDIA).
// Devolve null se não deu para ler.
async function moksLocais(run) {
  const r = await run('mokutil', ['--list-enrolled']);
  if (!r.ok || !/\[key \d+\]/.test(r.saida)) return r.ok && r.saida ? [] : null;
  const locais = [];
  for (const bloco of r.saida.split(/\[key \d+\]/).slice(1)) {
    const assunto = (/Subject:\s*(.+)/.exec(bloco) || [])[1] || '';
    const emissor = (/Issuer:\s*(.+)/.exec(bloco) || [])[1] || '';
    if (!CHAVES_CONHECIDAS.some(re => re.test(assunto) || re.test(emissor)))
      locais.push((/CN\s*=\s*([^,\n]+)/.exec(assunto) || [, assunto || 'sem nome'])[1].trim().slice(0, 80));
  }
  return locais;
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
  else set('iommu', passthrough ? 'falhou' : 'passou', passthrough ? 'passthrough' : 'indicio');
  // 6 Lockdown
  const lk = ler('/sys/kernel/security/lockdown');
  set('lockdown', lk === null ? 'nao-verificavel' : (/\[integrity\]/.test(lk) ? 'passou' : 'falhou'), lk && (lk.match(/\[(\w+)\]/) || [])[1]);
  // 7 kexec
  const kx = ler('/proc/sys/kernel/kexec_load_disabled');
  set('kexec', kx === null ? 'nao-verificavel' : (kx.trim() === '1' ? 'passou' : 'falhou'));
  // 8 BPF LSM
  const lsm = ler('/sys/kernel/security/lsm');
  set('bpf-lsm', lsm === null ? 'nao-verificavel' : (lsm.trim().split(',').includes('bpf') ? 'passou' : 'falhou'));
  // 1 Kernel e módulos assinados por chave conhecida: sem comando oficial
  const rel = os.release();
  // O kernel em si o FAP não consegue verificar, mas dá para ver se há chave local (MOK) cadastrada:
  // ela derruba o requisito, mesmo que o kernel seja o do Fedora.
  const locais = await moksLocais(run);
  if (locais && locais.length) { set('kernel-assinado', 'falhou', 'mok-local'); r['kernel-assinado'].variante = 'mok-local'; r['kernel-assinado'].chaves = agruparChaves(locais); r['kernel-assinado'].total = locais.length; }
  else set('kernel-assinado', 'nao-verificavel', /\.fc\d+\./.test(rel) ? 'kernel-fedora' : 'kernel-outro');

  const modulos = await modulosExternos(run, ler);
  const requisitos = REQUISITOS.map(id => ({ ...r[id], corrigivel: CORRECAO[id] || null, soBios: SO_BIOS.has(id) }));
  return { requisitos, modulos, resumo: { passou: requisitos.filter(x => x.estado === 'passou').length, total: requisitos.length },
    aviso: 'nao-e-garantia' };
}

// Módulos carregados que NÃO são da árvore do kernel (NVIDIA proprietário, v4l2loopback, xpadneo, VirtualBox…).
async function modulosExternos(run = rodarLeitura, ler = lerCom()) {
  const l = await run('lsmod', []);
  if (!l.ok) return null;
  const nomes = l.saida.split('\n').slice(1).map(x => x.split(/\s+/)[0]).filter(n => /^[A-Za-z0-9_]+$/.test(n));
  const out = [];
  for (const n of nomes) {
    const info = await run('modinfo', ['-F', 'intree', n]);
    if (info.ok && info.saida.trim() === 'Y') continue;
    const s = await run('modinfo', ['-F', 'signer', n]);
    out.push({ nome: n, assinante: s.ok ? s.saida.trim() || null : null });
  }
  return out;
}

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

module.exports = { bootAtual, entradaEac, entradaExiste, MARCA_ENTRADA, moksLocais, agruparChaves, verificar, modulosExternos, contextoEac, REQUISITOS, CORRECAO };

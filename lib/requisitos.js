'use strict';
// Requisitos do computador para itens ligados a hardware/firmware. Verifica sozinho, na hora de montar
// ou revisar o plano, e devolve avisos com um código (o texto vem dos locales). Nunca executa nada
// além de leituras; o que o FAP não consegue corrigir por software é dito como tal.
const fs = require('fs');
const os = require('os');
const { rodarLeitura } = require('./exec-seguro');

const ITENS_EAC = new Set(['eac-kexec', 'eac-entrada-boot', 'eac-entrada-padrao']);
// Itens cujo módulo fica fora do kernel e, no Fedora com Secure Boot, é assinado com a chave LOCAL (MOK) do usuário.
const ITENS_MODULO_EXTERNO = new Set(['nvidia-driver', 'driver-r8168', 'driver-broadcom-wl', 'driver-xpadneo', 'obs-camera-virtual', 'virtualbox']);
const ITENS_AKMOD = new Set(['nvidia-driver', 'driver-r8168', 'driver-broadcom-wl']);
const CHAVE_AKMODS = '/etc/pki/akmods/certs/public_key.der';

function kernelMenorQue(rel, [ma, mi]) {
  const m = /^(\d+)\.(\d+)/.exec(rel || '');
  return !!m && (+m[1] < ma || (+m[1] === ma && +m[2] < mi));
}

// ctx opcional (testes): { eac, kernel, cpuinfo, run, existe }
async function avaliar(manifesto, ids, ctx = {}) {
  const run = ctx.run || rodarLeitura, existe = ctx.existe || (f => fs.existsSync(f));
  const itens = ids.map(id => manifesto.mapa.get(id)).filter(Boolean);
  const out = [];
  const add = (item, codigo, nivel, dados) => out.push({ item, codigo, nivel, dados: dados || {} });

  // Secure Boot ligado? (usado por NVIDIA e VirtualBox)
  let sb;
  const secureBoot = async () => {
    if (sb !== undefined) return sb;
    const r = await run('mokutil', ['--sb-state']);
    sb = (r.ok || r.saida) ? (/enabled/i.test(r.saida) ? true : (/disabled/i.test(r.saida) ? false : null)) : null;
    return sb;
  };

  // EAC: hardware/firmware que o FAP não consegue criar.
  const eacItens = itens.filter(i => ITENS_EAC.has(i.id));
  if (eacItens.length) {
    const r = ctx.eac || await require('./eac').verificar();
    const por = Object.fromEntries(r.requisitos.map(x => [x.id, x]));
    for (const i of eacItens) {
      if (por.tpm && por.tpm.estado === 'falhou') add(i.id, 'eac-tpm', 'forte', { detalhe: por.tpm.detalhe || '' });
      if (por['secure-boot'] && por['secure-boot'].estado === 'falhou') add(i.id, 'eac-secure-boot', 'forte');
    }
  }
  // EAC x chave local: o Easy Anti-Cheat v2 exige que TODA chave MOK cadastrada seja "conhecida". A chave local do akmods
  // (driver NVIDIA, VirtualBox, câmera virtual…) não é, então os dois objetivos entram em conflito.
  if (eacItens.length) {
    const locais = ctx.moks !== undefined ? ctx.moks : await require('./eac').moksLocais(run).catch(() => null);
    if (locais && locais.length) for (const i of eacItens) add(i.id, 'eac-mok-local', 'forte', { qtd: locais.length });
  }
  if (await secureBoot() === true) for (const i of itens.filter(x => ITENS_MODULO_EXTERNO.has(x.id))) add(i.id, 'eac-modulo-externo', 'info');
  // Drivers compilados na máquina (NVIDIA, r8168, wl) com Secure Boot: o módulo precisa de chave cadastrada (MOK).
  // O FAP cria a chave sozinho junto com o driver; o cadastro exige reiniciar e confirmar na tela azul do firmware.
  for (const i of itens.filter(x => ITENS_AKMOD.has(x.id))) {
    if (await secureBoot() !== true) continue;
    if (!existe(CHAVE_AKMODS)) { add(i.id, 'chave-sera-criada', 'info'); continue; }
    const r = await run('mokutil', ['--test-key', CHAVE_AKMODS]);
    if (/already enrolled/i.test(r.saida || '')) continue;
    add(i.id, 'chave-nao-cadastrada', 'forte');
  }
  // Flathub duplicado (sistema + usuário): avisa em quem vai instalar apps Flatpak.
  {
    const f = ctx.flathubRemotos || require('./sistema').flathubRemotos(os.homedir());
    if (f.sistema && f.usuario) for (const i of itens.filter(x => x.id === 'flatpak-flathub' || x.requer.includes('flatpak-flathub'))) add(i.id, 'flathub-duplicado', 'info');
  }
  // NVIDIA: o FAP identifica a placa e escolhe o driver; placas muito antigas não têm driver proprietário utilizável.
  for (const i of itens.filter(x => x.id === 'nvidia-driver')) {
    const g = ctx.nvidia || await require('./nvidia').detectar(run);
    if (!g.detectada) continue;
    if (g.bloqueado) add(i.id, 'nvidia-bloqueada', 'forte', { modelo: g.modelo });
    else add(i.id, 'nvidia-escolhida', 'info', { modelo: g.modelo, pacote: g.pkg });
  }
  // KVM e VirtualBox no mesmo computador: permitido, mas não ao mesmo tempo.
  if (itens.some(x => x.id === 'qemu-kvm') && itens.some(x => x.id === 'virtualbox')) add('virtualbox', 'kvm-virtualbox-juntos', 'info');
  // Ordem do fluxo NVIDIA: VA-API e variáveis só depois do driver instalado E carregado (isso exige reiniciar).
  const extrasNv = itens.filter(x => x.sequencial === 'nvidia' && x.id !== 'nvidia-driver');
  if (extrasNv.length) {
    const e = ctx.nvidiaEstado || await require('./nvidia').estado(run);
    if (!(e.instalado && e.carregado)) for (const i of extrasNv) add(i.id, 'nvidia-ordem', 'forte');
  }
  // NTSYNC precisa de kernel 6.14+.
  for (const i of itens.filter(x => x.id === 'ntsync')) if (kernelMenorQue(ctx.kernel || os.release(), [6, 14])) add(i.id, 'ntsync-kernel', 'forte', { kernel: ctx.kernel || os.release() });
  // QEMU/KVM precisa de virtualização na CPU (e ligada na BIOS).
  for (const i of itens.filter(x => x.id === 'qemu-kvm')) {
    let info = ctx.cpuinfo; if (info === undefined) { try { info = fs.readFileSync('/proc/cpuinfo', 'utf8'); } catch { info = null; } }
    if (info !== null && !/\b(vmx|svm)\b/.test(info) && !existe('/dev/kvm')) add(i.id, 'kvm-cpu', 'forte');
  }
  // VirtualBox com Secure Boot: os módulos precisam ser assinados.
  for (const i of itens.filter(x => x.id === 'virtualbox')) if (await secureBoot() === true) add(i.id, 'virtualbox-secureboot', 'info');
  // O mesmo problema (ex.: TPM 1.2) vale para vários itens do plano; mostra uma vez só.
  const vistos = new Set();
  return out.filter(x => { const k = x.codigo + '|' + JSON.stringify(x.dados); if (vistos.has(k)) return false; vistos.add(k); return true; });
}

module.exports = { avaliar, kernelMenorQue };

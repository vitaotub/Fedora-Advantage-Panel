'use strict';
// Estado do Secure Boot e da chave de assinatura de módulos (akmods), e o cadastro (MOK) dela.
// Só leituras aqui, exceto montarCadastro (usado pelo helper, que roda como root).
const fs = require('fs');
const { rodarLeitura } = require('./exec-seguro');

const CHAVE = '/etc/pki/akmods/certs/public_key.der';
// Módulos de fora do kernel que o FAP instala e que só carregam com Secure Boot se estiverem assinados por chave cadastrada.
const MODULOS_FORA = ['nvidia', 'nvidia_drm', 'nvidia_modeset', 'nvidia_uvm', 'vboxdrv', 'wl', 'r8168', 'hid_xpadneo', 'xpadneo', 'v4l2loopback'];
const SENHA_OK = /^[A-Za-z0-9]{8,16}$/;   // senha provisória do MOK: só letras e números, 8 a 16

const EFI_SECUREBOOT = '/sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c';
// Secure Boot ligado? Primeiro pergunta ao mokutil. Se ele não responder, lê a variável EFI (qualquer usuário lê):
// o último byte é 1 (ligado) ou 0 (desligado). Sem /sys/firmware/efi o computador nem é UEFI, então não há Secure Boot.
async function secureBootLigado(run = rodarLeitura, opc = {}) {
  const r = await run('mokutil', ['--sb-state']);
  if (/enabled/i.test(r.saida || '')) return true;
  if (/disabled/i.test(r.saida || '')) return false;
  const existe = opc.existe || (f => fs.existsSync(f)), lerBin = opc.lerBin || (f => fs.readFileSync(f));
  try {
    if (!existe('/sys/firmware/efi')) return false;
    const b = lerBin(EFI_SECUREBOOT);
    return b && b.length ? b[b.length - 1] === 1 : null;
  } catch { return null; }
}

// Resultado da verificação feita como administrador (quando o usuário comum não consegue ler a chave): { cadastrada: true|false|null }.
let verificadoRoot = null, arqCache = null;
// O resultado também fica num arquivo, válido só para ESTE boot (o cadastro da chave só muda com reinício).
const bootId = () => { try { return fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(); } catch { return ''; } };
function usarCache(arq) { arqCache = arq; }
function lerCache() {
  if (!arqCache) return null;
  try { const j = JSON.parse(fs.readFileSync(arqCache, 'utf8')); return j.bootId && j.bootId === bootId() && typeof j.cadastrada === 'boolean' ? { cadastrada: j.cadastrada } : null; } catch { return null; }
}
function definirVerificacao(v) {
  verificadoRoot = v;
  if (!arqCache) return;
  try {
    if (v && typeof v.cadastrada === 'boolean') { fs.mkdirSync(require('path').dirname(arqCache), { recursive: true }); fs.writeFileSync(arqCache, JSON.stringify({ bootId: bootId(), cadastrada: v.cadastrada })); }
    else fs.rmSync(arqCache, { force: true });
  } catch { /* só um atalho: sem ele, o FAP verifica de novo */ }
}

// A lista de chaves cadastradas tem a chave DESTE computador? O akmods nomeia a chave com o nome da máquina
// ("fedora_<número>_<hash>" ou "<máquina> Secure Boot Module Signature key"); a antiga CA genérica é "akmods local signing CA".
// Chaves de outras máquinas/instalações (zorin, VMware, Ventoy…) não valem como prova.
function chaveLocalNaLista(txt, hostname) {
  const h = String(hostname || '').split('.')[0].replace(/[^A-Za-z0-9_-]/g, '');
  const assuntos = String(txt).replace(/\n(?=[^\s]|\s*[A-Za-z0-9=,._-]+\s*$)/g, m => m).match(/Subject:[^\n]*(?:\n(?!\s*Subject)[^\n]*)?/g) || [];
  const junto = assuntos.map(s => s.replace(/\s*\n\s*/g, '')).join('\n');
  if (/akmods local signing CA/i.test(junto)) return true;
  if (!h) return false;
  return new RegExp('CN=' + h + '_\\d{6,}_[0-9a-f]+|CN=' + h + ' Secure Boot Module Signature key', 'i').test(junto);
}

// { secureBoot, chaveCriada, chaveCadastrada, pendente, driverNvidiaInstalado, moduloNvidia }
async function estado(ctx = {}) {
  // Sem permissão para ler a pasta (EACCES) o arquivo pode existir: não conta como "não criada", senão o passo 2 ficaria bloqueado sem motivo.
  const run = ctx.run || rodarLeitura, existe = ctx.existe || (f => { try { fs.statSync(f); return true; } catch (e) { return e.code === 'EACCES'; } });
  const secureBoot = await secureBootLigado(run, ctx);
  const chaveCriada = existe(CHAVE);
  let chaveCadastrada = null, pendente = null, diag = null;
  if (chaveCriada) {
    const r = await run('mokutil', ['--test-key', CHAVE]);
    if (/already enrolled/i.test(r.saida || '')) chaveCadastrada = true;
    else if (/not enrolled/i.test(r.saida || '')) chaveCadastrada = false;
    diag = { testKey: String(r.saida || '').trim().split('\n')[0].slice(0, 160) || '(sem saída)', testKeyOk: !!r.ok };
    // Sem senha, como no FAP 1.6.2: a lista de chaves cadastradas (MokListRT) é legível por qualquer usuário.
    if (chaveCadastrada === null) {
      const l = await run('mokutil', ['--list-enrolled']);
      const txt = String(l.saida || '');
      if (chaveLocalNaLista(txt, ctx.hostname || require('os').hostname())) { chaveCadastrada = true; diag.via = 'lista'; }
      else if (/\[key \d+\]/.test(txt)) diag.lista = 'sem-chave-local';   // a lista respondeu, mas não vi uma chave de assinatura local
    }
    // Segunda prova, também sem senha: com Secure Boot ligado, um módulo de fora do kernel só carrega se estiver assinado por chave cadastrada.
    if (chaveCadastrada === null && secureBoot === true && MODULOS_FORA.some(m => existe('/sys/module/' + m))) { chaveCadastrada = true; diag.via = 'modulo'; }
    // Usuário comum sem permissão para ler a chave: usa o que o administrador verificou, se houver.
    const v = verificadoRoot || lerCache();
    if (chaveCadastrada === null && v && v.cadastrada !== null) { chaveCadastrada = v.cadastrada; diag.viaAdmin = true; }
    const p = await run('mokutil', ['--list-new']);   // pedido de cadastro aguardando a tela azul
    pendente = /\[key \d+\]/.test(p.saida || '') ? true : (p.ok || p.saida ? false : null);
  }
  const rpm = await run('rpm', ['-q', 'akmod-nvidia', 'akmod-nvidia-open', 'akmod-nvidia-580xx']);
  const driverNvidiaInstalado = /^akmod-nvidia(-open|-580xx)?-\d/m.test(rpm.saida || '');
  const mod = await run('modinfo', ['-F', 'version', 'nvidia']);
  return { secureBoot, chaveCriada, chaveCadastrada, pendente, diag, driverNvidiaInstalado, moduloNvidia: mod.ok ? mod.saida.trim() : null, moduloCarregado: existe('/sys/module/nvidia') };
}

// Argumentos do cadastro. A senha NUNCA vai em argv: entra por stdin do openssl, que gera o hash;
// o hash vai para um arquivo temporário 0600 que o mokutil lê com --hash-file.
function validarSenha(s) { return typeof s === 'string' && SENHA_OK.test(s); }

module.exports = { chaveLocalNaLista, usarCache, definirVerificacao, CHAVE, SENHA_OK, estado, secureBootLigado, validarSenha };

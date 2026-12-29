'use strict';
// Chaves MOK (Machine Owner Key): leitura, classificação, risco de remover e cópias de segurança das chaves removidas pelo FAP.
// O Easy Anti-Cheat v2 só aceita chaves "conhecidas"; qualquer outra MOK cadastrada o reprova. Aqui o FAP identifica essas
// chaves, explica o que cada uma é e o que acontece se for removida. A remoção em si roda no helper (root), nunca no servidor.
const fs = require('fs');
const path = require('path');
const { rodarLeitura } = require('./exec-seguro');

// Chaves "conhecidas" segundo a Epic (lista parcial publicada no anúncio; ela diz que vai crescer).
// "fedoraca" é o nome que a CA do Fedora usa no certificado (CN=fedoraca, OU=Fedora Secure Boot CA …).
const CHAVES_CONHECIDAS = [/Fedora Secure Boot/i, /\bfedoraca\b/i, /Microsoft/i, /Canonical/i, /Debian Secure Boot/i, /openSUSE Secure Boot/i,
  /SUSE Linux Enterprise Secure Boot/i, /Rocky Linux Secure Boot/i, /AlmaLinux Secure Boot/i, /Universal Blue/i];

// Onde o FAP guarda a cópia (certificado público, DER) de cada chave que ele removeu, para poder restaurar.
const DIR_BACKUP = process.env.FAP_MOK_DIR_TESTE && typeof process.getuid === 'function' && process.getuid() !== 0 ? process.env.FAP_MOK_DIR_TESTE : '/var/lib/fap/mok-backup';
const INDICE = 'indice.json';
const SHA1 = /^[0-9a-f]{40}$/;

const normFp = s => String(s || '').replace(/[^0-9a-fA-F]/g, '').toLowerCase();
const conhecida = (assunto, emissor) => CHAVES_CONHECIDAS.some(re => re.test(assunto || '') || re.test(emissor || ''));
const nomeDe = assunto => {
  const a = String(assunto || '');
  return ((/CN\s*=\s*([^,\n]+)/.exec(a) || /\bO\s*=\s*([^,\n]+)/.exec(a) || [, a || 'sem nome'])[1]).trim().slice(0, 80);
};

// Classe de uma chave que NÃO é conhecida. Define o texto e o risco mostrados ao usuário.
function classe(assunto, emissor) {
  const s = `${assunto || ''} ${emissor || ''}`;
  if (/akmods local signing CA|Secure Boot Module Signature key|DKMS|_\d{6,}_[0-9a-f]{6,}/i.test(s)) return 'modulos-local';
  if (/Ventoy/i.test(s)) return 'ventoy';
  if (/VMware/i.test(s)) return 'vmware';
  if (/VirtualBox/i.test(s)) return 'virtualbox';
  return 'terceiros';
}

// Lê a saída de `mokutil --list-enrolled`: [{ indice, sha1, assunto, emissor, validade, nome }]. Sem sha1 se o mokutil for antigo.
function parsearEnrolled(texto) {
  const out = [];
  const partes = String(texto || '').split(/\[key (\d+)\]/);
  for (let i = 1; i < partes.length; i += 2) {
    const bloco = partes[i + 1] || '';
    const assunto = ((/^\s*Subject:\s*(.+)$/m.exec(bloco) || [])[1] || '').trim();
    const emissor = ((/^\s*Issuer:\s*(.+)$/m.exec(bloco) || [])[1] || '').trim();
    const fp = (/SHA1 Fingerprint:\s*([0-9a-fA-F:]{40,59})/.exec(bloco) || [])[1];
    const ate = ((/Not After\s*:\s*(.+)$/m.exec(bloco) || [])[1] || '').trim();
    out.push({ indice: +partes[i], sha1: fp ? normFp(fp) : null, assunto, emissor, validade: ate || null, nome: nomeDe(assunto) });
  }
  return out;
}

// Módulos de fora do kernel que dependem de uma chave local para carregar com Secure Boot.
// `modulos`: [{ nome, assinante }] (de eac.analisarModulos). `nvidiaAkmod`: o driver NVIDIA proprietário está instalado.
function avaliarChave(c, { modulos = [], nvidiaAkmod = false } = {}) {
  const ehConhecida = conhecida(c.assunto, c.emissor);
  const cls = ehConhecida ? 'conhecida' : classe(c.assunto, c.emissor);
  const emUso = ehConhecida ? [] : modulos.filter(m => m.assinante && (m.assinante === c.nome || String(c.assunto).includes(m.assinante))).map(m => m.nome);
  const nvidia = !ehConhecida && cls === 'modulos-local' && (nvidiaAkmod || emUso.some(n => /^nvidia/.test(n)));
  let perigo = 'nenhum';
  if (!ehConhecida) perigo = (emUso.length || nvidia) ? 'alto' : (['modulos-local', 'vmware', 'virtualbox'].includes(cls) ? 'medio' : 'baixo');
  return { ...c, classe: cls, conhecida: ehConhecida, emUso, nvidia, perigo, removivel: !ehConhecida && !!c.sha1 };
}

// ---- cópias de segurança (índice + certificados), leitura tolerante: o servidor comum só lê ----
function lerBackups(dir = DIR_BACKUP, ler = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } }) {
  try {
    const j = JSON.parse(ler(path.join(dir, INDICE)) || 'null');
    return j && Array.isArray(j.chaves) ? j.chaves.filter(x => x && SHA1.test(x.sha1) && ['remocao-pedida', 'restauracao-pedida'].includes(x.estado)) : [];
  } catch { return []; }
}
// Situação de cada cópia em relação às chaves cadastradas agora.
function situacaoBackups(backups, enrolled) {
  const ativas = new Set((enrolled || []).map(c => c.sha1).filter(Boolean));
  return backups.map(b => {
    const ativa = ativas.has(b.sha1);
    const st = b.estado === 'remocao-pedida' ? (ativa ? 'aguardando-remocao' : 'removida') : (ativa ? 'restaurada' : 'aguardando-restauracao');
    return { sha1: b.sha1, nome: b.nome, assunto: b.assunto, emissor: b.emissor, classe: b.classe, quando: b.quando || null, status: st };
  }).filter(b => b.status !== 'restaurada');
}

// Estado completo para a tela: chaves cadastradas (com risco) e cópias do FAP.
async function estado(opc = {}) {
  const run = opc.run || rodarLeitura;
  const r = await run('mokutil', ['--list-enrolled']);
  const lido = !!r.ok || /\[key \d+\]/.test(r.saida || '') || /is empty/i.test(r.saida || '');
  const enrolled = lido ? parsearEnrolled(r.saida) : [];
  const chaves = enrolled.map(c => avaliarChave(c, { modulos: opc.modulos || [], nvidiaAkmod: !!opc.nvidiaAkmod }));
  const backups = situacaoBackups(lerBackups(opc.dir, opc.ler), enrolled);
  return { lido, vazio: lido && !enrolled.length, chaves,
    semImpressao: chaves.some(c => !c.sha1), backups, nvidiaAkmod: !!opc.nvidiaAkmod };
}

module.exports = { CHAVES_CONHECIDAS, DIR_BACKUP, INDICE, SHA1, normFp, conhecida, classe, nomeDe, parsearEnrolled, avaliarChave, lerBackups, situacaoBackups, estado };

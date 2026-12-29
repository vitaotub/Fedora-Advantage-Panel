'use strict';
// Operações PRIVILEGIADAS sobre chaves MOK. Só o helper (root, via pkexec) chama isto.
// Regras de segurança:
//  - o navegador só envia impressões digitais SHA1 de chaves; a lista real é relida aqui, como root, a cada pedido;
//  - chave "conhecida" (Fedora, Microsoft…) NUNCA é removida; `mokutil --reset` NUNCA é usado;
//  - antes de pedir a remoção, o certificado (público) é guardado em /var/lib/fap/mok-backup para a restauração;
//  - a remoção/cadastro de MOK só se conclui na tela azul do firmware, com a senha provisória, depois de reiniciar.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const mok = require('./mok');

const exec0 = (bin, args, opc = {}) => execFileSync(bin, args, { stdio: 'pipe', timeout: 60000, ...opc }).toString();
const SENHA_OK = /^[A-Za-z0-9]{8,16}$/;

function validarFps(fps) {
  if (!Array.isArray(fps) || !fps.length || fps.length > 50) throw new Error('Nenhuma chave selecionada');
  const out = [...new Set(fps.map(mok.normFp))];
  if (out.some(f => !mok.SHA1.test(f))) throw new Error('Impressão digital inválida');
  return out;
}

// Exporta todas as MOKs para uma pasta temporária e lê cada certificado. [{ sha1, assunto, emissor, arquivo }]
function exportarMoks(exec, tmp) {
  exec('mokutil', ['--export'], { cwd: tmp });
  const out = [];
  for (const f of fs.readdirSync(tmp).filter(x => /\.der$/i.test(x)).sort()) {
    const arq = path.join(tmp, f);
    const t = exec('openssl', ['x509', '-in', arq, '-inform', 'DER', '-noout', '-subject', '-issuer', '-fingerprint', '-sha1']);
    const fp = (/Fingerprint=([0-9A-Fa-f:]+)/.exec(t) || [])[1];
    if (!fp) continue;
    out.push({ sha1: mok.normFp(fp), assunto: ((/^subject=\s*(.+)$/m.exec(t) || [])[1] || '').trim(), emissor: ((/^issuer=\s*(.+)$/m.exec(t) || [])[1] || '').trim(), arquivo: arq });
  }
  return out;
}

function hashSenha(exec, senha, dir) {
  if (!SENHA_OK.test(String(senha || ''))) throw new Error('Senha provisória inválida (8 a 16 letras e números)');
  const hash = exec('openssl', ['passwd', '-6', '-stdin'], { input: senha + '\n' }).trim();   // a senha entra só por stdin
  const arq = path.join(dir, 'hash'); fs.writeFileSync(arq, hash + '\n', { mode: 0o600 });
  return arq;
}

// ---- índice das cópias (escrita atômica) ----
function lerIndice(dirBackup) {
  try { const j = JSON.parse(fs.readFileSync(path.join(dirBackup, mok.INDICE), 'utf8')); return Array.isArray(j.chaves) ? j.chaves : []; } catch { return []; }
}
function gravarIndice(dirBackup, chaves) {
  fs.mkdirSync(dirBackup, { recursive: true, mode: 0o755 });
  const tmp = path.join(dirBackup, mok.INDICE + '.tmp');
  fs.writeFileSync(tmp, JSON.stringify({ versao: 1, chaves }, null, 1) + '\n', { mode: 0o644 });
  fs.renameSync(tmp, path.join(dirBackup, mok.INDICE));
}

// Pede a REMOÇÃO das chaves escolhidas. Devolve [{ sha1, nome, classe }] das chaves enfileiradas.
function removerChaves({ fps, senha, exec = exec0, dirBackup = mok.DIR_BACKUP, agora = () => Date.now() }) {
  fps = validarFps(fps);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-mok-')); fs.chmodSync(tmp, 0o700);
  const indiceAntes = lerIndice(dirBackup);
  const copiados = [];
  try {
    const todas = exportarMoks(exec, tmp);
    const alvo = fps.map(fp => {
      const c = todas.find(x => x.sha1 === fp);
      if (!c) throw new Error('Uma das chaves não está mais cadastrada. Atualize a tela e escolha de novo.');
      if (mok.conhecida(c.assunto, c.emissor)) throw new Error('Recusado: esta é uma chave conhecida (Fedora, Microsoft…) e o FAP nunca a remove.');
      return c;
    });
    const hash = hashSenha(exec, senha, tmp);
    // 1) cópia de segurança do certificado ANTES de qualquer pedido
    fs.mkdirSync(dirBackup, { recursive: true, mode: 0o755 });
    const novos = alvo.map(c => {
      const dest = path.join(dirBackup, c.sha1 + '.der'); fs.copyFileSync(c.arquivo, dest); fs.chmodSync(dest, 0o644); copiados.push(dest);
      return { sha1: c.sha1, nome: mok.nomeDe(c.assunto), assunto: c.assunto, emissor: c.emissor, classe: mok.classe(c.assunto, c.emissor), estado: 'remocao-pedida', quando: agora() };
    });
    gravarIndice(dirBackup, [...indiceAntes.filter(x => !fps.includes(x.sha1)), ...novos]);
    // 2) pedido de remoção (fica na fila do firmware até a confirmação na tela azul)
    try { exec('mokutil', ['--delete', ...alvo.map(c => c.arquivo), '--hash-file', hash]); }
    catch (e) { for (const d of copiados) { try { fs.rmSync(d, { force: true }); } catch { /* ignora */ } } gravarIndice(dirBackup, indiceAntes); throw e; }
    return novos.map(n => ({ sha1: n.sha1, nome: n.nome, classe: n.classe }));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// Pede a RESTAURAÇÃO de chaves removidas pelo FAP (cadastro de novo, com nova senha provisória).
// Se a remoção ainda não foi confirmada (a chave continua cadastrada), basta cancelar o pedido de remoção.
function restaurarChaves({ fps, senha, exec = exec0, dirBackup = mok.DIR_BACKUP }) {
  fps = validarFps(fps);
  const indice = lerIndice(dirBackup);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-mok-')); fs.chmodSync(tmp, 0o700);
  try {
    const ativas = new Set(exportarMoks(exec, tmp).map(c => c.sha1));
    const pedidos = [], cancelar = [];
    for (const fp of fps) {
      const e = indice.find(x => x.sha1 === fp);
      if (!e) throw new Error('Esta chave não foi removida pelo FAP: não há cópia para restaurar.');
      const der = path.join(dirBackup, fp + '.der');
      const t = exec('openssl', ['x509', '-in', der, '-inform', 'DER', '-noout', '-fingerprint', '-sha1']);
      if (mok.normFp((/Fingerprint=([0-9A-Fa-f:]+)/.exec(t) || [])[1]) !== fp) throw new Error('A cópia guardada desta chave está danificada.');
      (ativas.has(fp) ? cancelar : pedidos).push({ fp, der, e });
    }
    if (cancelar.length) exec('mokutil', ['--revoke-delete']);   // cancela os pedidos de remoção ainda não confirmados
    if (pedidos.length) exec('mokutil', ['--import', ...pedidos.map(p => p.der), '--hash-file', hashSenha(exec, senha, tmp)]);
    const novos = indice.map(x => fps.includes(x.sha1) ? { ...x, estado: 'restauracao-pedida' } : x);
    gravarIndice(dirBackup, novos);
    return { restauradas: fps.length, canceladas: cancelar.length, cadastro: pedidos.length };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// Cancela pedidos de remoção/cadastro que ainda aguardam o reinício.
function cancelarPedidos({ exec = exec0, dirBackup = mok.DIR_BACKUP }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-mok-')); fs.chmodSync(tmp, 0o700);
  try {
    const ativas = new Set(exportarMoks(exec, tmp).map(c => c.sha1));
    for (const cmd of ['--revoke-delete', '--revoke-import']) { try { exec('mokutil', [cmd]); } catch { /* não havia pedido deste tipo */ } }
    // O que estava "aguardando remoção" volta a ser só uma chave cadastrada: sai do índice. O que estava "aguardando restauração" volta a ser "removida".
    const indice = lerIndice(dirBackup)
      .filter(x => !(x.estado === 'remocao-pedida' && ativas.has(x.sha1)) && !(x.estado === 'restauracao-pedida' && ativas.has(x.sha1)))
      .map(x => x.estado === 'restauracao-pedida' && !ativas.has(x.sha1) ? { ...x, estado: 'remocao-pedida' } : x);
    gravarIndice(dirBackup, indice);
    return { restantes: indice.length };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

module.exports = { exportarMoks, removerChaves, restaurarChaves, cancelarPedidos, lerIndice, validarFps, SENHA_OK };

'use strict';
// Remoção do FAP do sistema. Lista FIXA de caminhos: nada vem do navegador.
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');

const TAMANHOS = [16, 24, 32, 48, 64, 128, 256, 512];
function caminhosSistema(prefixo = '') {
  return [
    '/usr/lib/fap', '/usr/bin/fap', '/usr/libexec/fap-helper',
    '/usr/share/polkit-1/actions/org.fap.helper.policy', '/usr/share/applications/fap.desktop',
    '/usr/share/icons/hicolor/scalable/apps/fap.svg',
    ...TAMANHOS.map(s => `/usr/share/icons/hicolor/${s}x${s}/apps/fap.png`),
  ].map(c => prefixo + c);
}
// Roda como root dentro do helper. Devolve o que existia e foi removido.
function removerSistema(prefixo = '', opc = {}) {
  const rm = opc.rm || (c => fs.rmSync(c, { recursive: true, force: true }));
  const removidos = [];
  for (const c of caminhosSistema(prefixo)) { if (fs.existsSync(c)) { rm(c); removidos.push(c); } }
  if (!prefixo && !opc.semCache) {   // atualiza os caches do menu e dos ícones (se existirem)
    for (const [bin, args] of [['gtk-update-icon-cache', ['-q', '-t', '/usr/share/icons/hicolor']], ['update-desktop-database', ['-q', '/usr/share/applications']]]) {
      try { execFileSync(bin, args, { stdio: 'ignore', timeout: 20000 }); } catch { /* opcional */ }
    }
  }
  return removidos;
}
// Chama o helper por pkexec (uma senha) com um pedido JSON. Resolve { ok, autorizacao, mensagem }.
function chamarHelper(pedido, helper = '/usr/libexec/fap-helper') {
  return new Promise(resolve => {
    const p = spawn('pkexec', [helper], { stdio: ['pipe', 'pipe', 'pipe'] });
    let fim = false, saida = '', msg = '';
    p.stdin.end(JSON.stringify(pedido) + '\n');
    p.stdout.on('data', d => { saida += d; if (/"ev":"fim"/.test(saida)) fim = true; const m = /"ev":"erro","mensagem":"([^"]*)"/.exec(saida); if (m) msg = m[1]; });
    p.on('error', e => resolve({ ok: false, mensagem: 'pkexec indisponível: ' + e.message }));
    p.on('close', c => {
      let dados = null;   // linha {"ev":"mok",...} enviada pelo helper (verificação da chave)
      for (const l of saida.split('\n')) { try { const x = JSON.parse(l); if (x.ev === 'mok' || x.ev === 'eac' || x.ev === 'mok-pedido') dados = x; } catch { /* outra linha */ } }
      resolve(fim && c === 0 ? { ok: true, dados } : { ok: false, autorizacao: c === 126 || c === 127, mensagem: msg || 'Código ' + c });
    });
  });
}
const desinstalarViaHelper = helper => chamarHelper({ acao: 'desinstalar-fap' }, helper);
module.exports = { caminhosSistema, removerSistema, desinstalarViaHelper, chamarHelper };

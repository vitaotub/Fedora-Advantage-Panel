'use strict';
// Atualização do FAP pelo GitHub (releases com tag v2.x.x). Nada aqui roda sem o clique da pessoa.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const REPO = 'vitaotub/Fedora-Advantage-Panel';
const API = `https://api.github.com/repos/${REPO}/releases?per_page=30`;
const TAG_OK = /^v2\.\d{1,4}\.\d{1,4}$/;      // só a série 2; a série 1 (v1.x) nunca é oferecida

const partes = v => String(v).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
function comparar(a, b) {   // -1, 0, 1
  const x = partes(a), y = partes(b);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0) ? -1 : 1; }
  return 0;
}
// Escolhe a maior versão 2.x publicada (ignora rascunhos, pré-lançamentos e tags que não são v2.x.x).
function escolherUltima(releases) {
  const ok = (Array.isArray(releases) ? releases : []).filter(r => r && !r.draft && !r.prerelease && TAG_OK.test(r.tag_name || ''));
  ok.sort((a, b) => comparar(b.tag_name, a.tag_name));
  const r = ok[0];
  return r ? { tag: r.tag_name, versao: r.tag_name.slice(1), notas: String(r.body || '').slice(0, 4000), url: String(r.html_url || '') } : null;
}
// `buscar` é injetável nos testes. Devolve { atual, ultima, disponivel } ou { atual, erro }.
async function verificar(atual, buscar = fetchJson) {
  try {
    const ultima = escolherUltima(await buscar(process.env.FAP_UPDATE_API || API));
    return { atual, ultima, disponivel: !!ultima && comparar(ultima.versao, atual) > 0 };
  } catch (e) { return { atual, erro: String(e.message || e).slice(0, 200) }; }
}
async function fetchJson(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { 'user-agent': 'fap-update-check', accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error('GitHub respondeu ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

// Roda como root dentro do helper. Baixa o código da TAG, confere os arquivos e roda o instalador dele.
function instalarTag(tag, opc = {}) {
  if (!TAG_OK.test(tag || '')) throw new Error('Versão inválida');
  const exec = opc.exec || execFileSync;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-upd-'));
  try {
    const arq = path.join(dir, 'fap.tar.gz'), src = path.join(dir, 'src');
    fs.mkdirSync(src, { mode: 0o700 });
    exec('curl', ['-fsSL', '--max-time', '300', '-o', arq, `https://github.com/${REPO}/archive/refs/tags/${tag}.tar.gz`], { stdio: 'ignore' });
    exec('tar', ['-xzf', arq, '-C', src, '--strip-components=1'], { stdio: 'ignore' });
    for (const f of ['server.js', 'install.sh', 'manifesto/itens.json']) if (!fs.existsSync(path.join(src, f))) throw new Error('Pacote da versão incompleto: falta ' + f);
    exec('bash', [path.join(src, 'install.sh'), '--update'], { stdio: 'ignore', timeout: 900000, env: { ...process.env, FAP_VIA_HELPER: '1', FAP_IGNORAR_SERIE1: '1' } });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

module.exports = { REPO, API, TAG_OK, comparar, escolherUltima, verificar, instalarTag };

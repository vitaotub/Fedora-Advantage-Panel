'use strict';
// Torna a entrada "Fedora-EAC" a entrada de boot padrão e desfaz isso depois. Roda DENTRO do helper (root), sem receber nada do navegador.
// O kernel da entrada padrão anterior (caminho do vmlinuz) fica guardado em /var/lib/fap/eac-padrao-anterior.json para o desfazer.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const TITULO = 'Fedora-EAC';
const ARQUIVO = '/var/lib/fap/eac-padrao-anterior.json';
const KERNEL_OK = /^\/boot\/vmlinuz-[0-9A-Za-z._+-]{1,80}$/;

const rodarPadrao = argv => { const r = spawnSync(argv[0], argv.slice(1), { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C.UTF-8' } }); return { ok: r.status === 0, saida: (r.stdout || '') + (r.stderr || '') }; };

// Saída de `grubby --info=ALL`: blocos que começam em "index=N", com kernel="…" e title="…".
function entradas(texto) {
  return String(texto || '').split(/^(?=index=)/m).map(b => {
    const idx = /^index=(\d{1,4})\s*$/m.exec(b), k = /^kernel="?([^"\n]+)"?\s*$/m.exec(b), ti = /^title="?([^"\n]*)"?\s*$/m.exec(b);
    return idx ? { index: Number(idx[1]), kernel: k ? k[1].trim() : null, titulo: ti ? ti[1].trim() : null } : null;
  }).filter(Boolean);
}

function definir({ run = rodarPadrao, arquivo = ARQUIVO, gravar = (c, v) => { fs.mkdirSync(path.dirname(c), { recursive: true }); fs.writeFileSync(c, v, { mode: 0o644 }); }, existe = fs.existsSync } = {}) {
  const info = run(['grubby', '--info=ALL']);
  if (!info.ok) return { ok: false, motivo: 'grubby-info' };
  const eac = entradas(info.saida).find(e => e.titulo === TITULO);
  if (!eac) return { ok: false, motivo: 'sem-entrada' };
  if (!existe(arquivo)) {            // guarda só a primeira vez: rodar de novo não pode perder o padrão original
    const atual = run(['grubby', '--default-kernel']);
    const caminho = atual.ok ? atual.saida.trim().split('\n').pop().trim() : '';
    if (KERNEL_OK.test(caminho)) gravar(arquivo, JSON.stringify({ kernel: caminho, quando: Date.now() }));
    else gravar(arquivo, JSON.stringify({ kernel: null, quando: Date.now() }));
  }
  const r = run(['grubby', '--set-default-index=' + eac.index]);
  return { ok: r.ok, motivo: r.ok ? null : 'grubby-set-default', index: eac.index };
}

function restaurar({ run = rodarPadrao, arquivo = ARQUIVO, ler = f => fs.readFileSync(f, 'utf8'), remover = f => fs.rmSync(f, { force: true }), existe = fs.existsSync } = {}) {
  if (!existe(arquivo)) return { ok: true, nada: true };
  let kernel = null; try { kernel = JSON.parse(ler(arquivo)).kernel; } catch { /* arquivo ilegível: só limpa */ }
  let resultado = { ok: true, nada: true };
  if (kernel && KERNEL_OK.test(kernel)) {
    const info = run(['grubby', '--info=ALL']);
    const alvo = info.ok ? entradas(info.saida).find(e => e.kernel === kernel && e.titulo !== TITULO) : null;   // funciona com ou sem a Fedora-EAC ainda no menu
    if (alvo) { const r = run(['grubby', '--set-default-index=' + alvo.index]); resultado = { ok: r.ok, motivo: r.ok ? null : 'grubby-set-default', index: alvo.index }; }
  }
  remover(arquivo);
  return resultado;
}

module.exports = { definir, restaurar, entradas, ARQUIVO, TITULO };

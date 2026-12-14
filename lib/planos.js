'use strict';
// Planos: perfis, importar/exportar (JSON e .sh) e planos salvos.
const fs = require('fs');
const os = require('os');
const path = require('path');

const FORMATO = 'fap-plano';

function carregarPerfis(f = path.join(__dirname, '..', 'manifesto', 'perfis.json')) { return JSON.parse(fs.readFileSync(f, 'utf8')); }

// Resolve um perfil para ids, incluindo os drivers da(s) GPU(s) detectada(s).
function resolverPerfil(perfis, id, hw) {
  const p = perfis.perfis.find(x => x.id === id);
  if (!p) { const e = new Error('Perfil desconhecido'); e.codigo = 'ITEM_DESCONHECIDO'; throw e; }
  const ids = [...p.itens];
  for (const g of (hw && hw.gpus) || []) for (const x of (p.porGpu && p.porGpu[g]) || []) if (!ids.includes(x)) ids.push(x);
  for (const tag of (hw && hw.tags) || []) for (const x of (p.porHw && p.porHw[tag]) || []) if (!ids.includes(x)) ids.push(x);
  return ids;
}

// "Seu Fedora hoje": o básico (repositórios, codecs, idioma, navegador, player) mais o driver aberto da GPU detectada.
// itens: cada um com feito true/false/null (null = o FAP não consegue verificar).
function essencial(perfis, hw, inst) {
  const ids = [...perfis.essencial];
  for (const g of (hw && hw.gpus) || []) for (const x of (perfis.essencialPorGpu && perfis.essencialPorGpu[g]) || []) if (!ids.includes(x)) ids.push(x);
  const itens = ids.map(id => ({ id, feito: inst[id] === undefined ? null : inst[id] }));
  return { total: itens.length, feitos: itens.filter(i => i.feito === true).length, faltam: itens.filter(i => i.feito === false).map(i => i.id), itens };
}

function slug(s) {
  return String(s || 'plano').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'plano';
}
function limparNome(s) { return String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60) || 'Meu plano'; }

// Validação estrita de um plano importado (JSON vindo de arquivo, portanto não confiável).
function validarPlano(obj, m) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw erro('Plano inválido');
  if (obj.formato !== FORMATO || obj.versao !== 1) throw erro('Formato de plano desconhecido');
  if (!Array.isArray(obj.itens) || !obj.itens.length || obj.itens.length > 200) throw erro('Lista de itens inválida');
  const ids = [];
  for (const id of obj.itens) {
    if (typeof id !== 'string' || !m.mapa.has(id)) throw erro('Item desconhecido: ' + String(id).slice(0, 40), 'ITEM_DESCONHECIDO');
    if (m.mapa.get(id).tipo === 'consulta') throw erro('Item não executável: ' + id, 'NAO_EXECUTAVEL');
    if (!ids.includes(id)) ids.push(id);
  }
  const params = {};
  if (obj.params && typeof obj.params === 'object') for (const k of Object.keys(require('./receitas').PARAMETROS)) if (obj.params[k] !== undefined) params[k] = obj.params[k];
  return { formato: FORMATO, versao: 1, nome: limparNome(obj.nome), itens: ids, params };
}
function erro(msg, codigo) { const e = new Error(msg); e.codigo = codigo || 'PLANO_INVALIDO'; return e; }

function exportarJson(nome, ids, params = {}) {
  return JSON.stringify({ formato: FORMATO, versao: 1, nome: limparNome(nome), itens: ids, params }, null, 2) + '\n';
}

// ---- .sh legível: o mesmo plano como comandos que o usuário pode rodar à mão ----
const q = s => (/^[A-Za-z0-9_@%+=:,.\/-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
function paraShell(passo) {
  switch (passo.tipo) {
    case 'argv': {
      if (passo.argv[0] === 'bash' && passo.argv[1] === '-euo') return `${passo.como === 'root' ? 'sudo ' : ''}bash ${passo.argv.slice(1, 4).join(' ')} ${q(passo.argv[4])}`;
      return (passo.como === 'root' ? 'sudo ' : '') + passo.argv.map(q).join(' ') + (passo.tolerante ? ' || true' : '');
    }
    case 'escrever': return `printf '%s' ${q(passo.conteudo)} | sudo tee ${q(passo.caminho)} >/dev/null`;
    case 'remover': return `sudo rm -f ${q(passo.caminho)}`;
    case 'escrever-usuario': return `mkdir -p "$(dirname "$HOME/${passo.caminho}")" && printf '%s' ${q(passo.conteudo)} > "$HOME/${passo.caminho}"`;
    case 'remover-usuario': return `rm -f "$HOME/${passo.caminho}"`;
    default: throw new Error('passo desconhecido');
  }
}
function exportarSh(nome, plano, opc = {}) {
  const L = ['#!/usr/bin/env bash', `# FAP — ${limparNome(nome).replace(/\n/g, ' ')}`, `# Ação: ${plano.acao}. Gerado pelo FAP; revise antes de executar.`, 'set -euo pipefail', ''];
  for (const f of plano.fases) {
    L.push(`# --- ${f.id}${f.reinicio ? ' (pede reinício)' : ''}`);
    for (const p of f.passos) L.push(paraShell(p));
    L.push('');
  }
  if (plano.pedeReinicio) L.push('echo "Reinicie o computador para concluir."');
  return L.join('\n') + '\n';
}

// ---- arquivos ----
function dirDownloads(env = process.env) {
  const d = env.XDG_DOWNLOAD_DIR; if (d && path.isAbsolute(d)) return d;
  return path.join(os.homedir(), 'Downloads');
}
// Nunca sobrescreve: flag 'wx' e sufixo numérico.
function salvarArquivo(dir, base, ext, conteudo) {
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < 100; i++) {
    const nome = `${base}${i ? '-' + i : ''}.${ext}`, alvo = path.join(dir, nome);
    try { fs.writeFileSync(alvo, conteudo, { flag: 'wx', mode: 0o644 }); return alvo; }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  throw erro('Não foi possível escolher um nome de arquivo livre');
}

// ---- planos salvos (no estado do servidor) ----
function listarSalvos(dir) {
  try { return fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => { try { const o = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); return { id: f.slice(0, -5), nome: o.nome, itens: o.itens.length }; } catch { return null; } }).filter(Boolean); }
  catch { return []; }
}
function gravarSalvo(dir, plano) {
  fs.mkdirSync(dir, { recursive: true });
  const base = slug(plano.nome); let id = base;
  for (let i = 1; fs.existsSync(path.join(dir, id + '.json')) && i < 100; i++) id = base + '-' + i;
  fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(plano));
  return id;
}
function lerSalvo(dir, id) {
  if (!/^[a-z0-9-]{1,50}$/.test(id)) throw erro('Plano inválido');
  try { return JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8')); } catch { throw erro('Plano não encontrado', 'NAO_ENCONTRADO'); }
}
function apagarSalvo(dir, id) { if (!/^[a-z0-9-]{1,50}$/.test(id)) throw erro('Plano inválido'); fs.rmSync(path.join(dir, id + '.json'), { force: true }); }

module.exports = { essencial, carregarPerfis, resolverPerfil, validarPlano, exportarJson, exportarSh, paraShell, dirDownloads, salvarArquivo,
  listarSalvos, gravarSalvo, lerSalvo, apagarSalvo, slug, limparNome, FORMATO };

'use strict';
// Carrega, valida e resolve o manifesto (única fonte de verdade).
const fs = require('fs');
const path = require('path');
const { resolverReceita } = require('./receitas');

const SESSOES = ['primeiros-passos', 'codecs', 'secureboot', 'eac', 'video', 'notebooks', 'dispositivos', 'desempenho', 'casa-escritorio', 'aplicativos', 'jogos', 'diagnostico', 'sobre'];
const GRUPOS = ['base', 'hardware', 'secureboot', 'aplicativos', 'jogos', 'ajustes', 'diagnostico', 'sobre'];
const ID_OK = /^[a-z0-9][a-z0-9-]{0,63}$/;

function carregar(arquivo) {
  const f = arquivo || path.join(__dirname, '..', 'manifesto', 'itens.json');
  const dados = JSON.parse(fs.readFileSync(f, 'utf8'));
  const mapa = new Map();
  for (const it of dados.itens) mapa.set(it.id, it);
  return { itens: dados.itens, mapa };
}

// Validação estrutural: roda nos testes e na inicialização do servidor.
function validar(m, ctx = { fedora: '43', usuario: 'teste', eac: { kernel: '6.17.1-300.fc43.x86_64', lsm: 'lockdown,capability,yama,selinux', cpu: 'amd' }, ram: 16 * 2 ** 30, secureBoot: true, chaveCadastrada: true, params: { avisoDias: 15, conexoes: 8, kernel: '6.1.2-300.fc43.x86_64', lichiiBuild: 'standard', edenBuild: 'amd64-pgo' } }) {
  const erros = [];
  for (const it of m.itens) {
    if (!ID_OK.test(it.id)) erros.push(`${it.id}: id inválido`);
    if (!GRUPOS.includes(it.grupo)) erros.push(`${it.id}: grupo inválido`);
    if (!SESSOES.includes(it.sessao)) erros.push(`${it.id}: sessão inválida`);
    for (const r of [...it.requer, ...it.conflita]) if (!m.mapa.has(r)) erros.push(`${it.id}: referência inexistente ${r}`);
    if (it.tipo !== 'consulta' && !it.aplicar.length) erros.push(`${it.id}: sem passos de aplicar`);
    for (const lado of ['aplicar', 'desfazer']) {
      if (!it[lado]) continue;
      // itens com menu de compilação: cada opção precisa gerar uma receita válida
      for (const v of (it.opcoes ? it.opcoes.valores : [null])) {
        try { resolverReceita(it[lado], v ? { ...ctx, params: { ...ctx.params, [it.opcoes.param]: v } } : ctx); } catch (e) { erros.push(`${it.id}.${lado}${v ? '[' + v + ']' : ''}: ${e.message}`); }
      }
    }
  }
  // dependências sem ciclo
  const estado = new Map();
  const visita = id => {
    if (estado.get(id) === 2) return;
    if (estado.get(id) === 1) { erros.push('ciclo de dependência em ' + id); return; }
    estado.set(id, 1);
    for (const r of m.mapa.get(id).requer) visita(r);
    estado.set(id, 2);
  };
  for (const it of m.itens) visita(it.id);
  return erros;
}

// Expande os ids pedidos com as dependências, em ordem de execução.
// Retorna { ordem:[ids], adicionados:[{id, porque}], conflitos:[[a,b]] }
function resolverPlano(m, ids) {
  const ordem = [], visto = new Set(), adicionados = [];
  const pedidos = new Set(ids);
  const visita = (id, porque) => {
    if (visto.has(id)) return;
    const it = m.mapa.get(id);
    if (!it) { const e = new Error('Item desconhecido: ' + id); e.codigo = 'ITEM_DESCONHECIDO'; throw e; }
    visto.add(id);
    for (const r of it.requer) visita(r, id);
    ordem.push(id);
    if (!pedidos.has(id)) adicionados.push({ id, porque });
  };
  for (const id of ids) visita(id, null);
  const conflitos = [];
  // Conflito declarado em UM dos lados já vale: normaliza o par e remove duplicatas.
  for (const id of ordem) for (const c of m.mapa.get(id).conflita) if (visto.has(c)) {
    const par = id < c ? [id, c] : [c, id];
    if (!conflitos.some(x => x[0] === par[0] && x[1] === par[1])) conflitos.push(par);
  }
  return { ordem, adicionados, conflitos };
}

module.exports = { carregar, validar, resolverPlano, GRUPOS, SESSOES };

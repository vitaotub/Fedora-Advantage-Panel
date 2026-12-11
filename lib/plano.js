'use strict';
// Planejamento: transforma ids + ação em uma lista de passos concretos.
// Usado pela prévia (servidor) e pela execução (helper) — mesma lógica.
const { resolverPlano } = require('./manifesto');
const { resolverReceita, texto } = require('./receitas');

function erroPlano(msg, codigo) { const e = new Error(msg); e.codigo = codigo || 'PLANO_INVALIDO'; return e; }

// acao: 'aplicar' | 'desfazer'. ctx: { fedora, usuario, atomic, params:{conexoes,kernel} }
function planejar(m, ids, acao, ctx) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 200) throw erroPlano('Lista de ids inválida');
  if (!['aplicar', 'desfazer'].includes(acao)) throw erroPlano('Ação inválida');
  ids = [...new Set(ids)];
  for (const id of ids) if (typeof id !== 'string' || !m.mapa.has(id)) throw erroPlano('Item desconhecido: ' + String(id).slice(0, 40), 'ITEM_DESCONHECIDO');

  let ordem, adicionados = [], conflitos = [];
  if (acao === 'aplicar') {
    ({ ordem, adicionados, conflitos } = resolverPlano(m, ids));
    // Dependência que o computador JÁ tem (confirmada pela detecção) não roda de novo: só vale para o que foi adicionado, nunca para o que a pessoa pediu.
    if (Array.isArray(ctx.semDep) && ctx.semDep.length) {
      const pular = new Set(adicionados.filter(a => ctx.semDep.includes(a.id)).map(a => a.id));
      ordem = ordem.filter(id => !pular.has(id)); adicionados = adicionados.filter(a => !pular.has(a.id));
    }
  }
  else {
    // Desfazer: quem depende de outro item selecionado sai primeiro (ex.: tradutor VA-API antes do driver); fora isso, ordem inversa da seleção.
    const resto = ids.slice().reverse(), emitido = new Set(); ordem = [];
    const dependentes = id => resto.filter(o => o !== id && (m.mapa.get(o).requer || []).includes(id));
    const sai = id => { if (emitido.has(id)) return; emitido.add(id); for (const d of dependentes(id)) sai(d); ordem.push(id); };
    for (const id of resto) sai(id);
  }

  const fases = [], bloqueios = [], avisos = new Set();
  for (const id of ordem) {
    const it = m.mapa.get(id);
    if (it.tipo === 'consulta') throw erroPlano(`${id} é uma consulta, não executa`, 'NAO_EXECUTAVEL');
    const passosDecl = it[acao];
    if (!passosDecl) { bloqueios.push({ id, motivo: 'sem-desfazer' }); continue; }
    if (ctx.atomic && it.atomic === 'bloqueia') { bloqueios.push({ id, motivo: 'atomic' }); continue; }
    for (const p of it.parametros || []) if (JSON.stringify(passosDecl).includes('{{' + p + '}}') && (!ctx.params || ctx.params[p] === undefined)) throw erroPlano(`${id}: parâmetro ${p} obrigatório`);
    let passos;
    try { passos = resolverReceita(passosDecl, ctx); }
    catch (e) { if (e.motivo) { bloqueios.push({ id, motivo: e.motivo }); continue; } throw e; }
    fases.push({ id, risco: it.risco, perigoso: it.perigoso, reinicio: it.reinicio, reinicioAuto: it.reinicioAuto || 0, guarda: it.guarda || null, passos });
    for (const a of it.avisos) avisos.add(a);
  }
  return { acao, fases, adicionados, conflitos, bloqueios, avisos: [...avisos],
    pedeReinicio: fases.some(f => f.reinicio && acao === 'aplicar'),
    precisaRoot: fases.some(f => f.passos.some(p => p.como === 'root')) };
}

function descrever(plano) {
  return plano.fases.map(f => ({ id: f.id, risco: f.risco, perigoso: f.perigoso, reinicio: f.reinicio,
    comandos: f.passos.map(texto) }));
}

module.exports = { planejar, descrever };

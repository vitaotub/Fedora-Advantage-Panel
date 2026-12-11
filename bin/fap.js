#!/usr/bin/env node
'use strict';
// CLI: fap aplicar|desfazer|previa plano.json   ·   fap estado   ·   fap perfis
const fs = require('fs');
const path = require('path');
const { carregar } = require('../lib/manifesto');
const { planejar, descrever } = require('../lib/plano');
const { rodarPlano } = require('../lib/executor');
const { validarPlano, exportarSh, carregarPerfis, resolverPerfil } = require('../lib/planos');
const { ambiente } = require('../lib/consultas');
const { versaoFedora } = require('../lib/receitas');
const { contextoEac } = require('../lib/eac');
const { detectarHardware } = require('../lib/hardware');

const uso = `FAP — uso:
  fap previa  <plano.json|perfil>     mostra o que seria feito
  fap aplicar <plano.json|perfil> [--sim] [--pular-falhas]
  fap desfazer <plano.json> [--sim]
  fap exportar-sh <plano.json|perfil> mostra o plano como script
  fap perfis                           lista os perfis
  fap estado                           mostra o ambiente detectado`;

(async () => {
  const [cmd, alvo, ...flags] = process.argv.slice(2);
  const m = carregar();
  if (cmd === 'perfis') { for (const p of carregarPerfis().perfis) console.log(p.id); return; }
  if (cmd === 'estado') { console.log(JSON.stringify(await ambiente(), null, 2)); return; }
  if (!['previa', 'aplicar', 'desfazer', 'exportar-sh'].includes(cmd) || !alvo) { console.log(uso); process.exit(cmd ? 2 : 0); }

  let ids, params = {};
  const perfis = carregarPerfis();
  if (perfis.perfis.some(p => p.id === alvo)) ids = resolverPerfil(perfis, alvo, await detectarHardware());
  else {
    const arq = path.resolve(alvo);
    let obj; try { obj = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { console.error('Não foi possível ler o plano: ' + e.message); process.exit(2); }
    const v = validarPlano(obj, m); ids = v.itens; params = v.params;
  }
  const amb = await ambiente();
  const ctx = { fedora: versaoFedora(), usuario: amb.usuario, atomic: amb.atomic, params, eac: contextoEac(), ram: require('../lib/sistema').ramBytes(), ...(await (async () => { const e = await require('../lib/secureboot').estado().catch(() => null); return { secureBoot: e ? e.secureBoot : null, chaveCadastrada: e ? e.chaveCadastrada : null }; })()) };
  const acao = cmd === 'desfazer' ? 'desfazer' : 'aplicar';
  const plano = planejar(m, ids, acao, ctx);

  if (cmd === 'exportar-sh') { process.stdout.write(exportarSh(alvo, plano)); return; }
  for (const f of descrever(plano)) { console.log(`\n[${f.id}]${f.reinicio ? ' (pede reinício)' : ''}`); f.comandos.forEach(c => console.log('  ' + c.replace(/^# root\n/, '# root: '))); }
  if (plano.adicionados.length) console.log('\nDependências adicionadas: ' + plano.adicionados.map(a => `${a.id} (por ${a.porque})`).join(', '));
  if (plano.bloqueios.length) { console.error('\nBloqueados: ' + JSON.stringify(plano.bloqueios)); process.exit(3); }
  if (plano.conflitos.length) { console.error('\nConflitos: ' + JSON.stringify(plano.conflitos)); process.exit(3); }
  if (cmd === 'previa') return;
  if (!flags.includes('--sim')) { console.error('\nNada foi executado. Rode de novo com --sim para confirmar.'); process.exit(1); }

  let falhou = false;
  await rodarPlano({ plano, ctx, ids, politica: flags.includes('--pular-falhas') ? 'pular' : 'parar', helper: process.env.FAP_HELPER }, ev => {
    if (ev.ev === 'passo') console.log(`[${ev.n}/${ev.total}] ${ev.descricao}`);
    else if (ev.ev === 'log') console.log('    ' + ev.linha);
    else if (ev.ev === 'item-ok') console.log(`ok: ${ev.id}`);
    else if (ev.ev === 'passo-falhou' || ev.ev === 'item-falhou' || ev.ev === 'erro') { falhou = true; console.error('FALHOU: ' + (ev.mensagem || ev.motivo || ev.id)); }
    else if (ev.ev === 'fim' && ev.pedeReinicio) console.log('\nReinicie o computador para concluir.');
  });
  process.exit(falhou ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(2); });

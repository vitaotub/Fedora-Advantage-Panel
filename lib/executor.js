'use strict';
// Executa um plano e emite eventos. Compartilhado pelo servidor e pela CLI.
// Plano sem passo privilegiado roda direto (sem senha); com passos de root, UMA chamada ao helper via pkexec.
const fs = require('fs');
const { spawn } = require('child_process');
const { executar } = require('./runner');

const HELPER_PADRAO = '/usr/libexec/fap-helper';

function rodarPlano({ plano, ctx, ids, politica, dryRun, helper, ctrl, naoPerturbe }, emitir) {
  ctrl = ctrl || {};
  politica = politica === 'pular' ? 'pular' : 'parar';
  if (dryRun || !plano.precisaRoot) return executar(plano, ctx, emitir, { dryRun: !!dryRun, politica, deveParar: () => !!ctrl.parou }).then(() => {});
  return new Promise(resolve => {
    // "Não perturbe": impede suspensão/ociosidade enquanto o plano roda (se systemd-inhibit existir).
    const inibe = naoPerturbe !== false && fs.existsSync('/usr/bin/systemd-inhibit');
    const cmd = inibe ? ['systemd-inhibit', '--what=sleep:idle', '--who=FAP', '--why=FAP aplicando alterações', '--mode=block', 'pkexec', helper || HELPER_PADRAO] : ['pkexec', helper || HELPER_PADRAO];
    const p = spawn(cmd[0], cmd.slice(1), { stdio: ['pipe', 'pipe', 'pipe'] });
    ctrl.pedirParada = () => {
      ctrl.parou = true;
      if (ctrl.arqParar) { try { fs.writeFileSync(ctrl.arqParar, '1', { mode: 0o600 }); } catch { /* o canal por stdin segue */ } }
      try { p.stdin.write('parar\n'); } catch { /* já terminou */ }
    };
    let fim = false, resto = '';
    const emit = ev => { if (['fim', 'erro', 'bloqueado'].includes(ev.ev)) fim = true; emitir(ev); };
    // Canal redundante: um arquivo-sinal na pasta de runtime do usuário (o helper só confere se ele existe).
    p.stdin.write(JSON.stringify({ acao: plano.acao, ids, params: ctx.params, politica, arqParar: ctrl.arqParar || undefined, semDep: ctx.semDep }) + '\n');
    p.stdout.on('data', d => { resto += d; let i; while ((i = resto.indexOf('\n')) >= 0) { const l = resto.slice(0, i); resto = resto.slice(i + 1); try { emit(JSON.parse(l)); } catch { /* ignora */ } } });
    p.stderr.on('data', d => emit({ ev: 'log', canal: 'err', linha: String(d).trim() }));
    p.on('error', e => { emit({ ev: 'erro', mensagem: 'pkexec indisponível: ' + e.message, codigo: 'pkexec' }); resolve(); });
    p.on('close', c => {
      if (ctrl.arqParar) { try { fs.rmSync(ctrl.arqParar, { force: true }); } catch { /* ok */ } } if (!fim) emit({ ev: 'erro', codigo: c === 126 || c === 127 ? 'autorizacao' : 'helper', mensagem: 'O helper terminou sem concluir (código ' + c + ').' }); resolve(); });
  });
}
module.exports = { rodarPlano };

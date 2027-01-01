'use strict';
// Executor de planos. Roda DENTRO do helper (como root) ou, no desenvolvimento,
// em modo dryRun. Emite eventos (objetos) via `emitir`.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

function dadosUsuario(nome) {
  const l = fs.readFileSync('/etc/passwd', 'utf8').split('\n').map(x => x.split(':')).find(c => c[0] === nome);
  if (!l) throw new Error('Usuário não encontrado');
  return { nome, uid: +l[2], gid: +l[3], home: l[5] };
}

function rodar(argv, emitir, extra = {}) {
  return new Promise(resolve => {
    const p = spawn(argv[0], argv.slice(1), { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LC_ALL: 'C.UTF-8', ...extra.env }, ...extra.opts });
    const lin = canal => d => String(d).split('\n').filter(Boolean).forEach(l => emitir({ ev: 'log', canal, linha: l }));
    p.stdout.on('data', lin('out')); p.stderr.on('data', lin('err'));
    p.on('error', e => { emitir({ ev: 'log', canal: 'err', linha: e.message }); resolve(127); });
    p.on('close', c => resolve(c === null ? 1 : c));
  });
}

// Guarda: kernel só pode ser removido se estiver instalado e NÃO for o em uso.
function guardaKernel(versao) {
  if (os.release() === versao || os.release().startsWith(versao)) return 'O kernel em uso não pode ser removido.';
  const r = spawnSync('rpm', ['-q', 'kernel-core-' + versao]);
  return r.status === 0 ? null : 'Esse kernel não está instalado.';
}

async function executar(plano, ctx, emitir, opc = {}) {
  const politica = opc.politica || 'parar'; // 'parar' | 'pular'
  const euidRoot = process.geteuid && process.geteuid() === 0;
  const usuario = ctx.usuario ? (opc.dryRun ? null : dadosUsuario(ctx.usuario)) : null;
  const resultado = { ok: [], falhou: [], pulados: [] };
  let n = 0; const total = plano.fases.reduce((s, f) => s + f.passos.length, 0);
  emitir({ ev: 'inicio', total, acao: plano.acao, itens: plano.fases.map(f => f.id) });

  for (const fase of plano.fases) {
    if (opc.deveParar && opc.deveParar()) { emitir({ ev: 'parado' }); resultado.parado = true; break; }
    emitir({ ev: 'item', id: fase.id });
    if (fase.guarda === 'kernel-nao-em-uso' && !opc.dryRun) {
      const g = guardaKernel(ctx.params.kernel);
      if (g) { emitir({ ev: 'item-falhou', id: fase.id, motivo: g }); resultado.falhou.push(fase.id); if (politica === 'parar') break; continue; }
    }
    let ok = true;
    for (const passo of fase.passos) {
      if (n > 0 && opc.deveParar && opc.deveParar()) { ok = false; emitir({ ev: 'parado' }); resultado.parado = true; break; }
      n++;
      emitir({ ev: 'passo', id: fase.id, n, total, tipo: passo.tipo, descricao: passo.argv ? passo.argv.join(' ') : passo.caminho });
      if (opc.dryRun) { const a = Number(process.env.FAP_DRYRUN_ATRASO || 0); if (a > 0) await new Promise(r => setTimeout(r, a)); continue; }
      let cod = 0;
      try {
        if (passo.tipo === 'argv') {
          if (!euidRoot && passo.como === 'root') throw new Error('Passo privilegiado fora do helper');
          let argv = passo.argv, env = { HOME: usuario ? usuario.home : os.homedir() };
          if (passo.como === 'usuario' && euidRoot) {
            // Passo do usuário dentro do helper: abre mão do root com runuser.
            env = { HOME: usuario.home, XDG_RUNTIME_DIR: '/run/user/' + usuario.uid,
                    DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/' + usuario.uid + '/bus', PATH: process.env.PATH };
            argv = ['runuser', '-u', usuario.nome, '--', 'env', ...Object.entries(env).map(([k, v]) => k + '=' + v), ...passo.argv];
          }
          cod = await rodar(argv, emitir, { env });
          if (cod !== 0 && passo.tolerante) cod = 0;
        } else if (passo.tipo === 'eac-padrao') {
          if (!euidRoot) throw new Error('Passo privilegiado fora do helper');
          const ep = require('./eac-padrao');
          const r = passo.modo === 'definir' ? ep.definir() : ep.restaurar();
          emitir({ ev: 'log', canal: r.ok ? 'out' : 'err', linha: r.ok ? (r.nada ? 'Entrada padrão: nada a restaurar' : 'Entrada padrão ajustada') : 'Entrada padrão: falhou (' + r.motivo + ')' });
          if (!r.ok) cod = 1;
        } else if (passo.tipo === 'escrever') {
          fs.mkdirSync(path.dirname(passo.caminho), { recursive: true });
          fs.writeFileSync(passo.caminho, passo.conteudo, { mode: 0o644 });
          emitir({ ev: 'log', canal: 'out', linha: 'Arquivo gravado: ' + passo.caminho });
        } else if (passo.tipo === 'remover') {
          fs.rmSync(passo.caminho, { force: true });
          emitir({ ev: 'log', canal: 'out', linha: 'Arquivo removido: ' + passo.caminho });
        } else if (passo.tipo === 'escrever-usuario' || passo.tipo === 'remover-usuario') {
          const alvo = path.join(usuario.home, passo.caminho);
          if (passo.tipo === 'remover-usuario') { fs.rmSync(alvo, { force: true }); emitir({ ev: 'log', canal: 'out', linha: 'Arquivo removido: ' + alvo }); }
          else {
            fs.mkdirSync(path.dirname(alvo), { recursive: true });
            fs.writeFileSync(alvo, passo.conteudo, { mode: 0o644 });
            if (euidRoot) fs.chownSync(alvo, usuario.uid, usuario.gid);
            emitir({ ev: 'log', canal: 'out', linha: 'Arquivo gravado: ' + alvo });
          }
        }
      } catch (e) { emitir({ ev: 'log', canal: 'err', linha: e.message }); cod = 1; }
      if (cod !== 0) { ok = false; emitir({ ev: 'passo-falhou', id: fase.id, n, codigo: cod }); break; }
    }
    if (resultado.parado) break;
    if (ok) { resultado.ok.push(fase.id); emitir({ ev: 'item-ok', id: fase.id }); }
    else { resultado.falhou.push(fase.id); if (politica === 'parar') break; }
  }
  const feitos = new Set([...resultado.ok, ...resultado.falhou].filter(Boolean));
  resultado.pulados = plano.fases.map(f => f.id).filter(i => !feitos.has(i));
  // Itens que agendam o reinício sozinhos (ex.: driver NVIDIA, 10 min): a tela final avisa isso no lugar do "terminou".
  const reinicioAuto = plano.acao === 'aplicar' ? Math.max(0, ...plano.fases.filter(f => f.reinicioAuto && resultado.ok.includes(f.id)).map(f => f.reinicioAuto)) : 0;
  emitir({ ev: 'fim', resultado, pedeReinicio: plano.pedeReinicio && resultado.ok.length > 0, reinicioAuto });
  return resultado;
}

module.exports = { executar, dadosUsuario };

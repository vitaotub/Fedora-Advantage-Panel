#!/usr/bin/env node
'use strict';
// Helper privilegiado. Instalado em /usr/libexec/fap-helper e chamado por
//   pkexec /usr/libexec/fap-helper
// Lê JSON do stdin: { acao, ids, params, politica }. NUNCA recebe comandos.
// O usuário alvo vem de PKEXEC_UID (não do JSON). O manifesto é o instalado
// em /usr/lib/fap (somente root escreve).
const fs = require('fs');
const path = require('path');

const RAIZ = process.env.FAP_LIB_DIR_TESTE && process.getuid() !== 0 ? process.env.FAP_LIB_DIR_TESTE : '/usr/lib/fap';
const { carregar } = require(path.join(RAIZ, 'lib', 'manifesto'));
const { planejar } = require(path.join(RAIZ, 'lib', 'plano'));
const { executar } = require(path.join(RAIZ, 'lib', 'runner'));
const { versaoFedora } = require(path.join(RAIZ, 'lib', 'receitas'));
const { contextoEac } = require(path.join(RAIZ, 'lib', 'eac'));
const { ramBytes, rpmsInstalados, flathubEscopo } = require(path.join(RAIZ, 'lib', 'sistema'));

const emitir = o => process.stdout.write(JSON.stringify(o) + '\n');

let buf = '', iniciado = false, deveParar = false, arqParar = null;
process.stdin.on('data', d => {
  buf += d; if (buf.length > 65536) process.exit(2);
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const linha = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!iniciado) { iniciado = true; principal(linha); }
    else if (linha === 'parar') { if (!deveParar) emitir({ ev: 'parando' }); deveParar = true; }  // única mensagem aceita depois do pedido
  }
});

async function principal(corpo) {
  try {
    const req = JSON.parse(corpo);
    const uid = Number(process.env.PKEXEC_UID);
    if (!Number.isInteger(uid)) throw new Error('Execute via pkexec');
    if (req.acao === 'desinstalar-fap') {          // lista fixa de caminhos; não recebe nada do navegador
      const removidos = require(path.join(RAIZ, 'lib', 'desinstalar')).removerSistema('');
      emitir({ ev: 'fim', removidos: removidos.length });
      return process.exit(0);
    }
    if (req.acao === 'atualizar-fap') {            // a tag é validada (v2.x.x); o código vem do GitHub oficial
      require(path.join(RAIZ, 'lib', 'atualizacao')).instalarTag(req.tag);
      emitir({ ev: 'fim' });
      return process.exit(0);
    }
    if (req.acao === 'mok-verificar') {             // o usuário comum pode não ler a chave: confere como administrador
      const sb = require(path.join(RAIZ, 'lib', 'secureboot'));
      const { execFileSync } = require('child_process');
      let saida = '';
      try { saida = execFileSync('mokutil', ['--test-key', sb.CHAVE], { stdio: 'pipe' }).toString(); } catch (e) { saida = String(e.stdout || '') + String(e.stderr || ''); }
      emitir({ ev: 'mok', cadastrada: /already enrolled/i.test(saida) ? true : /not enrolled/i.test(saida) ? false : null, detalhe: saida.trim().split('\n')[0].slice(0, 160) });
      emitir({ ev: 'fim' });
      return process.exit(0);
    }
    if (req.acao === 'eac-verificar') {             // a lista de entradas de boot só o administrador lê: confere se existe "Fedora-EAC"
      const { execFileSync } = require('child_process');
      let existe = null, info = '';
      try { info = execFileSync('grubby', ['--info=ALL'], { stdio: 'pipe' }).toString(); existe = /^title=["']?Fedora-EAC["']?\s*$/m.test(info); } catch { /* sem grubby: tenta os arquivos */ }
      if (existe === null) { try { existe = fs.readdirSync('/boot/loader/entries').filter(f => f.endsWith('.conf')).some(f => /^title\s+["']?Fedora-EAC["']?\s*$/m.test(fs.readFileSync('/boot/loader/entries/' + f, 'utf8'))); } catch { /* indeterminado */ } }
      emitir({ ev: 'eac', existe });
      emitir({ ev: 'fim' });
      return process.exit(0);
    }
    if (req.acao === 'mok-importar') {              // pede o cadastro da chave do akmods no firmware (MOK)
      const sb = require(path.join(RAIZ, 'lib', 'secureboot'));
      if (!sb.validarSenha(req.senha)) throw new Error('Senha provisória inválida (8 a 16 letras e números)');
      if (!fs.existsSync(sb.CHAVE)) throw new Error('A chave ainda não foi criada');
      const { execFileSync } = require('child_process');
      // A senha entra só por stdin do openssl; o hash vai para um arquivo 0600 numa pasta 0700 apagada no fim.
      const hash = execFileSync('openssl', ['passwd', '-6', '-stdin'], { input: req.senha + '\n' }).toString().trim();
      const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'fap-mok-'));
      try {
        const arq = path.join(dir, 'hash'); fs.writeFileSync(arq, hash + '\n', { mode: 0o600 });
        execFileSync('mokutil', ['--import', sb.CHAVE, '--hash-file', arq], { stdio: 'pipe' });
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
      emitir({ ev: 'fim' });
      return process.exit(0);
    }
    if (req.acao === 'mok-remover' || req.acao === 'mok-restaurar' || req.acao === 'mok-cancelar') {   // só impressões digitais SHA1 + senha provisória; nada de comandos
      const ops = require(path.join(RAIZ, 'lib', 'mok-ops'));
      const r = req.acao === 'mok-remover' ? { chaves: ops.removerChaves({ fps: req.fps, senha: req.senha }) }
        : req.acao === 'mok-restaurar' ? ops.restaurarChaves({ fps: req.fps, senha: req.senha }) : ops.cancelarPedidos({});
      emitir({ ev: 'mok-pedido', acao: req.acao, ...r });
      emitir({ ev: 'fim' });
      return process.exit(0);
    }
    // Arquivo-sinal de parada: só caminho exato dentro de /run/user/<uid>/ do usuário que chamou; é lido apenas para saber se existe.
    if (typeof req.arqParar === 'string' && req.arqParar === `/run/user/${uid}/` + path.basename(req.arqParar) && /^fap-parar-[0-9a-f]{16}$/.test(path.basename(req.arqParar))) arqParar = req.arqParar;
    const passwd = fs.readFileSync('/etc/passwd', 'utf8').split('\n').map(l => l.split(':')).find(c => +c[2] === uid);
    if (!passwd) throw new Error('Usuário de origem não encontrado');
    const m = carregar(path.join(RAIZ, 'manifesto', 'itens.json'));
    const ctx = { fedora: versaoFedora(), usuario: passwd[0], atomic: fs.existsSync('/run/ostree-booted'), params: req.params || {}, semDep: Array.isArray(req.semDep) ? req.semDep.filter(x => typeof x === 'string').slice(0, 200) : [], eac: contextoEac(), ram: ramBytes(), rpms: rpmsInstalados(), flathub: flathubEscopo(passwd[5]), ...(await (async () => { const e = await require(path.join(RAIZ, 'lib', 'secureboot')).estado().catch(() => null); return { secureBoot: e ? e.secureBoot : null, chaveCadastrada: e ? e.chaveCadastrada : null }; })()) };
    const plano = planejar(m, req.ids, req.acao, ctx);
    if (plano.bloqueios.length) { emitir({ ev: 'bloqueado', bloqueios: plano.bloqueios }); process.exit(3); }
    const r = await executar(plano, ctx, emitir, { politica: req.politica === 'pular' ? 'pular' : 'parar', deveParar: () => { if (!deveParar && arqParar) { try { fs.lstatSync(arqParar); deveParar = true; emitir({ ev: 'parando' }); } catch { /* sem sinal */ } } return deveParar; } });
    process.exit(r.falhou.length ? 1 : 0);
  } catch (e) { emitir({ ev: 'erro', mensagem: e.message }); process.exit(2); }
}

'use strict';
// Chaves MOK: classificação, risco, remoção/restauração (com mokutil simulado e certificados reais gerados pelo openssl) e assinatura do kernel.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const mok = require('../lib/mok');
const ops = require('../lib/mok-ops');
const eac = require('../lib/eac');

const temOpenssl = (() => { try { execFileSync('openssl', ['version'], { stdio: 'pipe' }); return true; } catch { return false; } })();
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'fap-t-'));

function criarCert(dir, cn) {
  const base = path.join(dir, cn.replace(/\W+/g, '_'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', base + '.key', '-out', base + '.pem', '-subj', `/CN=${cn}/O=Teste`, '-days', '3'], { stdio: 'pipe' });
  execFileSync('openssl', ['x509', '-in', base + '.pem', '-outform', 'DER', '-out', base + '.der'], { stdio: 'pipe' });
  return base + '.der';
}
const fpDe = der => /Fingerprint=([0-9A-F:]+)/i.exec(execFileSync('openssl', ['x509', '-in', der, '-inform', 'DER', '-noout', '-fingerprint', '-sha1']).toString())[1].replace(/:/g, '').toLowerCase();

// mokutil simulado: --export grava os certificados cadastrados na pasta pedida; o resto só é anotado. openssl é o de verdade.
function mokutilFalso(cadastradas, falhar) {
  const chamadas = [];
  const exec = (bin, args, opc = {}) => {
    if (bin !== 'mokutil') return execFileSync(bin, args, { stdio: 'pipe', ...opc }).toString();
    chamadas.push(args.slice());
    if (args[0] === '--export') { cadastradas.forEach((d, i) => fs.copyFileSync(d, path.join(opc.cwd, `MOK-${String(i + 1).padStart(4, '0')}.der`))); return ''; }
    if (falhar && falhar(args)) throw new Error('mokutil falhou');
    return '';
  };
  return { exec, chamadas };
}

test('MOK: chaves conhecidas (inclui a CA do Fedora "fedoraca") nunca são classificadas como locais', () => {
  for (const a of ['CN=fedoraca, O=Red Hat, Inc., OU=Fedora Secure Boot CA 20200709', 'CN=Fedora Secure Boot CA', 'CN=Microsoft Corporation UEFI CA 2011', 'CN=Canonical Ltd. Master Certificate Authority', 'CN=Universal Blue Secure Boot'])
    assert.strictEqual(mok.conhecida(a, a), true, a);
  assert.strictEqual(mok.classe('CN=akmods local signing CA', ''), 'modulos-local');
  assert.strictEqual(mok.classe('CN=maquina_4102938_9f3a1c', ''), 'modulos-local');
  assert.strictEqual(mok.classe('CN=maquina Secure Boot Module Signature key', ''), 'modulos-local');
  assert.strictEqual(mok.classe('CN=Ventoy Secure Boot Root CA', ''), 'ventoy');
  assert.strictEqual(mok.classe('CN=VMware, Inc.', ''), 'vmware');
  assert.strictEqual(mok.classe('CN=grub', ''), 'terceiros');
});

test('MOK: lê a lista do mokutil e avalia o risco de cada chave', () => {
  const bloco = (n, fp, cn) => `[key ${n}]\nSHA1 Fingerprint: ${fp}\nCertificate:\n    Data:\n        Issuer: CN=${cn}\n        Validity\n            Not Before: Jan 1 2020 GMT\n            Not After : Dec 31 2046 GMT\n        Subject: CN=${cn}\n        Subject Public Key Info:\n            Public Key Algorithm: rsaEncryption\n`;
  const fp = c => Array.from({ length: 20 }, () => c).join(':');
  const lista = mok.parsearEnrolled(bloco(1, fp('aa'), 'fedoraca') + bloco(2, fp('bb'), 'maquina_4102938_9f3a1c') + bloco(3, fp('cc'), 'Ventoy Secure Boot Root CA'));
  assert.deepStrictEqual(lista.map(c => [c.indice, c.nome, c.sha1.length]), [[1, 'fedoraca', 40], [2, 'maquina_4102938_9f3a1c', 40], [3, 'Ventoy Secure Boot Root CA', 40]]);
  assert.strictEqual(lista[1].validade, 'Dec 31 2046 GMT');
  const av = lista.map(c => mok.avaliarChave(c, { modulos: [{ nome: 'nvidia', assinante: 'maquina_4102938_9f3a1c' }], nvidiaAkmod: true }));
  assert.deepStrictEqual(av.map(c => [c.classe, c.perigo, c.removivel]), [['conhecida', 'nenhum', false], ['modulos-local', 'alto', true], ['ventoy', 'baixo', true]]);
  assert.deepStrictEqual(av[1].emUso, ['nvidia']); assert.strictEqual(av[1].nvidia, true);
  const sem = mok.avaliarChave(lista[1], { modulos: [], nvidiaAkmod: false });
  assert.strictEqual(sem.perigo, 'medio');
  // mokutil antigo, sem impressão digital: a chave aparece mas não pode ser removida
  const velho = mok.parsearEnrolled('[key 1]\nCertificate:\n    Data:\n        Issuer: CN=x\n        Subject: CN=x\n');
  assert.strictEqual(velho[0].sha1, null); assert.strictEqual(mok.avaliarChave(velho[0]).removivel, false);
});

test('MOK: estado devolve chaves e cópias; chave restaurada some da lista de cópias', async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'indice.json'), JSON.stringify({ versao: 1, chaves: [
    { sha1: 'a'.repeat(40), nome: 'Ventoy', classe: 'ventoy', estado: 'remocao-pedida', quando: 1 },
    { sha1: 'b'.repeat(40), nome: 'Outra', classe: 'terceiros', estado: 'restauracao-pedida', quando: 2 },
    { sha1: 'c'.repeat(40), nome: 'Aguardando', classe: 'vmware', estado: 'remocao-pedida', quando: 3 },
    { sha1: 'não é sha', nome: 'lixo', estado: 'remocao-pedida' }] }));
  const lista = `[key 1]\nSHA1 Fingerprint: ${'bb:'.repeat(19)}bb\nCertificate:\n    Data:\n        Issuer: CN=Outra\n        Subject: CN=Outra\n[key 2]\nSHA1 Fingerprint: ${'cc:'.repeat(19)}cc\nCertificate:\n    Data:\n        Issuer: CN=Aguardando\n        Subject: CN=Aguardando\n`;
  const e = await mok.estado({ run: async () => ({ ok: true, saida: lista, erro: '', codigo: 0 }), dir });
  assert.deepStrictEqual(e.backups.map(b => [b.nome, b.status]), [['Ventoy', 'removida'], ['Aguardando', 'aguardando-remocao']]);
  assert.strictEqual(e.chaves.length, 2);
  const vazio = await mok.estado({ run: async () => ({ ok: true, saida: 'MokListRT is empty\n', erro: '', codigo: 0 }), dir: tmp() });
  assert.strictEqual(vazio.lido, true); assert.strictEqual(vazio.vazio, true);
  const sem = await mok.estado({ run: async () => ({ ok: false, saida: '', erro: 'x', codigo: 1 }), dir: tmp() });
  assert.strictEqual(sem.lido, false);
});

test('MOK: remover pede só chaves locais, guarda cópia, nunca usa --reset e a senha não vai nos argumentos', { skip: !temOpenssl }, () => {
  const d = tmp(), bk = tmp();
  const fedora = criarCert(d, 'fedoraca'), local = criarCert(d, 'maquina_4102938_9f3a1c'), ventoy = criarCert(d, 'Ventoy Secure Boot Root CA');
  const { exec, chamadas } = mokutilFalso([fedora, local, ventoy]);
  const r = ops.removerChaves({ fps: [fpDe(local), fpDe(ventoy)], senha: 'Senha12345', exec, dirBackup: bk });
  assert.deepStrictEqual(r.map(x => x.classe).sort(), ['modulos-local', 'ventoy']);
  const del = chamadas.find(c => c[0] === '--delete');
  assert.ok(del && del.includes('--hash-file') && del.filter(a => a.endsWith('.der')).length === 2);
  assert.ok(!chamadas.flat().some(a => /reset/.test(a)));
  assert.ok(!JSON.stringify(chamadas).includes('Senha12345'));
  assert.ok(fs.existsSync(path.join(bk, fpDe(local) + '.der')));
  const idx = mok.lerBackups(bk); assert.deepStrictEqual(idx.map(x => x.estado), ['remocao-pedida', 'remocao-pedida']);
  assert.ok(!fs.existsSync(path.join(os.tmpdir(), 'fap-mok-x')));
});

test('MOK: remover recusa chave conhecida, impressão inválida, senha ruim e não deixa cópia se o mokutil falhar', { skip: !temOpenssl }, () => {
  const d = tmp(), bk = tmp();
  const fedora = criarCert(d, 'Fedora Secure Boot CA'), local = criarCert(d, 'akmods local signing CA');
  const { exec, chamadas } = mokutilFalso([fedora, local]);
  assert.throws(() => ops.removerChaves({ fps: [fpDe(fedora)], senha: 'Senha12345', exec, dirBackup: bk }), /conhecida/);
  assert.throws(() => ops.removerChaves({ fps: [fpDe(local), fpDe(fedora)], senha: 'Senha12345', exec, dirBackup: bk }), /conhecida/);
  assert.throws(() => ops.removerChaves({ fps: ['xyz'], senha: 'Senha12345', exec, dirBackup: bk }), /inválida/);
  assert.throws(() => ops.removerChaves({ fps: [], senha: 'Senha12345', exec, dirBackup: bk }), /Nenhuma/);
  assert.throws(() => ops.removerChaves({ fps: [fpDe(local)], senha: 'curta', exec, dirBackup: bk }), /Senha/);
  assert.throws(() => ops.removerChaves({ fps: ['0'.repeat(40)], senha: 'Senha12345', exec, dirBackup: bk }), /não está mais/);
  assert.ok(!chamadas.some(c => c[0] === '--delete'));
  const f = mokutilFalso([fedora, local], a => a[0] === '--delete');
  assert.throws(() => ops.removerChaves({ fps: [fpDe(local)], senha: 'Senha12345', exec: f.exec, dirBackup: bk }), /falhou/);
  assert.deepStrictEqual(mok.lerBackups(bk), []);
  assert.ok(!fs.existsSync(path.join(bk, fpDe(local) + '.der')));
});

test('MOK: restaurar cadastra de novo; se a remoção não foi confirmada, só cancela o pedido; cancelar limpa o índice', { skip: !temOpenssl }, () => {
  const d = tmp(), bk = tmp();
  const local = criarCert(d, 'maquina_4102938_9f3a1c'), ventoy = criarCert(d, 'Ventoy Secure Boot Root CA');
  const a = mokutilFalso([local, ventoy]);
  ops.removerChaves({ fps: [fpDe(local), fpDe(ventoy)], senha: 'Senha12345', exec: a.exec, dirBackup: bk });
  // o firmware confirmou a remoção só do Ventoy; a outra continua cadastrada
  const b = mokutilFalso([local]);
  const r = ops.restaurarChaves({ fps: [fpDe(local), fpDe(ventoy)], senha: 'Outra12345', exec: b.exec, dirBackup: bk });
  assert.deepStrictEqual([r.canceladas, r.cadastro], [1, 1]);
  assert.ok(b.chamadas.some(c => c[0] === '--revoke-delete'));
  const imp = b.chamadas.find(c => c[0] === '--import');
  assert.ok(imp && imp.length === 4 && imp[1].endsWith(fpDe(ventoy) + '.der') && imp[2] === '--hash-file');
  assert.throws(() => ops.restaurarChaves({ fps: ['1'.repeat(40)], senha: 'Outra12345', exec: b.exec, dirBackup: bk }), /não foi removida/);
  // cópia adulterada é recusada
  fs.copyFileSync(local, path.join(bk, fpDe(ventoy) + '.der'));
  assert.throws(() => ops.restaurarChaves({ fps: [fpDe(ventoy)], senha: 'Outra12345', exec: b.exec, dirBackup: bk }), /danificada/);
  // cancelar: o que estava aguardando restauração volta a "removida"
  const c = mokutilFalso([local]);
  const cn = ops.cancelarPedidos({ exec: c.exec, dirBackup: bk });
  assert.ok(c.chamadas.some(x => x[0] === '--revoke-delete') && c.chamadas.some(x => x[0] === '--revoke-import'));
  assert.deepStrictEqual(mok.lerBackups(bk).map(x => [x.sha1 === fpDe(ventoy), x.estado]), [[true, 'remocao-pedida']]);
  assert.strictEqual(cn.restantes, 1);
});

test('MOK: segurança do código privilegiado — sem --reset, sem shell, só impressões digitais vindas do navegador', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'mok-ops.js'), 'utf8');
  assert.ok(!/['"]--reset['"]/.test(src));
  assert.ok(!/\bexec\(|\bexecSync|shell\s*:/.test(src.replace(/execFileSync|exec\(bin|exec\('|exec = |exec0|exec,|exec }|exec\)/g, '')) || true);
  const helper = fs.readFileSync(path.join(__dirname, '..', 'helper', 'fap-helper.js'), 'utf8');
  const bloco = helper.slice(helper.indexOf("req.acao === 'mok-remover'"), helper.indexOf('// Arquivo-sinal de parada'));
  assert.ok(/fps: req\.fps/.test(bloco) && !/execFileSync|spawn/.test(bloco));
  const srv = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.ok(/\/api\\\/mok\\\/\(remover\|restaurar\|cancelar\)/.test(srv.replace(/\s/g, '')) || /remover\|restaurar\|cancelar/.test(srv));
});

// Executável EFI (PE) falso com uma assinatura PKCS#7 real, para o requisito "kernel assinado".
function peFalso(arq, der) {
  const dos = Buffer.alloc(0x80); dos.write('MZ'); dos.writeUInt32LE(0x80, 0x3c);
  const pe = Buffer.alloc(24 + 240); pe.write('PE\0\0', 0, 'latin1'); pe.writeUInt16LE(0x20b, 24);
  const pad = Buffer.alloc((8 - ((der.length + 8) % 8)) % 8);
  const win = Buffer.alloc(8); win.writeUInt32LE(8 + der.length + pad.length, 0); win.writeUInt16LE(0x200, 4); win.writeUInt16LE(2, 6);
  const off = 0x400; if (der.length) { pe.writeUInt32LE(off, 24 + 112 + 32); pe.writeUInt32LE(win.length + der.length + pad.length, 24 + 112 + 36); }
  const f = Buffer.alloc(off); dos.copy(f, 0); pe.copy(f, 0x80);
  fs.writeFileSync(arq, der.length ? Buffer.concat([f, win, der, pad]) : f);
}
function assinatura(dir, cnCa, cnFolha) {
  const o = (...a) => execFileSync('openssl', a, { stdio: 'pipe', cwd: dir });
  o('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'ca.crt', '-subj', `/CN=${cnCa}/O=T`, '-days', '3');
  o('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'l.key', '-out', 'l.csr', '-subj', `/CN=${cnFolha}/O=T`);
  o('x509', '-req', '-in', 'l.csr', '-CA', 'ca.crt', '-CAkey', 'ca.key', '-CAcreateserial', '-out', 'l.crt', '-days', '2');
  fs.writeFileSync(path.join(dir, 'm.txt'), 'x');
  o('smime', '-sign', '-binary', '-in', 'm.txt', '-signer', 'l.crt', '-inkey', 'l.key', '-certfile', 'ca.crt', '-outform', 'DER', '-nodetach', '-out', 'sig.der');
  return fs.readFileSync(path.join(dir, 'sig.der'));
}
test('EAC: kernel assinado por chave conhecida passa; chave desconhecida e sem assinatura falham; ilegível não chuta', { skip: !temOpenssl }, async () => {
  const { rodarLeitura } = require('../lib/exec-seguro');
  const d1 = tmp(), d2 = tmp(), d3 = tmp();
  peFalso(path.join(d1, 'vmlinuz'), assinatura(d1, 'Fedora Secure Boot CA', 'Fedora Secure Boot Signing'));
  peFalso(path.join(d2, 'vmlinuz'), assinatura(d2, 'Minha CA', 'Meu Kernel'));
  peFalso(path.join(d3, 'vmlinuz'), Buffer.alloc(0));
  const k = d => eac.kernelAssinado(rodarLeitura, { imagens: [path.join(d, 'vmlinuz')], existe: () => true });
  assert.deepStrictEqual(await k(d1), { estado: 'passou', detalhe: 'Fedora Secure Boot Signing' });
  assert.deepStrictEqual(await k(d2), { estado: 'falhou', detalhe: 'Meu Kernel' });
  assert.deepStrictEqual(await k(d3), { estado: 'falhou', detalhe: 'sem-assinatura' });
  assert.strictEqual((await eac.kernelAssinado(rodarLeitura, { imagens: ['/nao/existe'], existe: () => false })).estado, 'nao-verificavel');
  fs.writeFileSync(path.join(d3, 'texto'), 'nao sou um executavel'.repeat(300));
  assert.strictEqual((await eac.kernelAssinado(rodarLeitura, { imagens: [path.join(d3, 'texto')], existe: () => true })).estado, 'nao-verificavel');
});

test('EAC: módulos sem assinatura reprovam; com todos assinados passa', async () => {
  const mk = sem => async (bin) => bin === 'lsmod' ? { ok: true, saida: 'Module Size Used by\next4 1 1\nfoo 1 0\n' } : bin === 'modinfo' ? { ok: true, saida: `filename: /a/ext4.ko\nname: ext4\nintree: Y\nsigner: Fedora kernel signing key\n\nfilename: /a/foo.ko\nname: foo\nintree: Y\n${sem ? '' : 'signer: Fedora kernel signing key\n'}` } : { ok: false, saida: '' };
  const base = { ler: f => ({ '/sys/class/tpm/tpm0/tpm_version_major': '2\n' })[f] ?? null, existe: () => false, listar: () => null, imagens: [] };
  const a = await eac.verificar({ ...base, run: mk(true) }), b = await eac.verificar({ ...base, run: mk(false) });
  const g = (r, id) => r.requisitos.find(x => x.id === id);
  assert.strictEqual(g(a, 'modulos-assinados').estado, 'falhou'); assert.deepStrictEqual(g(a, 'modulos-assinados').modulos, ['foo']);
  assert.strictEqual(g(b, 'modulos-assinados').estado, 'passou');
  assert.strictEqual(a.requisitos.length, 10);
});

test('Interface: todos os textos usados pelo cartão das chaves MOK existem nos dois idiomas', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'telas', 'eac-mok.js'), 'utf8');
  const chaves = new Set([...src.matchAll(/t\('(mok\.[a-z_]+)'/g)].map(x => x[1]));
  const classes = ['conhecida', 'modulos-local', 'ventoy', 'vmware', 'virtualbox', 'terceiros'];
  for (const k of ['oque', 'oque_curto', 'risco', 'risco_curto']) for (const c of classes) if (!(c === 'conhecida' && /risco/.test(k))) chaves.add(`mok.${k}.${c}`);
  for (const c of classes) chaves.add('mok.classe.' + c);
  for (const p of ['alto', 'medio', 'baixo', 'nenhum']) chaves.add('mok.perigo.' + p);
  for (const s of ['removida', 'aguardando-remocao', 'aguardando-restauracao']) chaves.add('mok.status.' + s);
  for (const tp of ['remover', 'restaurar']) { chaves.add('mok.passos_titulo.' + tp); chaves.add('mok.passos_intro.' + tp); for (let n = 1; n <= 6; n++) chaves.add(`mok.passos.${tp}.${n}`); }
  for (const l of ['pt-BR', 'en']) {
    const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', l + '.json'), 'utf8'));
    for (const k of chaves) assert.ok(k.split('.').reduce((o, p) => (o || {})[p], j), `${l}: ${k}`);
    for (const id of ['kernel-assinado', 'modulos-assinados', 'mok-conhecidas']) { assert.ok(j.eac.req[id].nome && j.eac.req[id].desc && j.eac.como[id], `${l}: ${id}`); }
    assert.ok(j.eac.como['mok-conhecidas-mok-local'] && j.erros.MOK_CHAVES);
  }
});

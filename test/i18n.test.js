'use strict';
process.env.FAP_DRYRUN = '1';
process.env.FAP_OS_RELEASE = require('path').join(__dirname, 'fixtures', 'os-release-fedora43');
process.env.FAP_STATE_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'fap-i18n-'));
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { criar, traduzir } = require('../lib/i18n');
const { carregar } = require('../lib/manifesto');
const CODIGOS = require('../lib/erros');

const i18n = criar();
const m = carregar();
const folhas = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? folhas(v, p + k + '.') : [p + k]);

test('só pt-BR e en, e nenhum espanhol', () => {
  assert.deepStrictEqual(i18n.idiomas().map(i => i.tag), ['en', 'pt-BR']);
  assert.ok(!fs.readdirSync(path.join(__dirname, '..', 'locales')).some(f => /^es[.-]/.test(f)));
});
test('pt-BR e en têm exatamente as mesmas chaves (UI e itens)', () => {
  const a = folhas(i18n.bruto('pt-BR')).sort(), b = folhas(i18n.bruto('en')).sort();
  assert.deepStrictEqual(a.filter(k => !b.includes(k)), []);
  assert.deepStrictEqual(b.filter(k => !a.includes(k)), []);
});
test('o manifesto só usa chaves que existem nos dois idiomas', () => {
  for (const tag of ['pt-BR', 'en']) {
    const d = i18n.dicionario(tag);
    for (const it of m.itens) {
      assert.ok(d.itens[it.id]?.nome, `${tag}: nome de ${it.id}`);
      assert.ok(d.grupos[it.grupo], `${tag}: grupo ${it.grupo}`);
      assert.ok(d.sessoes[it.sessao], `${tag}: sessão ${it.sessao}`);
      assert.ok(d.risco[it.risco], `${tag}: risco ${it.risco}`);
      if (it.categoria) assert.ok(d.categorias[it.categoria], `${tag}: categoria ${it.categoria}`);
      for (const a of it.avisos) assert.ok(d.avisos[a], `${tag}: aviso ${a}`);
    }
    for (const c of CODIGOS) assert.ok(d.erros[c], `${tag}: erro ${c}`);
    for (const b of ['atomic', 'sem-desfazer']) assert.ok(d.bloqueios[b]);
  }
});
test('o servidor só devolve códigos de erro declarados', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const usados = new Set([...src.matchAll(/erro\(res, \d+, '([A-Z_]+)'/g)].map(x => x[1]));
  for (const u of usados) assert.ok(CODIGOS.includes(u), u);
});
test('um idioma novo é descoberto só com arquivos novos, com fallback para pt-BR', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loc-'));
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'locales'))) fs.copyFileSync(path.join(__dirname, '..', 'locales', f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, 'fr.json'), JSON.stringify({ _meta: { nome: 'Français' }, geral: { aplicar: 'Appliquer' } }));
  const x = criar(dir);
  assert.ok(x.idiomas().some(i => i.tag === 'fr' && i.nome === 'Français'));
  const d = x.dicionario('fr');
  assert.strictEqual(d.geral.aplicar, 'Appliquer');
  assert.strictEqual(d.geral.desfazer, 'Desfazer');   // não traduzido: cai no pt-BR
  assert.strictEqual(x.escolher(['fr-CA']), 'fr');
});
test('escolha de idioma: aproximação e padrão', () => {
  assert.strictEqual(i18n.escolher(['en_US']), 'en');
  assert.strictEqual(i18n.escolher(['pt']), 'pt-BR');
  assert.strictEqual(i18n.escolher(['de']), 'pt-BR');
  assert.strictEqual(i18n.escolher(undefined), 'pt-BR');
});
test('interpolação e plural', () => {
  const d = i18n.dicionario('pt-BR');
  assert.strictEqual(traduzir(d, 'pt-BR', 'execucao.passo', { n: 2, total: 5 }), 'Passo 2 de 5');
  assert.strictEqual(traduzir(d, 'pt-BR', 'geral.itens', { n: 1 }), '1 item');
  assert.strictEqual(traduzir(d, 'pt-BR', 'geral.itens', { n: 3 }), '3 itens');
  assert.strictEqual(traduzir(i18n.dicionario('en'), 'en', 'geral.itens', { n: 1 }), '1 item');
  assert.strictEqual(traduzir(d, 'pt-BR', 'nao.existe'), 'nao.existe');
});
test('tag de idioma maliciosa não lê arquivos', () => {
  assert.strictEqual(i18n.dicionario('../package'), null);
  assert.strictEqual(i18n.bruto('../../etc/passwd'), null);
});

// ---- rotas ----
const { server, TOKEN } = require('../server');
let porta;
test.before(() => new Promise(r => server.listen(0, '127.0.0.1', () => { porta = server.address().port; r(); })));
test.after(() => server.close());
const req = (metodo, url, corpo) => new Promise((ok, no) => {
  const r = http.request({ host: '127.0.0.1', port: porta, path: url, method: metodo, headers: { 'Content-Type': 'application/json', 'X-FAP-Token': TOKEN } }, res => {
    let b = ''; res.on('data', d => b += d); res.on('end', () => ok({ status: res.statusCode, corpo: JSON.parse(b) }));
  }); r.on('error', no); if (corpo) r.write(JSON.stringify(corpo)); r.end();
});
test('rotas: idiomas, dicionário, preferências persistidas', async () => {
  assert.deepStrictEqual((await req('GET', '/api/idiomas')).corpo.idiomas.map(i => i.tag), ['en', 'pt-BR']);
  assert.strictEqual((await req('GET', '/api/i18n/en')).corpo.geral.aplicar, 'Apply');
  assert.strictEqual((await req('GET', '/api/i18n/xx')).status, 404);
  const s = (await req('GET', '/api/sessao')).corpo;
  assert.strictEqual(s.versao, '2.1.3'); assert.strictEqual(s.tema, 'escuro');
  assert.strictEqual((await req('POST', '/api/preferencias', { idioma: 'en', tema: 'escuro' })).status, 200);
  assert.deepStrictEqual(await req('GET', '/api/sessao').then(r => [r.corpo.idioma, r.corpo.tema]), ['en', 'escuro']);
  assert.strictEqual((await req('POST', '/api/preferencias', { idioma: '../x' })).status, 400);
  assert.strictEqual((await req('POST', '/api/preferencias', { tema: 'roxo' })).status, 400);
});

test('variantes _sem_nv: existem nos dois idiomas e têm a chave base', () => {
  const achatar = (o, p = '', out = {}) => { for (const [k, v] of Object.entries(o)) typeof v === 'object' && v ? achatar(v, p + k + '.', out) : (out[p + k] = v); return out; };
  const fs = require('node:fs'), path = require('node:path');
  const L = ['pt-BR', 'en'].map(l => achatar(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', l + '.json'), 'utf8'))));
  const sem = Object.keys(L[0]).filter(k => k.endsWith('_sem_nv'));
  assert.ok(sem.length >= 10);
  for (const k of sem) { assert.ok(k in L[1], 'falta em en: ' + k); for (const l of L) assert.ok(k.slice(0, -7) in l, 'sem chave base: ' + k); }
  assert.deepEqual(Object.keys(L[1]).filter(k => k.endsWith('_sem_nv')).sort(), sem.sort());
});

'use strict';
process.env.FAP_DRYRUN = '1';
process.env.FAP_OS_RELEASE = require('path').join(__dirname, 'fixtures', 'os-release-fedora43');
process.env.FAP_STATE_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'fap-'));
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { server, TOKEN } = require('../server');

let porta;
test.before(() => new Promise(r => server.listen(0, '127.0.0.1', () => { porta = server.address().port; r(); })));
test.after(() => server.close());

const req = (metodo, url, corpo, h = {}) => new Promise((ok, no) => {
  const dados = corpo === undefined ? null : (typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
  const r = http.request({ host: '127.0.0.1', port: porta, path: url, method: metodo,
    headers: { 'Content-Type': 'application/json', 'X-FAP-Token': TOKEN, ...h } }, res => {
    let b = ''; res.on('data', d => b += d); res.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } ok({ status: res.statusCode, corpo: j, texto: b }); });
  });
  r.on('error', no); if (dados) r.write(dados); r.end();
});

test('/api/itens não vaza receitas', async () => {
  const r = await req('GET', '/api/itens');
  assert.strictEqual(r.status, 200);
  assert.ok(r.corpo.itens.length > 100);
  assert.ok(!('aplicar' in r.corpo.itens[0]));
});
test('POST sem token, com origem externa ou sem JSON é recusado', async () => {
  const body = { ids: ['steam'], acao: 'aplicar' };
  assert.strictEqual((await req('POST', '/api/previa', body, { 'X-FAP-Token': 'errado' })).status, 403);
  assert.strictEqual((await req('POST', '/api/previa', body, { Origin: 'https://evil.example' })).status, 403);
  assert.strictEqual((await req('POST', '/api/previa', body, { 'Content-Type': 'text/plain' })).status, 415);
});
test('Host estranho é recusado (DNS rebinding)', async () => {
  assert.strictEqual((await req('GET', '/api/itens', undefined, { Host: 'evil.example' })).status, 403);
});
test('campos de comando enviados pelo navegador são ignorados e ids falsos recusados', async () => {
  const r = await req('POST', '/api/previa', { ids: ['steam'], acao: 'aplicar', comando: 'rm -rf /' });
  assert.strictEqual(r.status, 200);
  assert.ok(!r.texto.includes('rm -rf'));
  assert.strictEqual((await req('POST', '/api/previa', { ids: ['rm -rf /'], acao: 'aplicar' })).status, 400);
  assert.strictEqual((await req('POST', '/api/previa', { ids: ['steam'], acao: 'x' })).status, 400);
});
test('prévia mostra dependência adicionada e comandos reais', async () => {
  const r = await req('POST', '/api/previa', { ids: ['steam'], acao: 'aplicar' });
  assert.deepStrictEqual(r.corpo.adicionados, [{ id: 'rpmfusion', porque: 'steam' }]);
  assert.ok(r.corpo.fases[1].comandos[0].endsWith('dnf install -y steam'));
  assert.strictEqual(r.corpo.precisaRoot, true);
});
test('parâmetro malicioso é recusado', async () => {
  const r = await req('POST', '/api/previa', { ids: ['dnf-velocidade'], acao: 'aplicar', params: { conexoes: '8; rm -rf /' } });
  assert.strictEqual(r.status, 400);
});
test('execução dry-run ponta a ponta com SSE', async () => {
  const r = await req('POST', '/api/executar', { ids: ['mais-memoria-virtual', 'tcp-bbr'], acao: 'aplicar' });
  assert.strictEqual(r.status, 202);
  const eventos = await new Promise(ok => {
    http.get({ host: '127.0.0.1', port: porta, path: `/api/execucoes/${r.corpo.id}/eventos` }, res => {
      let b = ''; res.on('data', d => b += d); res.on('end', () => ok(b.split('\n\n').filter(Boolean).map(l => JSON.parse(l.slice(6)))));
    });
  });
  assert.strictEqual(eventos[0].ev, 'inicio');
  assert.strictEqual(eventos.at(-1).ev, 'fim');
  assert.deepStrictEqual(eventos.at(-1).resultado.ok, ['mais-memoria-virtual', 'tcp-bbr']);
});
test('rota estática não escapa do diretório web', async () => {
  const r = await req('GET', '/..%2f..%2fetc/passwd');
  assert.notStrictEqual(r.status, 200);
});

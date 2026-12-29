'use strict';
// Gera os poucos screenshots usados no README (escuro × pt-BR/en; só a tela inicial também no tema claro) com dados fictícios (modo demo, nada é executado).
//   node tools/screenshots.js          (precisa de playwright instalado)
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const SAIDA = path.join(RAIZ, 'docs', 'screenshots');
const PORTA = 3077, BASE = 'http://127.0.0.1:' + PORTA;
const esperar = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  const srv = spawn('node', ['server.js'], { cwd: RAIZ, stdio: 'ignore', env: { ...process.env, FAP_DRYRUN: '1', FAP_DEMO: '1', FAP_DEMO_MOK: '1', FAP_DRYRUN_ATRASO: '400', FAP_PORT: String(PORTA),
    FAP_STATE_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'fap-shots-')), FAP_OS_RELEASE: path.join(RAIZ, 'test/fixtures/os-release-fedora45') } });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/api/sessao')).ok) break; } catch { /* aguarda */ } await esperar(200); }
  const sessao = await (await fetch(BASE + '/api/sessao')).json();
  const prefs = (idioma, tema) => fetch(BASE + '/api/preferencias', { method: 'POST', headers: { 'content-type': 'application/json', 'x-fap-token': sessao.token }, body: JSON.stringify({ idioma, tema }) });
  const ocioso = async () => { for (let i = 0; i < 120; i++) { const r = await (await fetch(BASE + '/api/execucao-atual')).json(); if (!r.id) return; await esperar(500); } };

  const browser = await chromium.launch();
  for (const idioma of ['pt-BR', 'en']) for (const tema of ['escuro', 'claro']) {
    await ocioso(); await prefs(idioma, tema);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, colorScheme: tema === 'claro' ? 'light' : 'dark' });
    const p = await ctx.newPage();
    const nome = tela => path.join(SAIDA, `${tela}-${tema}-${idioma}.png`);
    const ir = async hash => { await p.goto(BASE + '/#/' + hash); await p.waitForFunction(() => window.__fapPronto); await p.waitForTimeout(600); };

    await ir('inicio'); await p.screenshot({ path: nome('inicio') });
    if (tema === 'claro') { await ctx.close(); continue; }
    await ir('montar');
    for (const b of (await p.locator('button.btn.pri').all()).slice(0, 3)) { try { await b.click({ timeout: 1500 }); } catch { /* pula */ } }
    await p.waitForTimeout(300); await p.screenshot({ path: nome('montar') });
    await ir('avancado'); await p.screenshot({ path: nome('avancado') });
    await ir('eac'); await p.screenshot({ path: nome('eac') });
    await ir('avancado/notebooks'); await p.screenshot({ path: nome('notebooks') });
    await ir('inicio'); await p.locator('button.plano-card', { hasText: /Jogos|Games/ }).first().click(); await p.waitForTimeout(900);
    await p.screenshot({ path: nome('plano'), fullPage: false });
    await p.locator('button.btn.pri', { hasText: /./ }).filter({ has: p.locator('svg') }).last().click();   // "Aplicar plano"
    await p.waitForURL(/#\/executando\//); await p.waitForTimeout(3500); await p.screenshot({ path: nome('executando') });
    await ctx.close();
  }
  await browser.close(); srv.kill();
  console.log('screenshots em', SAIDA);
})().catch(e => { console.error(e); process.exit(1); });

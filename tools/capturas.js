'use strict';
// Gera os screenshots do README (escuro/claro, pt-BR/en) com dados de demonstração.
// Uso: node tools/capturas.js [pasta-de-saida]
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const SAIDA = path.resolve(process.argv[2] || path.join(__dirname, '..', 'docs', 'screenshots'));
const PORTA = 3071;
const RAIZ = path.join(__dirname, '..');

async function esperarServidor() { for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${PORTA}/api/sessao`); return; } catch { await new Promise(r => setTimeout(r, 100)); } } throw new Error('servidor não subiu'); }

(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  const estado = fs.mkdtempSync(path.join(require('os').tmpdir(), 'fap-cap-'));
  const srv = spawn('node', ['server.js'], { cwd: RAIZ, env: { ...process.env, FAP_DRYRUN: '1', FAP_DEMO: '1', FAP_PORT: String(PORTA), FAP_STATE_DIR: estado, FAP_DRYRUN_ATRASO: '350', FAP_OS_RELEASE: path.join(RAIZ, 'test/fixtures/os-release-fedora43'), XDG_DOWNLOAD_DIR: path.join(estado, 'dl') }, stdio: 'inherit' });
  await esperarServidor();
  const b = await chromium.launch();
  const problemas = [];
  for (const tema of ['dark', 'light']) for (const lang of ['pt-BR', 'en']) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: tema, locale: lang });
    const p = await ctx.newPage();
    p.on('pageerror', e => problemas.push(`[${tema}/${lang}] ${e.message}`));
    p.on('console', m => m.type() === 'error' && problemas.push(`[${tema}/${lang}] ${m.text()}`));
    const base = `http://127.0.0.1:${PORTA}/`;
    await p.goto(base);
    await p.evaluate(async ([l, t]) => { const s = await (await fetch('/api/sessao')).json(); await fetch('/api/preferencias', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-FAP-Token': s.token }, body: JSON.stringify({ idioma: l, tema: t === 'dark' ? 'escuro' : 'claro' }) }); }, [lang, tema]);
    const nome = n => path.join(SAIDA, `${n}-${tema}-${lang}.png`);
    const abrir = async h => { await p.goto(base + (h || '')); await p.reload(); await p.waitForFunction(() => window.__fapPronto); await p.waitForTimeout(500); };
    await abrir(''); await p.screenshot({ path: nome('inicio') });
    await p.click('.plano-card >> nth=0'); await p.waitForSelector('.resumo'); await p.waitForTimeout(400); await p.screenshot({ path: nome('plano') });
    await abrir('#/montar'); await p.fill('input[type=search]', ''); await p.click('.app-card button >> nth=0'); await p.click('.app-card button >> nth=3'); await p.waitForTimeout(500); await p.screenshot({ path: nome('montar') });
    await abrir('#/avancado/jogos'); await p.screenshot({ path: nome('avancado') });
    await abrir('#/eac'); await p.waitForSelector('.req'); await p.screenshot({ path: nome('eac') });
    // execução: abre o plano, aplica e captura no meio e no fim
    await abrir(''); await p.click('.plano-card >> nth=2'); await p.waitForSelector('.resumo');
    await p.click('.resumo .btn.pri'); await p.waitForSelector('.exec');
    await p.waitForTimeout(1300); await p.screenshot({ path: nome('executando') });
    await p.waitForSelector('.fim-card', { timeout: 30000 }); await p.waitForTimeout(300); await p.screenshot({ path: nome('resumo') });
    await ctx.close();
  }
  await b.close(); srv.kill();
  if (problemas.length) { console.error('PROBLEMAS:\n' + [...new Set(problemas)].join('\n')); process.exit(1); }
  console.log('capturas em', SAIDA);
})().catch(e => { console.error(e); process.exit(1); });

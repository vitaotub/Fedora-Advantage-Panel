'use strict';
// i18n por chaves em JSON. Idioma novo = novo arquivo em locales/, sem tocar em código:
//   locales/<tag>.json          textos da interface (com "_meta": { "nome": "..." })
//   locales/<tag>.itens.json    nomes/descrições dos itens do manifesto
// Cadeia de fallback: <tag> -> idioma base (pt de pt-BR) -> pt-BR (padrão) -> en.
const fs = require('fs');
const path = require('path');

const PADRAO = 'pt-BR';
const TAG = /^[a-z]{2,3}(-[A-Z][A-Za-z]{1,3})?$/;

function lerJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
function mesclar(a, b) {
  for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) a[k] = mesclar(a[k] && typeof a[k] === 'object' ? a[k] : {}, v);
    else a[k] = v;
  }
  return a;
}

function criar(dir = path.join(__dirname, '..', 'locales')) {
  const cache = new Map();
  function idiomas() {
    return fs.readdirSync(dir).filter(f => f.endsWith('.json') && !f.endsWith('.itens.json'))
      .map(f => f.slice(0, -5)).filter(t => TAG.test(t)).sort()
      .map(tag => ({ tag, nome: (lerJson(path.join(dir, tag + '.json')) || {})._meta?.nome || tag }));
  }
  function bruto(tag) {
    if (!TAG.test(tag)) return null;
    const base = lerJson(path.join(dir, tag + '.json'));
    if (!base) return null;
    const itens = lerJson(path.join(dir, tag + '.itens.json')) || {};
    return mesclar(JSON.parse(JSON.stringify(base)), itens);
  }
  function cadeia(tag) {
    const c = [tag, tag.split('-')[0], PADRAO, 'en'];
    return c.filter((t, i) => c.indexOf(t) === i);
  }
  // Dicionário completo já com fallback aplicado (o que a interface baixa).
  function dicionario(tag) {
    // O cache vale enquanto os arquivos de idioma não mudarem (atualizar o FAP com ele aberto não deixa texto velho).
    let sig = '';
    try { sig = fs.readdirSync(dir).map(f => f + fs.statSync(path.join(dir, f)).mtimeMs).join('|'); } catch { /* sem cache */ }
    if (cache.has(tag) && cache.get(tag).sig === sig) return cache.get(tag).out;
    if (!idiomas().some(i => i.tag === tag)) return null;
    let out = {};
    for (const t of cadeia(tag).reverse()) { const b = bruto(t); if (b) mesclar(out, b); }
    delete out._meta;
    cache.set(tag, { sig, out });
    return out;
  }
  // Escolhe o melhor idioma disponível para um Accept-Language / locale do sistema.
  function escolher(pedidos) {
    const disp = idiomas().map(i => i.tag);
    for (const p of [].concat(pedidos || [])) {
      const t = String(p).replace('_', '-').split(';')[0].trim();
      if (disp.includes(t)) return t;
      const base = t.split('-')[0];
      const aprox = disp.find(d => d === base || d.split('-')[0] === base);
      if (aprox) return aprox;
    }
    return PADRAO;
  }
  return { idiomas, dicionario, escolher, bruto, PADRAO };
}

// Busca por chave pontilhada, com {var} e plural (_zero/_one/_other via Intl.PluralRules).
function traduzir(dic, tag, chave, vars = {}) {
  const get = k => k.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), dic);
  let v;
  if (typeof vars.n === 'number') v = get(chave + '_' + new Intl.PluralRules(tag).select(vars.n)) ?? get(chave + '_other');
  if (v === undefined) v = get(chave);
  if (typeof v !== 'string') return chave;
  return v.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

module.exports = { criar, traduzir, PADRAO, TAG };

// Cliente de i18n. Só usa textContent/atributos: nunca monta HTML a partir de texto traduzido.
(function () {
  'use strict';
  var dic = {}, tag = 'pt-BR';

  function get(chave) {
    return chave.split('.').reduce(function (o, p) { return o && typeof o === 'object' ? o[p] : undefined; }, dic);
  }
  function t(chave, vars) {
    vars = vars || {};
    var v;
    if (typeof vars.n === 'number') {
      var cat = new Intl.PluralRules(tag).select(vars.n);
      v = get(chave + '_' + cat); if (v === undefined) v = get(chave + '_other');
    }
    if (v === undefined) v = get(chave);
    if (typeof v !== 'string') return chave;
    return v.replace(/\{(\w+)\}/g, function (m, k) { return k in vars ? String(vars[k]) : m; });
  }
  // data-i18n="chave"                -> textContent
  // data-i18n-attr="title:chave;placeholder:outra" -> atributos
  function aplicar(raiz) {
    raiz = raiz || document;
    raiz.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    raiz.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
      el.getAttribute('data-i18n-attr').split(';').forEach(function (par) {
        var i = par.indexOf(':'); if (i > 0) el.setAttribute(par.slice(0, i).trim(), t(par.slice(i + 1).trim()));
      });
    });
    document.documentElement.lang = tag;
  }
  async function carregar(novo) {
    var r = await fetch('/api/i18n/' + encodeURIComponent(novo));
    if (!r.ok) throw new Error('idioma indisponível');
    dic = await r.json(); tag = novo; aplicar();
    return tag;
  }
  window.FAPi18n = { t: t, aplicar: aplicar, carregar: carregar, idioma: function () { return tag; },
    idiomas: function () { return fetch('/api/idiomas').then(function (r) { return r.json(); }); } };
})();

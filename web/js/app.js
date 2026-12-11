import { h, icone, limpar, t } from './dom.js';
import { iniciarSessao, sessao, post, textoErro } from './api.js';
import { carregarBase, atualizarEstado } from './estado.js';
import { rota, iniciarRotas, ir } from './router.js';
import { toast } from './ui.js';
import { renderInicio } from './telas/inicio.js';
import { renderPlano } from './telas/plano.js';
import { renderExecutando } from './telas/executando.js';
import { renderMontar } from './telas/montar.js';
import { renderAvancado } from './telas/avancado.js';
import { renderEac } from './telas/eac.js';
import { renderSerie1 } from './telas/serie1.js';

function aplicarTema(pref) {
  document.documentElement.setAttribute('data-theme', pref === 'claro' ? 'light' : 'dark');
}
async function salvarPref(p) { try { await post('/api/preferencias', p); } catch (e) { toast(textoErro(e), 'er'); } }

async function montarTopo() {
  const topo = limpar(document.getElementById('topo'));
  const idiomas = (await window.FAPi18n.idiomas()).idiomas;
  const sel = h('select', { class: 'select', 'aria-label': t('idioma.titulo'), onchange: async e => {
    await window.FAPi18n.carregar(e.target.value); await salvarPref({ idioma: e.target.value }); await montarTopo(); iniciarRotas();
  } }, idiomas.map(i => h('option', { value: i.tag, selected: i.tag === window.FAPi18n.idioma() }, i.nome)));
  sel.value = window.FAPi18n.idioma();
  const opcaoTema = (valor, ic) => h('button', { class: 'tema-op', type: 'button', 'aria-pressed': String(sessao.tema === valor), title: t('tema.' + valor), 'aria-label': t('tema.' + valor), onclick: async () => {
    if (sessao.tema === valor) return; sessao.tema = valor; aplicarTema(valor); await salvarPref({ tema: valor }); montarTopo();
  } }, icone(ic));
  const btnTema = h('div', { class: 'tema-grupo', role: 'group', 'aria-label': t('tema.titulo') }, opcaoTema('claro', 'sun'), opcaoTema('escuro', 'moon'));
  topo.append(
    h('button', { class: 'marca', type: 'button', onclick: () => ir('/inicio'), 'aria-label': t('app.nome') }, h('img', { class: 'logo', src: '/img/fap.png', alt: '', width: 32, height: 32 }), h('span', null, t('app.nome'), ' ', h('small', null, sessao.versao))),
    h('span', { class: 'esp' }), sel, btnTema);
}

(async function iniciar() {
  await iniciarSessao();
  aplicarTema(sessao.tema);
  await window.FAPi18n.carregar(sessao.idioma);
  await montarTopo();
  try { await Promise.all([carregarBase(), atualizarEstado()]); } catch (e) { toast(textoErro(e), 'er'); }
  rota('inicio', renderInicio); rota('plano', renderPlano); rota('executando', renderExecutando);
  rota('montar', renderMontar); rota('avancado', renderAvancado); rota('eac', renderEac); rota('serie1', renderSerie1);
  window.__fapPronto = true;
  iniciarRotas();
})();

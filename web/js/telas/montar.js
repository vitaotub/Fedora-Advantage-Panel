import { h, icone, limpar, t } from '../dom.js';
import { S, previa, instalado, novoPlano, alternar } from '../estado.js';
import { ir } from '../router.js';
import { badge, botao } from '../ui.js';
import { nomeItem, descItem, origemBadge, riscoBadge } from '../comum.js';

const ORDEM_SECOES = ['produtividade', 'entretenimento', 'graficos', 'internet', 'video-audio-3d', 'desenvolvimento', 'compartilhamento', 'producao', 'virtualizacao', 'nuvem', 'acesso-remoto', 'utilitarios', 'jogos', 'hardware', 'base', 'ajustes'];
const secaoDe = it => it.categoria || it.grupo;
const rotuloSecao = s => { const a = t('categorias.' + s); return a !== 'categorias.' + s ? a : t('grupos.' + s); };
export const hwPresente = it => !it.hw || (S.estado && S.estado.hardware && S.estado.hardware.tags.includes(it.hw));

export async function renderMontar(raiz) {
  if (!S.plano || S.plano.origem !== 'montar') novoPlano(S.plano ? S.plano.nome : '', S.plano ? S.plano.ids : [], 'montar', S.plano && S.plano.params);
  const pl = S.plano; delete pl.excluidos;
  let busca = '', secao = 'todas', extras = [];

  const catalogo = h('div', { class: 'catalogo' }), pills = h('div', { class: 'pills', role: 'group', 'aria-label': t('montar.categorias') }), painel = h('aside', { class: 'card meu-plano' });
  const campo = h('input', { class: 'input', type: 'search', placeholder: t('montar.buscar'), 'aria-label': t('montar.buscar'), oninput: e => { busca = e.target.value.trim().toLowerCase(); desenharCatalogo(); } });
  raiz.append(
    h('button', { class: 'voltar', type: 'button', onclick: () => ir('/inicio') }, icone('back', 'sm'), t('geral.voltar')),
    h('div', { class: 'cab' }, h('div', null, h('h1', null, t('montar.titulo')), h('p', null, t('montar.subtitulo')))),
    h('div', { class: 'montar-layout' }, h('div', null, h('div', { class: 'filtros' }, h('div', { class: 'field' }, icone('search', 'sm'), campo), pills), catalogo), painel));

  const base = S.itens.filter(i => i.tipo !== 'consulta');   // TODOS os itens: um plano pode ser exportado para outro computador
  const secoes = ORDEM_SECOES.filter(s => base.some(i => secaoDe(i) === s));

  function desenharPills() {
    limpar(pills);
    for (const s of ['todas', ...secoes]) pills.append(h('button', { class: 'pill', type: 'button', 'aria-pressed': String(secao === s), onclick: () => { secao = s; desenharPills(); desenharCatalogo(); } }, s === 'todas' ? t('montar.todas') : rotuloSecao(s)));
  }
  function casa(it) {
    if (secao !== 'todas' && secaoDe(it) !== secao) return false;
    if (!busca) return true;
    return (nomeItem(it.id) + ' ' + descItem(it.id) + ' ' + it.id + ' ' + (it.pacotes || []).join(' ')).toLowerCase().includes(busca);
  }
  function desenharCatalogo() {
    limpar(catalogo);
    const vis = base.filter(casa);
    if (!vis.length) { catalogo.append(h('p', { class: 'vazio' }, t('montar.nada'))); return; }
    for (const it of vis) {
      const sel = pl.ids.includes(it.id), ja = instalado(it.id) === true;
      catalogo.append(h('div', { class: 'card app-card' + (sel ? ' sel' : '') },
        h('div', { class: 'topo-card' }, h('span', { class: 'nome' }, nomeItem(it.id)), origemBadge(it)),
        h('div', { class: 'desc' }, descItem(it.id) || rotuloSecao(secaoDe(it))),
        h('div', { class: 'rodape' }, h('span', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, ja && badge(t('geral.ja_instalado'), 'ok', 'check'), !hwPresente(it) && badge(t('avancado.hw_nao_detectado'), 'wn', 'alert'), riscoBadge(it)),
          botao(sel ? t('montar.adicionado') : t('montar.adicionar'), { classe: 'sm' + (sel ? '' : ' pri'), icone: sel ? 'check' : 'plus', titulo: ja && !sel ? t('montar.ja_mas_pode') : undefined, onclick: () => { alternar(it.id); desenharCatalogo(); desenharPainel(); } }))));
    }
  }
  let ticket = 0;
  async function desenharPainel() {
    const meu = ++ticket; limpar(painel);
    let p = null; if (pl.ids.length) { try { p = await previa('aplicar', pl.ids, pl.params); } catch { /* mostra só a lista */ } }
    if (meu !== ticket) return;
    extras = p ? p.adicionados : [];
    const nome = h('input', { class: 'input', placeholder: t('plano.nome_placeholder'), value: pl.nome || '', 'aria-label': t('plano.nome'), oninput: e => { pl.nome = e.target.value; } });
    painel.append(h('h3', null, t('montar.meu_plano')), nome);
    const lista = h('div', { class: 'lista' });
    if (!pl.ids.length) lista.append(h('p', { class: 'vazio' }, t('montar.vazio')));
    for (const id of pl.ids) lista.append(h('div', { class: 'li' }, h('span', { class: 'nm' }, nomeItem(id)), botao(null, { classe: 'ghost icon sm', icone: 'x', aria: t('geral.remover'), onclick: () => { alternar(id); desenharCatalogo(); desenharPainel(); } })));
    for (const a of extras) lista.append(h('div', { class: 'li' }, h('span', { class: 'nm' }, nomeItem(a.id)), h('span', { class: 'auto', title: t('plano.adicionado_por', { nome: nomeItem(a.porque) }) }, t('montar.automatico'))));
    painel.append(lista);
    if (extras.length) painel.append(h('p', { class: 'mu', style: 'font-size:12.5px' }, t('montar.explica_auto')));
    painel.append(botao(t('montar.revisar'), { classe: 'pri', icone: 'chevron', desativado: !pl.ids.length, onclick: () => { if (!pl.nome) pl.nome = t('montar.nome_padrao'); ir('/plano'); } }));
  }
  desenharPills(); desenharCatalogo(); await desenharPainel();
}

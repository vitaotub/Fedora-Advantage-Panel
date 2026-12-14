import { h, icone, limpar, t } from '../dom.js';
import { get, post, textoErro } from '../api.js';
import { S, previa, instalado, novoPlano } from '../estado.js';
import { ir } from '../router.js';
import { badge, botao, aviso, modal, fecharModal, toast } from '../ui.js';
import { nomeItem, descItem, origemBadge, riscoBadge, reinicioBadge, confirmarEExecutar, corpoPrevia } from '../comum.js';

const FASES = ['fundacao', 'drivers', 'apps', 'ajustes'];
function faseDe(it) {
  if (it.grupo === 'base') return 'fundacao';
  if (it.grupo === 'hardware') return 'drivers';
  if (['ajuste', 'config', 'manutencao'].includes(it.tipo) || it.grupo === 'ajustes') return 'ajustes';
  return 'apps';
}

export async function renderPlano(raiz) {
  const pl = S.plano;
  if (!pl || !pl.ids.length) { if (pl && pl.origem === 'montar') return ir('/montar'); return ir('/inicio'); }
  // Plano montado, salvo ou importado: tudo entra, inclusive o que já está instalado (pode ser exportado para outro computador).
  // Planos prontos (perfis e "Resolver"): o que o sistema já tem não é aplicado de novo.
  const completo = ['montar', 'salvo', 'importado'].includes(pl.origem);
  if (!pl.excluidos) pl.excluidos = new Set([...(pl.desmarcados || []), ...(completo ? [] : pl.ids.filter(id => instalado(id) === true))]);   // opcionais do plano vêm desmarcados
  let kernels = null;   // kernels removíveis (o em uso fica de fora); só carrega se o plano tiver "remover kernel"
  if (pl.ids.includes('remover-kernel')) { try { kernels = (await get('/api/kernels')).kernels; } catch { kernels = []; } }
  const falta = id => (S.mapa.get(id)?.parametros || []).includes('kernel') && !pl.params.kernel;
  pl.params = pl.params || {};
  if (pl.ids.includes('dnf-velocidade') && pl.params.conexoes === undefined) pl.params.conexoes = 5;
  if (pl.ids.includes('avisos-atualizacao') && pl.params.avisoDias === undefined) pl.params.avisoDias = 15;
  for (const id of pl.ids) { const o = S.mapa.get(id)?.opcoes; if (o && pl.params[o.param] === undefined) pl.params[o.param] = o.padrao; }
  let politica = 'parar', ultima = null;

  const voltarPara = pl.origem === 'montar' ? '/montar' : '/inicio';
  const lista = h('div'), lateral = h('aside', null);
  raiz.append(
    h('button', { class: 'voltar', type: 'button', onclick: () => ir(voltarPara) }, icone('back', 'sm'), t('geral.voltar')),
    h('div', { class: 'cab' }, h('div', null, h('h1', null, pl.nome || t('plano.sem_nome')), h('p', null, t('plano.subtitulo')))),
    h('div', { class: 'plano-layout' }, lista, lateral));

  async function atualizar() {
    const sel = pl.ids.filter(id => !pl.excluidos.has(id) && !falta(id));   // item que ainda precisa de um valor espera na lista
    let p = null, falha = null;
    if (sel.length) { try { p = await previa('aplicar', sel, pl.params); } catch (e) { falha = e; } }
    ultima = p;
    desenharLista(sel, p, falha); desenharResumo(sel, p);
  }

  function linha(id, p, sel) {
    const it = S.mapa.get(id); if (!it) return null;
    const adicionada = p && p.adicionados.find(a => a.id === id);
    const bloq = p && p.bloqueios.find(b => b.id === id);
    const marcado = !!adicionada || (sel.includes(id) && !bloq) || (falta(id) && !pl.excluidos.has(id));
    const cx = h('input', { type: 'checkbox', class: 'check', checked: marcado, disabled: !!adicionada || !!bloq || (!completo && instalado(id) === true), 'aria-label': nomeItem(id),
      onchange: () => { if (pl.excluidos.has(id)) pl.excluidos.delete(id); else pl.excluidos.add(id); atualizar(); } });
    const d = descItem(id), ja = instalado(id) === true;
    return h('label', { class: 'item' + (marcado ? '' : ' off') }, cx, h('div', { class: 'corpo' },
      h('div', { class: 'nome' }, nomeItem(id), ja && badge(t('geral.ja_instalado'), 'ok', 'check')),
      d && h('div', { class: 'desc' }, d),
      adicionada && h('div', { class: 'porque' }, t('plano.adicionado_por', { nome: nomeItem(adicionada.porque) })),
      bloq && h('div', { class: 'porque', style: 'color:var(--er)' }, t('bloqueios.' + bloq.motivo)),
      completo && ja && h('div', { class: 'porque' }, t('plano.ja_incluido')),
      falta(id) && !pl.excluidos.has(id) && h('div', { class: 'porque', style: 'color:var(--er)' }, t('plano.escolha_kernel')),
      h('div', { class: 'selos' }, origemBadge(it), riscoBadge(it), reinicioBadge(it), ...(it.avisos || []).slice(0, 2).map(a => badge(t('avisos_curto.' + a), 'wn')))));
  }

  // Plano pronto: itens do hardware deste computador que já estão aplicados (ex.: driver de vídeo AMD) não precisam aparecer.
  const REPOS_BASE = ['rpmfusion', 'flatpak-flathub'];   // repositórios já completos neste computador: não aparecem nem rodam de novo
  const oculto = id => { const it = S.mapa.get(id); return !completo && !!it && (it.grupo === 'hardware' || REPOS_BASE.includes(id)) && instalado(id) === true; };

  function guia() {
    if (!/^perfil:/.test(pl.origem || '')) return null;
    const perfil = S.perfis.find(x => 'perfil:' + x.id === pl.origem), atalho = ((perfil && perfil.atalhos) || [])[0];
    const cartaoAtalho = atalho && h('div', { class: 'card pad guia-plano', style: 'margin-bottom:12px' }, icone('shield'), h('div', { class: 'txt' }, h('h3', null, t('plano.atalho_eac_titulo')), h('p', null, t('plano.atalho_eac_desc')),
      h('div', { style: 'margin-top:10px' }, botao(t('plano.atalho_eac_botao'), { classe: 'pri sm', icone: 'shield', onclick: () => ir(atalho.rota) }))));
    const cartaoGuia = h('div', { class: 'card pad guia-plano' }, icone('info'), h('div', { class: 'txt' }, h('h3', null, t('plano.guia_titulo')), h('p', null, t('plano.guia_txt')),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' },
        botao(t('plano.guia_montar'), { classe: 'sm', icone: 'plus', onclick: () => { novoPlano('', [], 'montar'); ir('/montar'); } }),
        botao(t('plano.guia_avancado'), { classe: 'sm', icone: 'sliders', onclick: () => ir('/avancado') }))));
    return cartaoAtalho ? h('div', null, cartaoAtalho, cartaoGuia) : cartaoGuia;
  }

  function desenharLista(sel, p, falha) {
    limpar(lista);
    const g = guia(); if (g) lista.append(g);
    if (falha) { lista.append(aviso(textoErro(falha), 'er')); return; }
    const todos = [...new Set([...(p ? p.fases.map(f => f.id) : []), ...(p ? p.bloqueios.map(b => b.id) : []), ...pl.ids])].filter(id => !oculto(id));
    const nOcultos = pl.ids.filter(oculto).length;
    if (nOcultos) lista.append(aviso(t('plano.hw_ocultos', { n: nOcultos }), 'info', 'info'));
    const porFase = Object.fromEntries(FASES.map(f => [f, []]));
    for (const id of todos) { const it = S.mapa.get(id); if (it) porFase[faseDe(it)].push(id); }
    if (!sel.length) lista.append(aviso(pl.ids.length && pl.ids.every(id => instalado(id) === true || oculto(id)) ? t('plano.tudo_instalado') : t('plano.nada_selecionado'), 'info', 'info'));
    FASES.forEach((f, i) => {
      if (!porFase[f].length) return;
      lista.append(h('section', { class: 'fase' }, h('h2', null, `${i + 1}. ${t('plano.fase_' + f)}`, h('span', { class: 'n' }, t('geral.itens', { n: porFase[f].length }))),
        h('div', { class: 'card itens' }, porFase[f].map(id => linha(id, p, sel)))));
    });
  }

  function idsExecutaveis(sel, p) { const b = new Set((p ? p.bloqueios : []).map(x => x.id)); return sel.filter(id => !b.has(id)); }

  function desenharResumo(sel, p) {
    limpar(lateral);
    const exe = idsExecutaveis(sel, p), n = p ? p.fases.length : 0;
    const card = h('div', { class: 'card resumo' });
    card.append(h('div', null, h('div', { class: 'num' }, String(n)), h('div', { class: 'mu' }, t('plano.vao_ser_aplicados', { n }))));
    if (p) {
      card.append(h('div', { class: 'linha' }, h('span', null, t('plano.autorizacao')), h('b', null, p.precisaRoot ? t('plano.senha_uma_vez') : t('plano.sem_senha'))));
      if (p.adicionados.length) card.append(h('div', { class: 'linha' }, h('span', null, t('plano.dependencias')), h('b', null, String(p.adicionados.length))));
      if (p.pedeReinicio) card.append(h('div', { class: 'linha' }, h('span', null, t('geral.pede_reinicio')), h('b', null, t('geral.sim'))));
      for (const r of (p.requisitos || [])) card.append(aviso(t('requisitos.' + r.codigo, r.dados), r.nivel === 'forte' ? 'er' : 'info'));
      const doPerfil = (S.perfis.find(x => 'perfil:' + x.id === pl.origem) || {}).avisos || [];   // avisos do próprio plano pronto (ex.: virtualização na BIOS)
      for (const a of new Set([...doPerfil, ...p.avisos])) card.append(aviso(t('avisos.' + a)));
      for (const [a, b] of p.conflitos) card.append(aviso(t('previa.conflito', { a: nomeItem(a), b: nomeItem(b) }), 'er'));
      if (sel.includes('dnf-velocidade')) card.append(h('label', { class: 'linha' }, h('span', null, t('plano.conexoes')),
        h('input', { class: 'input', type: 'number', min: 1, max: 20, value: pl.params.conexoes, style: 'width:80px;height:30px', onchange: e => { pl.params.conexoes = Number(e.target.value); atualizar(); } })));
    }
    if (pl.ids.includes('avisos-atualizacao') && !pl.excluidos.has('avisos-atualizacao')) {
      const selD = h('select', { class: 'select', 'aria-label': t('avancado.param_aviso_dias'), style: 'height:30px;max-width:190px', onchange: e => { pl.params.avisoDias = Number(e.target.value); atualizar(); } },
        [5, 15, 30].map(d => h('option', { value: d }, t('avancado.dias', { n: d }))));
      selD.value = String(pl.params.avisoDias);
      card.append(h('label', { class: 'linha' }, h('span', null, nomeItem('avisos-atualizacao')), selD));
    }
    for (const id of pl.ids.filter(x => !pl.excluidos.has(x) && S.mapa.get(x)?.opcoes)) {   // menu de compilação de cada emulador do plano
      const o = S.mapa.get(id).opcoes;
      const selO = h('select', { class: 'select', 'aria-label': t('compilacao.titulo', { nome: nomeItem(id) }), style: 'height:30px;max-width:260px', onchange: e => { pl.params[o.param] = e.target.value; atualizar(); } },
        o.valores.map(v => h('option', { value: v }, t('compilacao.' + o.param + '.' + v))));
      selO.value = pl.params[o.param];
      card.append(h('label', { class: 'linha' }, h('span', null, nomeItem(id)), selO));
    }
    for (const id of pl.ids.filter(x => !pl.excluidos.has(x) && (S.mapa.get(x)?.parametros || []).includes('kernel'))) {
      const ks = (kernels || []).filter(k => !k.emUso);
      const selK = h('select', { class: 'select', 'aria-label': t('avancado.param_kernel'), style: 'height:30px;max-width:190px', onchange: e => { if (e.target.value) pl.params.kernel = e.target.value; else delete pl.params.kernel; atualizar(); } },
        h('option', { value: '' }, ks.length ? t('plano.escolher') : t('avancado.sem_kernels')), ks.map(k => h('option', { value: k.versao }, k.versao)));
      selK.value = pl.params.kernel || '';
      card.append(h('label', { class: 'linha' }, h('span', null, nomeItem(id)), selK));
    }
    card.append(h('hr'));
    const pol = h('select', { class: 'select', 'aria-label': t('plano.se_falhar'), style: 'height:32px', onchange: e => { politica = e.target.value; } },
      h('option', { value: 'parar' }, t('plano.se_falhar_parar')), h('option', { value: 'pular' }, t('plano.se_falhar_pular')));
    pol.value = politica;
    card.append(h('label', { class: 'linha' }, h('span', null, t('plano.se_falhar')), pol));
    const bloqueado = !p || !exe.length || p.conflitos.length > 0;
    card.append(h('div', { class: 'acoes' },
      botao(t('plano.aplicar_plano'), { classe: 'pri', icone: 'play', desativado: bloqueado, onclick: () => confirmarEExecutar({ acao: 'aplicar', ids: exe, params: pl.params, politica }) }),
      botao(t('plano.ver_previa'), { icone: 'terminal', desativado: !p, onclick: () => modal(t('previa.titulo'), corpoPrevia(p, 'aplicar'), [botao(t('geral.fechar'), { onclick: fecharModal })]) }),
      botao(t('plano.salvar'), { icone: 'save', desativado: !exe.length, onclick: () => dialogoSalvar(exe) }),
      h('div', { style: 'display:flex;gap:8px' },
        botao('JSON', { classe: 'sm', icone: 'download', desativado: !exe.length, onclick: () => exportar('json', exe) }),
        botao('.sh', { classe: 'sm', icone: 'download', desativado: !exe.length, onclick: () => exportar('sh', exe) }))));
    lateral.append(card);
  }

  async function exportar(formato, ids) {
    try { const r = await post('/api/plano/salvar', { nome: pl.nome, itens: ids, params: pl.params, formato }); toast(t('plano.salvo_em', { caminho: r.caminho })); }
    catch (e) { toast(textoErro(e), 'er'); }
  }
  function dialogoSalvar(ids) {
    const nome = h('input', { class: 'input', value: pl.nome || '', placeholder: t('plano.nome_placeholder'), style: 'width:100%' });
    modal(t('plano.salvar'), h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, h('label', { for: 'nome-plano' }, t('plano.nome')), nome),
      [botao(t('geral.cancelar'), { onclick: fecharModal }), botao(t('geral.salvar'), { classe: 'pri', onclick: async () => {
        try { pl.nome = nome.value.trim() || t('plano.sem_nome'); await post('/api/planos', { nome: pl.nome, itens: ids, params: pl.params }); fecharModal(); toast(t('plano.plano_salvo')); renderTitulo(); } catch (e) { toast(textoErro(e), 'er'); } } })]);
    nome.id = 'nome-plano'; nome.focus();
  }
  function renderTitulo() { const t1 = raiz.querySelector('h1'); if (t1) t1.textContent = pl.nome || t('plano.sem_nome'); }

  await atualizar();
}

import { h, icone, t } from '../dom.js';
import { get, post, textoErro } from '../api.js';
import { S, atualizarEstado, novoPlano, hardwareSemNvidia } from '../estado.js';
import { ir } from '../router.js';
import { anel, botao, chip, aviso, modal, fecharModal, toast, badge } from '../ui.js';
import { nomePerfil, nomeItem } from '../comum.js';
import { verificar, abrirAtualizar } from '../atualizacao.js';

const GPU = { amd: 'AMD', nvidia: 'NVIDIA', intel: 'Intel' };

export async function renderInicio(raiz) {
  raiz.append(h('div', { class: 'inicio' }, h('section', { id: 'ini-main' }), h('aside', { class: 'lateral', id: 'ini-lat' })));
  const main = raiz.querySelector('#ini-main'), lat = raiz.querySelector('#ini-lat');
  try { await atualizarEstado(); } catch (e) { toast(textoErro(e), 'er'); }
  const est = S.estado, amb = est && est.ambiente, hw = est && est.hardware;

  // chips do que foi detectado
  const chips = h('div', { class: 'chips' });
  if (amb) {
    chips.append(chip(null, amb.fedora ? `Fedora ${amb.fedora}${amb.atomic ? ' Atomic' : ''}` : (amb.nome || '—'), 'ok'));
    if (amb.desktop) chips.append(chip(t('inicio.desktop'), `${amb.desktop}${amb.sessao ? ' · ' + amb.sessao : ''}`));
    chips.append(chip(t('inicio.gpu'), hw && hw.gpus.length ? hw.gpus.map(g => GPU[g]).join(' + ') : t('inicio.nao_detectada')));
    chips.append(chip('Secure Boot', amb.secureBoot === null ? t('inicio.desconhecido') : (amb.secureBoot ? t('inicio.ligado') : t('inicio.desligado')), amb.secureBoot ? 'ok' : (amb.secureBoot === false ? 'wn' : null)));
  }
  main.append(chips, h('h1', null, t('inicio.titulo')), h('p', { class: 'sub' }, t('inicio.subtitulo')));
  if (amb && amb.atomic) main.append(h('div', { style: 'margin-bottom:16px' }, aviso(t('inicio.atomic'), 'info', 'info')));

  // Nova versão no GitHub? Consulta em segundo plano; falha ou GitHub fora do ar não aparecem para a pessoa.
  const gancho = h('div', null); main.append(gancho);
  verificar().then(i => { if (i.disponivel) gancho.replaceWith(h('div', { class: 'card atualizacao-aviso', style: 'display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px;padding:12px 16px;border-color:var(--ac)' }, icone('download'), h('span', { style: 'flex:1;min-width:200px' }, t('atualizacao.banner', { v: i.ultima.versao, atual: i.atual })), botao(t('atualizacao.ver'), { classe: 'pri sm', onclick: () => abrirAtualizar(i, raiz) }))); }).catch(() => {});

  // FAP série 1 ainda instalado? Avisa que foi descontinuada e leva à tela de remoção/backup.
  const gancho1 = h('div', null); main.append(gancho1);
  get('/api/serie1').then(i => { if (i.instalada) gancho1.replaceWith(h('div', { class: 'card serie1-aviso', style: 'display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px;padding:12px 16px;border-color:var(--wn)' }, icone('alert'), h('span', { style: 'flex:1;min-width:200px' }, t(i.versao ? 'serie1.banner' : 'serie1.banner_sem_versao', { v: i.versao })), botao(t('serie1.ver'), { classe: 'pri sm', onclick: () => ir('/serie1') }))); }).catch(() => {});

  // execução em andamento (o estado fica no servidor)
  try {
    const at = await get('/api/execucao-atual');
    if (at.id) main.append(h('div', { class: 'card execucao-ativa' }, icone('play'), h('span', null, t('inicio.execucao_ativa')), botao(t('inicio.acompanhar'), { classe: 'pri sm', onclick: () => ir('/executando/' + at.id) })));
  } catch { /* sem execução */ }

  const grade = h('div', { class: 'planos' });
  const envolve = h('div', { class: 'planos-wrap' }, grade);
  for (const p of S.perfis) {
    const ic = p.icone;
    grade.append(h('button', { class: 'card click plano-card', type: 'button', onclick: () => { if (p.rota) return ir(p.rota); if (!p.itens.length) { toast(t('inicio.sem_notebook'), 'info'); return ir('/avancado/notebooks'); } novoPlano(nomePerfil(p.id), p.itens, 'perfil:' + p.id); S.plano.desmarcados = p.opcionais || []; ir('/plano'); } },
      h('div', { class: 'ico' }, icone(ic, 'lg')), h('h3', null, nomePerfil(p.id)), h('p', { title: t(`perfis.${p.id}.desc`) }, t(`perfis.${p.id}.desc`)),
      h('div', { class: 'rod' }, h('span', null, p.rota ? t(`perfis.${p.id}.rodape`) : t('geral.itens', { n: p.itens.length })), icone('chevron', 'sm'))));
  }
  grade.append(h('button', { class: 'card click plano-card montar', type: 'button', onclick: () => { novoPlano('', [], 'montar'); ir('/montar'); } },
    h('div', { class: 'ico' }, icone('plus', 'lg')), h('h3', null, t('inicio.montar')), h('p', { title: t('inicio.montar_desc') }, t('inicio.montar_desc')), h('div', { class: 'rod' }, h('span', null, t('inicio.catalogo', { n: S.itens.filter(i => i.tipo !== 'consulta').length })), icone('chevron', 'sm'))));
  grade.append(h('button', { class: 'card click plano-card avancado', type: 'button', onclick: () => ir('/avancado') },
    h('div', { class: 'ico' }, icone('sliders', 'lg')), h('div', { class: 'txt' }, h('h3', null, t('inicio.avancado')), h('p', { title: t('inicio.avancado_desc') }, t('inicio.avancado_desc'))), icone('chevron')));
  main.append(envolve);

  // lateral: Seu Fedora hoje
  const ess = est && est.essencial;
  // "Seu Fedora hoje": o básico bem feito (antigo plano "Só deixar pronto"). O resumo está sempre disponível, concluído ou não.
  const resumoBtn = botao(t('inicio.resumo'), { classe: 'sm', icone: 'list', onclick: () => abrirResumo(ess) });
  lat.append(h('div', { class: 'card pad hoje' }, ess ? anel(ess.feitos, ess.total) : null,
    h('div', null, h('h3', null, t('inicio.hoje')), h('p', null, ess ? (ess.faltam.length ? t('inicio.hoje_faltam', { n: ess.faltam.length, total: ess.total }) : t('inicio.hoje_ok')) : t('inicio.desconhecido')),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, ess && ess.faltam.length > 0 && botao(t('inicio.resolver'), { classe: 'pri sm', onclick: () => { novoPlano(t('inicio.resolver_nome'), ess.faltam, 'essencial'); ir('/plano'); } }), ess && resumoBtn))));
  const salvos = blocoSalvos();   // carrega em paralelo; entra por último na lateral
  // Cartão de estado: ícone, título, selo que chega depois e um texto curto. Leva a uma sessão do modo avançado.
  const cartao = (icon, titulo, destino, sub) => {
    const tag = h('span', null), txt = h('p', null, sub);
    lat.append(h('button', { class: 'card click faixa', type: 'button', style: 'margin-top:0', onclick: () => ir(destino) }, h('div', { class: 'ico' }, icone(icon)), h('div', { class: 'txt' }, h('h3', null, titulo, ' ', tag), txt), icone('chevron')));
    return { tag, txt };
  };
  // Secure Boot: o que importa de relance (ligado? chave criada e cadastrada?)
  const sb = cartao('shield', t('inicio.sb_titulo'), '/avancado/secureboot', t('inicio.sb_curto'));
  const pintarSb = e => {
    if (e.secureBoot === null || e.secureBoot === undefined) { sb.tag.replaceWith(badge(t('inicio.desconhecido'))); return; }
    if (!e.secureBoot) { sb.tag.replaceWith(badge(t('inicio.sb_desligado'), 'ok', 'check')); sb.txt.textContent = t('inicio.sb_desligado_txt'); return; }
    const ok = e.chaveCadastrada === true;
    // Computador sem NVIDIA (nem driver NVIDIA instalado) e sem chave local: não há chave a criar, só o estado do Secure Boot.
    if (hardwareSemNvidia() && !e.driverNvidiaInstalado && !e.moduloNvidia && !e.chaveCriada && !ok && !e.pendente) { sb.tag.replaceWith(badge(t('inicio.sb_ligado_simples'), 'ok', 'check')); sb.txt.textContent = t('inicio.sb_ligado_simples_txt'); return; }
    sb.tag.replaceWith(badge(t(ok ? 'inicio.sb_ligado_ok' : e.chaveCriada && e.chaveCadastrada === null ? 'inicio.sb_verificar' : e.chaveCriada ? 'inicio.sb_cadastrar' : 'inicio.sb_ligado'), ok ? 'ok' : 'wn', ok ? 'check' : 'alert'));
    sb.txt.textContent = t(ok ? 'inicio.sb_ligado_ok_txt' : e.chaveCriada && e.chaveCadastrada === null ? 'inicio.sb_verificar_txt' : e.chaveCriada ? 'inicio.sb_cadastrar_txt' : 'inicio.sb_ligado_txt');
  };
  get('/api/secureboot').then(async e => {
    pintarSb(e);
    // Chave ilegível para o usuário comum: confere como administrador logo ao abrir, sem precisar clicar em nada.
  }).catch(() => {});
  // Placa de vídeo: para NVIDIA mostra em que passo do fluxo está; AMD/Intel só confirmam o driver aberto
  const gv = cartao('monitor', t('inicio.gv_titulo'), '/avancado/video', t('inicio.gv_curto'));
  if (hw && hw.gpus.includes('nvidia')) {
    get('/api/nvidia').then(e => {
      const ok = e.passo === 'extras', ruim = e.passo === 'bloqueada';
      gv.tag.replaceWith(badge(t('inicio.gv_nv_' + e.passo.replace('-', '_')), ok ? 'ok' : ruim ? 'er' : 'wn', ok ? 'check' : ruim ? 'x' : 'alert'));
      gv.txt.textContent = e.placa && e.placa.modelo ? (e.placa.modelo.match(/\[(GeForce[^\]]*|[^\]]*RTX[^\]]*)\]/) || [null, e.placa.modelo])[1] : t('inicio.gv_curto');
    }).catch(() => {});
  } else if (hw && hw.gpus.length) { gv.tag.replaceWith(badge(t('inicio.gv_livre'), 'ok', 'check')); gv.txt.textContent = hw.gpus.map(g => GPU[g]).join(' + '); }
  const eac = cartao('shield', t('eac.titulo'), '/eac', t('eac.curto')), eacTag = eac.tag, eacSub = eac.txt;
  // Alerta condicional: dois Flathub (sistema + usuário). Só aparece quando há o que corrigir.
  get('/api/flathub').then(f => { if (f.sistema && f.usuario) lat.insertBefore(h('button', { class: 'card click faixa alerta', type: 'button', style: 'margin-top:0;border-color:var(--wn)', onclick: () => ir('/avancado/primeiros-passos') }, h('div', { class: 'ico' }, icone('alert')), h('div', { class: 'txt' }, h('h3', null, t('inicio.flathub_dup')), h('p', null, t('inicio.flathub_dup_txt'))), icone('chevron')), lat.lastElementChild); }).catch(() => {});
  salvos.then(el => lat.append(el));
  // Verificação automática: o cartão já mostra se este computador atende, sem precisar abrir a tela.
  get('/api/eac').then(r => {
    const duros = r.requisitos.filter(q => q.soBios && q.estado === 'falhou').map(q => t(`eac.req.${q.id}.nome`));
    eacTag.replaceWith(duros.length ? badge(t('eac.hoje_nao_atende'), 'er', 'x') : badge(t('eac.hoje_atende', { passou: r.resumo.passou, total: r.resumo.total }), r.resumo.passou === r.resumo.total ? 'ok' : 'wn', 'check'));
    if (duros.length) eacSub.textContent = t('eac.hoje_falta', { lista: duros.join(', ') });
  }).catch(() => {});
}

// Resumo do que já está aplicado no Fedora e do que falta do básico.
function abrirResumo(ess) {
  if (!ess) return;
  const linhas = ess.itens.map(i => h('div', { class: 'linha', style: 'padding:6px 0;display:flex;justify-content:space-between;align-items:center;gap:12px' }, h('span', null, nomeItem(i.id)),
    i.feito === true ? badge(t('inicio.resumo_ok'), 'ok', 'check') : i.feito === false ? badge(t('inicio.resumo_falta'), 'wn', 'alert') : badge(t('inicio.resumo_nao_sei'))));
  modal(t('inicio.resumo_titulo'), h('div', null, h('p', { class: 'mu' }, t('inicio.resumo_explica', { feitos: ess.feitos, total: ess.total })), h('div', { class: 'card pad' }, linhas)),
    [ess.faltam.length > 0 && botao(t('inicio.resolver'), { classe: 'pri', onclick: () => { fecharModal(); novoPlano(t('inicio.resolver_nome'), ess.faltam, 'essencial'); ir('/plano'); } }), botao(t('geral.fechar'), { onclick: fecharModal })].filter(Boolean));
}

async function blocoSalvos() {
  const caixa = h('div', { class: 'card pad salvos' }, h('h3', null, t('inicio.salvos')));
  let lista = []; try { lista = (await get('/api/planos')).planos; } catch { /* vazio */ }
  if (!lista.length) caixa.append(h('p', { class: 'vazio' }, t('inicio.sem_salvos')));
  for (const p of lista) caixa.append(h('div', { class: 'salvo' },
    h('button', { class: 'nome', type: 'button', onclick: async () => { try { const o = await get('/api/planos/' + p.id); novoPlano(o.nome, o.itens, 'salvo', o.params); ir('/plano'); } catch (e) { toast(textoErro(e), 'er'); } } }, p.nome),
    badge(String(p.itens)),
    botao(null, { classe: 'ghost icon sm', icone: 'trash', aria: t('geral.apagar'), onclick: async () => { await post(`/api/planos/${p.id}/apagar`, {}); toast(t('inicio.apagado')); const novo = await blocoSalvos(); caixa.replaceWith(novo); } })));
  caixa.append(h('div', { style: 'margin-top:12px' }, botao(t('inicio.importar'), { classe: 'sm', icone: 'upload', onclick: dialogoImportar })));
  return caixa;
}

function dialogoImportar() {
  const area = h('textarea', { class: 'input mono', rows: 10, style: 'width:100%;height:auto;padding:10px', placeholder: '{ "formato": "fap-plano", … }' });
  const arq = h('input', { type: 'file', accept: '.json,application/json', onchange: async e => { const f = e.target.files[0]; if (f) area.value = await f.text(); } });
  modal(t('inicio.importar'), h('div', { style: 'display:flex;flex-direction:column;gap:12px' }, h('p', { class: 'mu' }, t('inicio.importar_desc')), arq, area),
    [botao(t('geral.cancelar'), { onclick: fecharModal }), botao(t('inicio.importar'), { classe: 'pri', onclick: async () => {
      try { const v = await post('/api/plano/importar', { texto: area.value }); fecharModal(); novoPlano(v.nome, v.itens, 'importado', v.params); ir('/plano'); } catch (e) { toast(textoErro(e), 'er'); } } })]);
}

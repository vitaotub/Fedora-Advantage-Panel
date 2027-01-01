import { h, icone, limpar, t, tn, definirSemNvidia } from '../dom.js';
import { get, post, textoErro } from '../api.js';
import { S, instalado, atualizarEstado, categoriaGpu } from '../estado.js';
import { ir } from '../router.js';
import { badge, botao, aviso, modal, fecharModal, toast } from '../ui.js';
import { cardMok } from './eac-mok.js';
import { nomeItem, descItem, riscoBadge, reinicioBadge, confirmarEExecutar } from '../comum.js';

const DETALHES = new Set(['sem-parametro-iommu', 'sem-assinatura', 'nao-pe', 'ilegivel', 'sem-imagem', 'sem-openssl', 'sem-permissao']);
const TOM = { passou: 'ok', falhou: 'er', 'nao-verificavel': 'wn' };
const ICO = { passou: 'check', falhou: 'x', 'nao-verificavel': 'info' };

// Lista completa das chaves locais (MOK): fica atrás de um botão, em popup, para não poluir a tela.
function abrirChaves(q) {
  const itens = (q.chaves || []).map(c => h('li', null, c.nome, c.qtd > 1 ? h('span', { class: 'mu' }, ` ×${c.qtd}`) : null));
  modal(t('eac.mok_popup_titulo'), h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
    h('p', null, t('eac.mok_popup_1')), h('p', { class: 'mu' }, t('eac.mok_popup_2')),
    h('b', null, t('eac.mok_popup_lista', { qtd: q.total, distintas: itens.length })),
    h('ul', { class: 'mono', style: 'margin:0;padding-left:18px;font-size:13px' }, itens),
    aviso(t('eac.mok_popup_honesto'), 'info', 'info')),
  botao(t('geral.fechar'), { onclick: fecharModal }));
}
const botaoChaves = q => botao(t('eac.mok_ver'), { classe: 'sm', icone: 'info', onclick: () => abrirChaves(q) });

// Este boot: veio pela entrada Fedora-EAC? Mostra os parâmetros que o EAC precisa e se estão valendo agora.
function abrirBoot(b) {
  const linha = q => h('li', { style: 'margin-bottom:8px' },
    h('code', { class: 'mono' }, q.arg), ' ',
    q.ativo === true ? badge(t('eac.boot_ativo'), 'ok', 'check') : q.ativo === false ? badge(t('eac.boot_inativo'), 'wn') : badge(t(q.noParametro ? 'eac.boot_no_cmdline' : 'eac.boot_fora_cmdline'), q.noParametro ? 'ok' : 'wn'),
    q.opcional ? h('span', { class: 'mu' }, ' ' + t('eac.boot_opcional')) : null,
    h('div', { class: 'mu' }, t('eac.boot_p.' + q.id)));
  modal(t('eac.boot_popup_titulo'), h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
    h('p', null, t(b.viaEntrada ? 'eac.boot_popup_via' : 'eac.boot_popup_nao')),
    h('b', null, t('eac.boot_popup_params')), h('ul', { style: 'margin:0;padding-left:18px;font-size:13px;list-style:none' }, b.parametros.map(linha)),
    h('b', null, t('eac.boot_popup_diff')), h('p', { class: 'mu' }, t('eac.boot_popup_diff_txt')),
    aviso(t('eac.boot_popup_honesto'), 'info', 'info')),
  botao(t('geral.fechar'), { onclick: fecharModal }));
}

// Explicação completa sobre NVIDIA e EAC (só informação: o FAP não instala kernel nem driver por aqui).
function abrirNvidia(cat) {
  const sec = (tit, txt) => h('div', null, h('b', null, t(tit)), h('p', { class: 'mu', style: 'margin:4px 0 0' }, t(txt)));
  modal(t('eac.nv_popup_titulo'), h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
    h('p', null, t('eac.nv_popup_1')),
    cat === 'hibrido' ? sec('eac.nv_hib_titulo', 'eac.nv_hib_txt') : null,
    sec('eac.nv_pq_titulo', 'eac.nv_pq_txt'),
    h('b', null, t('eac.nv_op_titulo')),
    h('ul', { style: 'margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px' }, ['a', 'b', 'c', 'd'].map(k => h('li', null, h('b', null, t(`eac.nv_op_${k}`)), h('div', { class: 'mu' }, t(`eac.nv_op_${k}_txt`))))),
    aviso(t('eac.nv_kernel'), 'wn', 'alert'),
    aviso(t('eac.nv_honesto'), 'info', 'info')),
  botao(t('geral.fechar'), { onclick: fecharModal }));
}

export async function renderEac(raiz) {
  raiz.append(h('button', { class: 'voltar', type: 'button', onclick: () => ir('/inicio') }, icone('back', 'sm'), t('geral.voltar')),
    h('div', { class: 'cab' }, h('div', null, h('h1', null, t('eac.titulo')), h('p', null, t('eac.subtitulo')))));
  const corpo = h('div', { style: 'display:flex;flex-direction:column;gap:16px' }); raiz.append(corpo);
  corpo.append(h('p', { class: 'mu' }, t('geral.carregando')));
  let r; try { r = await get('/api/eac'); } catch (e) { limpar(corpo); corpo.append(aviso(textoErro(e), 'er')); return; }
  const mokEst = await get('/api/mok').catch(() => null);   // chaves MOK: se falhar, o resto da tela continua igual
  limpar(corpo);
  const recarregar = () => { limpar(raiz); renderEac(raiz); };
  const cat = categoriaGpu();
  const temNvidia = cat === 'nvidia' || cat === 'hibrido' || !!(mokEst && mokEst.nvidiaAkmod);
  definirSemNvidia(cat === 'sem-nvidia' && !(mokEst && mokEst.nvidiaAkmod));   // certeza de AMD/Intel: nada de NVIDIA na tela

  const b = r.boot;
  const todos = r.requisitos, passou = r.resumo.passou, total = r.resumo.total;
  const duros = todos.filter(q => q.soBios && q.estado === 'falhou');
  const mokLocal = todos.find(q => q.variante === 'mok-local');

  // ---- Ajustes do FAP ----
  // O kexec agora vai dentro da entrada de boot; 'eac-kexec' é o arquivo antigo (todos os boots) e só aparece se uma versão anterior o aplicou.
  const AJUSTES = ['eac-entrada-boot', 'eac-entrada-padrao', ...(instalado('eac-kexec') === true ? ['eac-kexec'] : [])];
  const faltam = AJUSTES.filter(id => instalado(id) !== true);
  const aplicados = AJUSTES.filter(id => instalado(id) === true);
  const entradaIncerta = instalado('eac-entrada-boot') === null;
  const verificarEntrada = async () => {
    try { const x = await post('/api/eac/verificar-entrada', {}); toast(t(x.existe === true ? 'eac.verif_sim' : x.existe === false ? 'eac.verif_nao' : 'eac.verif_ind'), x.existe === true ? 'ok' : 'info'); }
    catch (e) { toast(textoErro(e), 'er'); return; }
    await atualizarEstado().catch(() => {}); limpar(raiz); renderEac(raiz);
  };
  const rodar = (acao, ids) => confirmarEExecutar({ acao, ids, titulo: t(acao === 'desfazer' ? 'eac.desfazer_modal' : 'eac.aplicar_modal'), forcarConfirmacao: true });
  const linhaAjuste = id => {
    const ok = instalado(id) === true, incerto = instalado(id) === null;
    return h('div', { class: 'linha-ajuste' }, h('div', { class: 'corpo' },
      h('div', { class: 'nome' }, nomeItem(id), ok ? badge(t('geral.ja_instalado'), 'ok', 'check') : (incerto ? badge(t('eac.nao_verificado'), 'wn') : badge(t('eac.nao_aplicado'), 'wn')), riscoBadge(S.mapa.get(id)), reinicioBadge(S.mapa.get(id))),
      h('div', { class: 'desc' }, descItem(id))),
      ok ? botao(t('geral.desfazer'), { classe: 'sm', icone: 'undo', onclick: () => rodar('desfazer', [id]) }) : botao(t('geral.aplicar'), { classe: 'sm', icone: 'shield', onclick: () => rodar('aplicar', [id]) }));
  };

  // ---- 1. Resumo: quantos requisitos, o que fazer, em que boot estamos ----
  const veredito = duros.length
    ? aviso(t('eac.veredito_hw', { lista: duros.map(q => t(`eac.req.${q.id}.nome`) + (q.id === 'tpm' && q.detalhe && q.detalhe !== 'sem-tpm' ? ` (${q.detalhe})` : '')).join(', ') }), 'er', 'x')
    : (passou === total ? h('p', { style: 'margin:0' }, t('eac.veredito_ok')) : h('p', { style: 'margin:0' }, t(mokLocal && !faltam.length ? 'eac.veredito_mok' : 'eac.veredito_corrigivel_curto')));
  const resumo = h('div', { class: 'card pad', style: 'display:flex;flex-direction:column;gap:12px' },
    h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' }, h('h2', { style: 'margin:0;font-size:18px' }, t('eac.requisitos', { passou, total })),
      b && (b.viaEntrada ? badge(t('eac.boot_via'), 'ok', 'check') : badge(t('eac.boot_normal'), 'wn'))),
    veredito,
    b && h('p', { class: 'mu', style: 'margin:0' }, t(b.viaEntrada ? 'eac.boot_via_txt' : (r.contexto && r.contexto.entradaExiste ? 'eac.boot_normal_existe' : 'eac.boot_normal_txt')), ' ',
      botao(t('eac.boot_ver'), { classe: 'sm quebra', icone: 'info', onclick: () => abrirBoot(b) })),
    h('p', { class: 'mu', style: 'margin:0;font-size:13px' }, t('eac.nao_garantia_curta')));

  // ---- 2. NVIDIA (só quando há NVIDIA): explicação curta + botão para a tela de informações ----
  const avisoNv = temNvidia && aviso(h('div', { style: 'display:flex;flex-direction:column;gap:8px;align-items:flex-start' },
    h('b', null, t(cat === 'hibrido' ? 'eac.nv_titulo_hib' : 'eac.nv_titulo')), h('span', null, t(cat === 'hibrido' ? 'eac.nv_aviso_hib' : 'eac.nv_aviso')),
    botao(t('eac.nv_botao'), { classe: 'sm quebra', icone: 'info', onclick: () => abrirNvidia(cat === 'hibrido' ? 'hibrido' : 'nvidia') })), 'wn', 'alert');

  // ---- 3. Requisitos: os atendidos ficam compactos; os que falham mostram o que fazer ----
  const abrirMok = () => { const d = document.getElementById('mok-det'); if (d) d.open = true; const c = document.getElementById('mok-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const linhaReq = q => {
    const falhou = q.estado !== 'passou';
    const det = q.variante === 'mok-local' ? null : (q.detalhe && h('span', { class: 'mono', style: 'font-size:12px;color:var(--mu)' }, DETALHES.has(q.detalhe) ? t('eac.det.' + q.detalhe) : (q.id === 'modulos-assinados' ? t(String(q.detalhe).includes('/') ? 'eac.det_modulos' : 'eac.det_modulos_ok', { n: q.detalhe }) : q.detalhe)));
    return h('div', { class: 'req', style: falhou ? '' : 'padding:10px 16px' },
      h('span', { class: 'st ' + q.estado }, icone(ICO[q.estado], 'sm')),
      h('div', { class: 'corpo' },
        h('div', { class: 'nome' }, t(`eac.req.${q.id}.nome`), badge(t('eac.estado.' + q.estado), TOM[q.estado]), q.corrigivel && falhou && badge(t('eac.fap_corrige'), 'ac'), q.soBios && falhou && badge(t('eac.so_bios'), 'wn'), !falhou && det),
        falhou && h('div', { class: 'desc', style: 'color:var(--tx)' }, t(`eac.como.${q.id}${q.variante ? '-' + q.variante : ''}`)),
        falhou && det && h('div', { class: 'desc mono' }, det.textContent),
        q.variante === 'mok-local' && h('div', { class: 'desc', style: 'display:flex;gap:8px;flex-wrap:wrap' }, botaoChaves(q), botao(t('eac.mok_gerenciar'), { classe: 'sm', icone: 'shield', onclick: abrirMok })),
        h('details', { class: 'explica', style: 'margin-top:4px' }, h('summary', { style: 'font-weight:400;font-size:13px;color:var(--mu)' }, t('eac.o_que_e')), h('div', { class: 'desc' }, t(`eac.req.${q.id}.desc`)))));
  };
  const GRUPOS = [['eac.grupo_hw', ['tpm', 'secure-boot', 'measured-boot']], ['eac.grupo_assin', ['kernel-assinado', 'modulos-assinados', 'mok-conhecidas']], ['eac.grupo_boot', null]];
  const usados = new Set(GRUPOS.flatMap(g => g[1] || []));
  const grupoReq = ([tit, ids]) => {
    const lst = todos.filter(q => ids ? ids.includes(q.id) : !usados.has(q.id));
    return lst.length ? h('div', null, h('h3', { style: 'margin:0 0 6px;font-size:14px;color:var(--mu)' }, t(tit)), h('div', { class: 'card itens' }, lst.map(linhaReq))) : null;
  };
  const listaReq = h('div', { style: 'display:flex;flex-direction:column;gap:14px' }, GRUPOS.map(grupoReq));

  // ---- 4. Corrigir: um botão principal; o resto fica em "opções avançadas" ----
  const cardFix = h('div', { class: 'card pad', style: 'display:flex;flex-direction:column;gap:12px' },
    h('h3', { style: 'margin:0' }, t('eac.corrigir')), h('p', { class: 'mu', style: 'margin:0' }, t('eac.corrigir_desc')),
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' },
      botao(t('eac.corrigir_tudo'), { classe: 'pri', icone: 'shield', desativado: !faltam.length, onclick: () => rodar('aplicar', faltam) }),
      !faltam.length && badge(t('eac.corrigir_feito'), 'ok', 'check')),
    entradaIncerta && aviso(h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('span', null, t('eac.entrada_incerta')),
      botao(t('eac.verificar_entrada'), { classe: 'sm quebra', icone: 'shield', onclick: verificarEntrada })), 'info', 'info'),
    h('p', { class: 'mu', style: 'margin:0' }, t('eac.entrada_atualizar')),
    h('details', { class: 'explica' }, h('summary', null, t('eac.avancado')),
      h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
        // As duas correções (entrada separada e entrada padrão) já são aplicadas pelo "Corrigir tudo"; só o ajuste antigo do kexec, se existir, aparece aqui.
        instalado('eac-kexec') === true && h('div', { class: 'card itens' }, linhaAjuste('eac-kexec')),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
          botao(t('eac.desfazer_botao'), { icone: 'undo', desativado: !aplicados.length, onclick: () => rodar('desfazer', aplicados) }),
          botao(t('eac.remover_entrada'), { icone: 'trash', desativado: instalado('eac-entrada-boot') === false, onclick: () => rodar('desfazer', ['eac-entrada-boot', 'eac-entrada-padrao']) })),
        h('p', { class: 'mu', style: 'margin:0' }, t('eac.remover_entrada_desc')),
        !aplicados.length && h('p', { class: 'vazio', style: 'margin:0' }, t('eac.desfazer_nada')),
        h('p', { class: 'mu', style: 'margin:0' }, t('eac.desfazer_so_fap')),
        h('div', null, h('b', null, t('eac.desfazer_sai')), h('ul', { style: 'margin:4px 0 8px;padding-left:18px;color:var(--mu)' }, h('li', null, t('eac.desfazer_sai_entrada')), ...(instalado('eac-kexec') === true ? [h('li', null, t('eac.desfazer_sai_kexec'))] : []))),
        h('div', null, h('b', null, t('eac.desfazer_fica')), h('p', { class: 'mu', style: 'margin:4px 0 8px' }, t('eac.desfazer_fica_txt'))),
        aviso(t('eac.desfazer_reinicio'), 'info', 'info'))));

  // ---- 5. Chaves MOK: recolhido quando só há chaves conhecidas; aberto quando há algo a resolver ----
  const cMok = cardMok(mokEst, recarregar);
  const mokAberto = !!(mokEst && mokEst.lido && mokEst.chaves && mokEst.chaves.some(c => c.removivel));
  const blocoMok = cMok && h('details', { class: 'card pad explica', id: 'mok-det', open: mokAberto || (mokLocal && mokLocal.estado !== 'passou') },
    h('summary', { style: 'margin:0' }, t('eac.mok_secao')), h('div', { style: 'margin-top:12px' }, cMok));

  // ---- 6. Módulos externos: só se existirem ----
  const mods = r.modulos;
  const blocoMods = mods && mods.length ? h('details', { class: 'card pad explica' }, h('summary', { style: 'margin:0' }, t('eac.modulos'), ' (', String(mods.length), ')'),
    h('div', { style: 'margin-top:12px;display:flex;flex-direction:column;gap:10px' }, aviso(t('eac.modulos_aviso')), h('table', { class: 'tabela' }, h('thead', null, h('tr', null, h('th', null, t('eac.modulo')), h('th', null, t('eac.assinante')))),
      h('tbody', null, mods.map(m => h('tr', null, h('td', { class: 'mono' }, m.nome), h('td', null, m.assinante || t('eac.sem_assinatura')))))))) : null;

  const cardPronto = passou === total ? h('div', { class: 'card pad', style: 'display:flex;flex-direction:column;gap:10px' }, h('h3', { style: 'margin:0' }, t('eac.pronto_titulo')), h('p', { class: 'mu', style: 'margin:0' }, t('eac.pronto_txt')),
    botao(t('eac.pronto_botao'), { icone: 'chevron', onclick: () => ir('/avancado/jogos') })) : null;

  corpo.append(...[resumo, avisoNv, listaReq, cardFix, blocoMok, blocoMods, cardPronto].filter(Boolean),
    h('p', { class: 'mu', style: 'margin:0;font-size:13px' }, h('b', null, t('eac.servico') + ': '), t('eac.servico_desc')));
}

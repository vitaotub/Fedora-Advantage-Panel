import { h, icone, limpar, t } from '../dom.js';
import { get, post, textoErro } from '../api.js';
import { S, instalado, atualizarEstado } from '../estado.js';
import { ir } from '../router.js';
import { badge, botao, aviso, modal, fecharModal, toast } from '../ui.js';
import { cardMok } from './eac-mok.js';
import { nomeItem, descItem, riscoBadge, reinicioBadge, confirmarEExecutar } from '../comum.js';

const DETALHES = new Set(['sem-assinatura', 'nao-pe', 'ilegivel', 'sem-imagem', 'sem-openssl', 'sem-permissao']);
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

export async function renderEac(raiz) {
  raiz.append(h('button', { class: 'voltar', type: 'button', onclick: () => ir('/inicio') }, icone('back', 'sm'), t('geral.voltar')),
    h('div', { class: 'cab' }, h('div', null, h('h1', null, t('eac.titulo')), h('p', null, t('eac.subtitulo')))));
  const corpo = h('div'); raiz.append(corpo);
  corpo.append(h('p', { class: 'mu' }, t('geral.carregando')));
  let r; try { r = await get('/api/eac'); } catch (e) { limpar(corpo); corpo.append(aviso(textoErro(e), 'er')); return; }
  const mokEst = await get('/api/mok').catch(() => null);   // chaves MOK: se falhar, o resto da tela continua igual
  limpar(corpo);
  const recarregar = () => { limpar(raiz); renderEac(raiz); };

  const b = r.boot;
  const cardBoot = b && h('div', { class: 'card pad', style: 'display:flex;flex-direction:column;gap:10px' },
    h('h3', null, t('eac.boot_titulo'), ' ', b.viaEntrada ? badge(t('eac.boot_via'), 'ok', 'check') : badge(t('eac.boot_normal'), 'wn')),
    h('p', { class: 'mu' }, t(b.viaEntrada ? 'eac.boot_via_txt' : (r.contexto && r.contexto.entradaExiste ? 'eac.boot_normal_existe' : 'eac.boot_normal_txt'))),
    botao(t('eac.boot_ver'), { classe: 'sm', icone: 'info', onclick: () => abrirBoot(b) }));
  const corrigiveis = [...new Set(r.requisitos.filter(x => x.corrigivel && x.estado !== 'passou').map(x => x.corrigivel))];
  const lista = h('div', { class: 'card itens' }, r.requisitos.map(q => h('div', { class: 'req' },
    h('span', { class: 'st ' + q.estado }, icone(ICO[q.estado], 'sm')),
    h('div', { class: 'corpo' },
      h('div', { class: 'nome' }, t(`eac.req.${q.id}.nome`), badge(t('eac.estado.' + q.estado), TOM[q.estado]), q.corrigivel && q.estado !== 'passou' && badge(t('eac.fap_corrige'), 'ac'), q.soBios && q.estado !== 'passou' && badge(t('eac.so_bios'), 'wn')),
      h('div', { class: 'desc' }, t(`eac.req.${q.id}.desc`)),
      q.estado !== 'passou' && h('div', { class: 'desc', style: 'color:var(--tx)' }, t(`eac.como.${q.id}${q.variante ? '-' + q.variante : ''}`)),
      q.variante === 'mok-local' ? h('div', { class: 'desc' }, botaoChaves(q)) : (q.detalhe && h('div', { class: 'desc mono' }, DETALHES.has(q.detalhe) ? t('eac.det.' + q.detalhe) : (q.id === 'modulos-assinados' ? t(String(q.detalhe).includes('/') ? 'eac.det_modulos' : 'eac.det_modulos_ok', { n: q.detalhe }) : q.detalhe)))))));

  const mods = r.modulos;
  const cardMods = h('div', { class: 'card pad', style: 'display:flex;flex-direction:column;gap:10px' }, h('h3', null, t('eac.modulos')),
    mods === null ? h('p', { class: 'vazio' }, t('eac.modulos_indisponivel')) :
    (mods.length ? [aviso(t('eac.modulos_aviso')), h('table', { class: 'tabela' }, h('thead', null, h('tr', null, h('th', null, t('eac.modulo')), h('th', null, t('eac.assinante')))),
      h('tbody', null, mods.map(m => h('tr', null, h('td', { class: 'mono' }, m.nome), h('td', null, m.assinante || t('eac.sem_assinatura'))))))] : h('p', { class: 'vazio' }, t('eac.modulos_nenhum'))));

  // ---- Ajustes do FAP: tudo o que o FAP muda por causa do EAC, com estado e botão individual, aplicar o que falta e desfazer tudo ----
  // O kexec agora vai dentro da entrada de boot; 'eac-kexec' é o arquivo antigo (todos os boots) e só aparece se uma versão anterior o aplicou.
  const AJUSTES = ['eac-entrada-boot', ...(instalado('eac-kexec') === true ? ['eac-kexec'] : [])];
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
  const cardFix = h('div', { class: 'card pad', style: 'display:flex;flex-direction:column;gap:12px' },
    h('h3', null, t('eac.corrigir')), h('p', { class: 'mu' }, t('eac.corrigir_desc')),
    h('div', { class: 'card itens' }, AJUSTES.map(linhaAjuste)),
    entradaIncerta && aviso(h('div', { style: 'display:flex;flex-direction:column;gap:8px' }, h('span', null, t('eac.entrada_incerta')),
      botao(t('eac.verificar_entrada'), { classe: 'sm quebra', icone: 'shield', onclick: verificarEntrada })), 'info', 'info'),
    aviso(t('eac.entrada_atualizar'), 'info', 'info'),
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
      botao(t('eac.aplicar_faltam'), { classe: 'pri', icone: 'shield', desativado: !faltam.length, onclick: () => rodar('aplicar', faltam) }),
      botao(t('eac.desfazer_botao'), { icone: 'undo', desativado: !aplicados.length, onclick: () => rodar('desfazer', aplicados) }),
      botao(t('eac.remover_entrada'), { icone: 'trash', desativado: instalado('eac-entrada-boot') === false, onclick: () => rodar('desfazer', ['eac-entrada-boot']) })),
    h('p', { class: 'mu' }, t('eac.remover_entrada_desc')),
    !aplicados.length && h('p', { class: 'vazio' }, t('eac.desfazer_nada')),
    h('p', { class: 'mu' }, t('eac.desfazer_so_fap')),
    h('details', { class: 'explica' }, h('summary', null, t('eac.desfazer_resumo')), h('p', { class: 'mu' }, t('eac.desfazer_intro')),
      h('div', null, h('b', null, t('eac.desfazer_sai')), h('ul', { style: 'margin:4px 0 8px;padding-left:18px;color:var(--mu)' }, h('li', null, t('eac.desfazer_sai_entrada')), ...(instalado('eac-kexec') === true ? [h('li', null, t('eac.desfazer_sai_kexec'))] : []))),
      h('div', null, h('b', null, t('eac.desfazer_fica')), h('p', { class: 'mu', style: 'margin:4px 0 8px' }, t('eac.desfazer_fica_txt'))),
      aviso(t('eac.desfazer_reinicio'), 'info', 'info')));

  // Quando o EAC estiver pronto, o caminho natural é a sessão de Jogos (os apps não pertencem a esta tela).
  const cardPronto = h('div', { class: 'card pad', style: 'display:flex;flex-direction:column;gap:10px' }, h('h3', null, t('eac.pronto_titulo')), h('p', { class: 'mu' }, t('eac.pronto_txt')),
    botao(t('eac.pronto_botao'), { icone: 'chevron', onclick: () => ir('/avancado/jogos') }));
  const duros = r.requisitos.filter(q => q.soBios && q.estado === 'falhou');
  const mokLocal = r.requisitos.find(q => q.variante === 'mok-local');
  const veredito = duros.length
    ? aviso(t('eac.veredito_hw', { lista: duros.map(q => t(`eac.req.${q.id}.nome`) + (q.id === 'tpm' && q.detalhe && q.detalhe !== 'sem-tpm' ? ` (${q.detalhe})` : '')).join(', ') }), 'er', 'x')
    : mokLocal ? null : (r.resumo.passou === r.resumo.total ? aviso(t('eac.veredito_ok'), 'info', 'check') : aviso(t('eac.veredito_corrigivel'), 'info', 'info'));
  corpo.append(h('div', { style: 'margin-bottom:16px;display:flex;flex-direction:column;gap:10px' }, veredito, mokLocal && aviso(h('div', { style: 'display:flex;flex-direction:column;gap:8px;align-items:flex-start' }, h('span', null, t('eac.mok_local', { qtd: mokLocal.total })), h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, botaoChaves(mokLocal), botao(t('eac.mok_gerenciar'), { classe: 'sm', icone: 'shield', onclick: () => { const c = document.getElementById('mok-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }))), 'er', 'x'), aviso(h('div', { style: 'display:flex;flex-direction:column;gap:2px' }, h('b', null, t('eac.nao_garantia')), h('span', null, t('eac.nao_garantia_2')), h('span', null, t('eac.nao_garantia_3'))), 'info', 'info')),
    h('div', { class: 'eac-layout' },
      h('div', null, h('h2', { style: 'margin-bottom:10px;font-size:15px' }, t('eac.requisitos', { passou: r.resumo.passou, total: r.resumo.total }), b && b.viaEntrada && h('span', { style: 'margin-left:8px' }, badge(t('eac.boot_via'), 'ok', 'check'))), lista,
        h('div', { class: 'card pad', style: 'margin-top:16px' }, h('h3', { style: 'margin-bottom:6px' }, t('eac.servico')), h('p', { class: 'mu' }, t('eac.servico_desc'))),
        h('div', { style: 'margin-top:16px' }, cardPronto)),
      h('div', { style: 'display:flex;flex-direction:column;gap:16px' }, cardBoot, cardMok(mokEst, recarregar), cardFix, cardMods)));
}

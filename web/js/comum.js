import { h, icone, t } from './dom.js';
import { post, textoErro } from './api.js';
import { S, previa } from './estado.js';
import { badge, botao, modal, fecharModal, toast, aviso } from './ui.js';
import { ir } from './router.js';

export const nomeItem = id => { const k = `itens.${id}.nome`; const v = t(k); return v === k ? id : v; };
export const descItem = id => { const v = t(`itens.${id}.desc`); return v === `itens.${id}.desc` ? '' : v; };
export const nomePerfil = id => t(`perfis.${id}.nome`);

export function origemBadge(it) {
  if (it.mecanismo === 'flatpak' || it.origem === 'flatpak') return badge('Flatpak', 'ac');
  if (it.origem === 'copr') return badge('COPR', 'wn');
  if (it.origem === 'repo-fabricante') return badge(t('origem.repo'), 'wn');
  if (it.mecanismo === 'dnf') return badge('RPM');
  return null;
}
export function riscoBadge(it) {
  if (it.perigoso) return badge(t('risco.perigoso'), 'er', 'alert');
  if (it.risco === 'alto') return badge(t('risco.alto'), 'er', 'alert');
  if (it.risco === 'medio') return badge(t('risco.medio'), 'wn');
  return null;
}
export const reinicioBadge = it => (it.reinicio ? badge(t('geral.pede_reinicio'), 'wn', 'restart') : null);

// Prévia + confirmação (obrigatória antes de qualquer remoção ou item de risco) + execução.
export async function confirmarEExecutar({ acao, ids, params, politica, titulo, forcarConfirmacao }) {
  let p;
  try { p = await previa(acao, ids, params); } catch (e) { toast(textoErro(e), 'er'); return; }
  if (p.bloqueios.length || p.conflitos.length) { mostrarProblemas(p); return; }
  const risco = p.fases.some(f => f.perigoso || f.risco === 'alto');
  if (!(acao === 'desfazer' || risco || forcarConfirmacao)) return executar({ acao, ids, params, politica });
  const ok = h('input', { type: 'checkbox', id: 'cf-risco' });
  const go = botao(t(acao === 'desfazer' ? 'geral.desfazer' : 'geral.aplicar'), { classe: 'pri', icone: 'play', desativado: acao === 'desfazer' || risco, onclick: () => { fecharModal(); executar({ acao, ids, params, politica }); } });
  ok.addEventListener('change', () => { go.disabled = !ok.checked; });
  modal(titulo || t('previa.titulo'), corpoPrevia(p, acao, (acao === 'desfazer' || risco) && h('label', { class: 'switch', style: 'margin-top:14px' }, ok, h('span', null, t('previa.entendo')))), [botao(t('geral.cancelar'), { onclick: fecharModal }), go]);
}
export const origemExec = { caminho: '' };
export async function executar({ acao, ids, params, politica }) {
  { const c = location.hash.replace(/^#/, ''); if (c && !c.startsWith('/executando')) origemExec.caminho = c; }
  try { const r = await post('/api/executar', { ids, acao, params, politica }); ir('/executando/' + r.id); }
  catch (e) { if (e.dados && (e.dados.bloqueios || e.dados.conflitos)) mostrarProblemas(e.dados); else toast(textoErro(e), 'er'); }
}
// Prévia em linguagem simples: o que será feito, o que vem junto e o que merece atenção.
// Os comandos ficam recolhidos em "Detalhes técnicos" para quem quiser conferir.
export function corpoPrevia(p, acao, rodape) {
  const comCmd = p.fases.filter(f => f.comandos.length), auto = new Set(p.adicionados.map(a => a.id));
  return h('div', { class: 'previa' },
    p.fases.length > 0 && h('p', { class: 'prev-resumo' }, t(acao === 'desfazer' ? 'previa.resumo_desfazer' : 'previa.resumo_aplicar')),
    p.fases.map(f => { const d = descItem(f.id); return h('div', { class: 'prev-item' }, h('h3', null, nomeItem(f.id), auto.has(f.id) && badge(t('previa.incluido'), 'ac'), riscoBadge(S.mapa.get(f.id)), reinicioBadge(S.mapa.get(f.id))), d && h('p', { class: 'mu' }, d)); }),
    acao === 'desfazer' && p.impacto === null && h('div', { style: 'margin-bottom:10px' }, aviso(t('previa.impacto_indisponivel'), 'info', 'info')),
    p.impacto && p.impacto.extras.length > 0 && h('div', { style: 'margin-bottom:10px' }, aviso(t('previa.tambem_sai', { lista: p.impacto.extras.join(', ') }), 'er')),
    (p.requisitos || []).map(r => h('div', { style: 'margin-bottom:8px' }, aviso(t('requisitos.' + r.codigo, r.dados), r.nivel === 'forte' ? 'er' : 'info'))),
    // Cada aviso mostra só o rótulo curto; o texto completo abre ao clicar.
    p.avisos.map(a => h('details', { class: 'aviso-det' }, h('summary', null, icone('alert', 'sm'), h('span', null, t('avisos_curto.' + a)), h('small', null, t('previa.saiba_mais'))), h('p', null, t('avisos.' + a)))),
    comCmd.length > 0 && h('details', { class: 'explica', style: 'margin-top:12px' }, h('summary', null, t('previa.tecnico')), h('p', { class: 'mu' }, t('previa.tecnico_nota')),
      comCmd.map(f => h('div', { class: 'prev-item' }, h('b', null, nomeItem(f.id)), f.comandos.map(c => h('div', { class: 'cmd' + (c.startsWith('# root') ? ' root' : '') }, c.replace(/^# root\n/, '')))))),
    rodape);
}
export function mostrarProblemas(p) {
  modal(t('previa.problemas'), h('div', { style: 'display:flex;flex-direction:column;gap:10px' },
    (p.bloqueios || []).map(b => aviso(`${nomeItem(b.id)}: ${t('bloqueios.' + b.motivo)}`, 'er')),
    (p.conflitos || []).map(([a, b]) => aviso(t('previa.conflito', { a: nomeItem(a), b: nomeItem(b) }), 'er'))), [botao(t('geral.fechar'), { onclick: fecharModal })]);
}

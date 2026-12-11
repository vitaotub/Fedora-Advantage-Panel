import { h, icone, limpar, t } from './dom.js';

export function botao(texto, o = {}) {
  return h('button', { class: 'btn ' + (o.classe || ''), type: 'button', onclick: o.onclick, disabled: o.desativado, title: o.titulo, 'aria-label': o.aria },
    o.icone && icone(o.icone, o.sm ? 'sm' : ''), texto && h('span', null, texto));
}
export const badge = (texto, tom, ic) => h('span', { class: 'badge ' + (tom || '') }, ic && icone(ic, 'sm'), texto);
export const chip = (rotulo, valor, tom) => h('span', { class: 'chip' }, tom && h('span', { class: 'dot ' + tom }), rotulo && h('span', null, rotulo), h('b', null, valor));
export function aviso(texto, tom, ic) { return h('div', { class: 'aviso ' + (tom || ''), role: 'note' }, icone(ic || 'alert'), h('div', null, texto)); }

export function anel(feitos, total) {
  const R = 38, C = 2 * Math.PI * R, frac = total ? feitos / total : 0, NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 92 92');
  for (const [cls, off] of [['trk', 0], ['val', C * (1 - frac)]]) {
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('class', cls); c.setAttribute('cx', 46); c.setAttribute('cy', 46); c.setAttribute('r', R);
    c.setAttribute('stroke-dasharray', C.toFixed(2)); c.setAttribute('stroke-dashoffset', off.toFixed(2)); s.appendChild(c);
  }
  return h('div', { class: 'ring' + (feitos === total ? ' ok' : ''), role: 'img', 'aria-label': `${feitos}/${total}` }, s, h('span', null, `${feitos}/${total}`));
}
export const barra = (frac, tom) => h('div', { class: 'bar ' + (tom || ''), role: 'progressbar', 'aria-valuenow': Math.round(frac * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: `width:${Math.round(frac * 100)}%` }));

let abertoModal = null;
export function modal(titulo, corpo, acoes) {
  fecharModal();
  const fechar = () => fecharModal();
  const el = h('div', { class: 'scrim', onclick: e => { if (e.target === el) fechar(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
      h('header', null, h('h2', null, titulo), botao(null, { classe: 'ghost icon sm', icone: 'x', onclick: fechar, aria: t('geral.fechar') })),
      h('div', { class: 'corpo' }, corpo),
      acoes && h('footer', null, acoes)));
  document.body.appendChild(el); abertoModal = el;
  const k = e => { if (e.key === 'Escape') { fechar(); document.removeEventListener('keydown', k); } }; document.addEventListener('keydown', k);
  return { fechar };
}
export function fecharModal() { if (abertoModal) { abertoModal.remove(); abertoModal = null; } }

let temporizador;
export function toast(texto, tom) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const el = h('div', { class: 'toast ' + (tom || ''), role: 'status' }, texto); document.body.appendChild(el);
  clearTimeout(temporizador); temporizador = setTimeout(() => el.remove(), tom === 'er' ? 7000 : 3800);
}
export { limpar };

// Atualização do FAP pelo GitHub: verificação e o diálogo de atualizar (só roda depois do clique).
import { h, t } from './dom.js';
import { get, post, textoErro } from './api.js';
import { botao, aviso, modal, fecharModal, toast } from './ui.js';
import { limpar } from './dom.js';

export const verificar = (forcar = false) => get('/api/atualizacao' + (forcar ? '?forcar=1' : ''));

export function abrirAtualizar(info, raiz) {
  const u = info.ultima;
  const go = botao(t('atualizacao.atualizar'), { classe: 'pri', icone: 'play', onclick: async () => {
    go.disabled = true; go.textContent = t('atualizacao.atualizando');
    try {
      const r = await post('/api/atualizar', { tag: u.tag });
      fecharModal(); limpar(raiz);
      raiz.append(h('div', { class: 'card pad', style: 'max-width:640px;margin:48px auto;text-align:center' },
        h('h2', null, t(r.simulado ? 'atualizacao.simulado' : 'atualizacao.pronto', { v: u.versao })), h('p', { class: 'mu' }, t('atualizacao.reabrir'))));
    } catch (e) { fecharModal(); toast(textoErro(e), 'er'); }
  } });
  modal(t('atualizacao.disponivel', { v: u.versao }), h('div', null,
    h('p', { class: 'mu' }, t('atualizacao.de_para', { atual: info.atual, v: u.versao })),
    u.notas && h('div', null, h('h4', { style: 'margin:12px 0 6px' }, t('atualizacao.novidades')), h('pre', { class: 'log mono', style: 'max-height:220px;overflow:auto;white-space:pre-wrap' }, u.notas)),
    aviso(t('atualizacao.aviso'), 'info', 'info')),
    [botao(t('geral.cancelar'), { onclick: fecharModal }), go]);
}

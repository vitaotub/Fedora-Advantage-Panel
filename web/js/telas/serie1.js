// FAP série 1 (descontinuada): mostra se ela está instalada, remove só o aplicativo antigo e leva ao backup.
import { h, icone, limpar, t } from '../dom.js';
import { get, post, textoErro } from '../api.js';
import { ir } from '../router.js';
import { botao, aviso, modal, fecharModal, toast } from '../ui.js';

// Botão que abre a página do backup no navegador padrão (a janela do FAP entrega links externos ao xdg-open).
export const linkBackup = (url, classe = 'sm') => h('a', { class: 'btn ' + classe, href: url, target: '_blank', rel: 'noopener noreferrer' }, icone('download', 'sm'), h('span', null, t('serie1.backup_botao')));

export async function renderSerie1(raiz) {
  raiz.append(h('button', { class: 'voltar', type: 'button', onclick: () => ir('/inicio') }, icone('back', 'sm'), t('geral.voltar')),
    h('div', { class: 'cab' }, h('div', null, h('h1', null, t('serie1.titulo')), h('p', null, t('serie1.subtitulo')))));
  const corpo = h('div', { class: 'serie1' }); raiz.append(corpo);
  corpo.append(h('p', { class: 'mu' }, t('geral.carregando')));
  let r; try { r = await get('/api/serie1'); } catch (e) { limpar(corpo); corpo.append(aviso(textoErro(e), 'er')); return; }
  limpar(corpo);

  const lista = k => h('ul', null, t('serie1.' + k).split('|').map(x => h('li', null, x)));
  const backup = h('div', { class: 'card pad', style: 'display:flex;flex-direction:column;gap:10px' },
    h('h3', null, t('serie1.backup_titulo')), h('p', { class: 'mu' }, t('serie1.backup_desc')),
    h('div', null, linkBackup(r.backup, 'pri')), h('p', { class: 'mu', style: 'font-size:12px;margin:0' }, t('serie1.backup_nota')));

  if (!r.instalada) {
    corpo.append(aviso(t('serie1.nao_encontrada'), 'ok', 'check'), h('div', { style: 'margin-top:16px' }, backup));
    return;
  }

  const remover = botao(t('serie1.remover'), { classe: 'perigo', icone: 'trash', onclick: abrirRemover });
  corpo.append(aviso(t(r.versao ? 'serie1.encontrada' : 'serie1.encontrada_sem_versao', { v: r.versao }), 'wn'),
    h('div', { class: 'duas-col', style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-top:16px;align-items:start' },
      h('div', { style: 'display:flex;flex-direction:column;gap:16px' },
        h('div', { class: 'card pad' }, h('h3', null, t('serie1.porque_titulo')), h('p', { class: 'mu' }, t('serie1.porque'))),
        h('div', { class: 'card pad' }, h('h3', null, t('serie1.remove_titulo')), lista('remove'),
          h('details', { class: 'explica' }, h('summary', null, t('serie1.encontrados')), h('div', { class: 'desc mono' }, r.itens.map(i => h('div', null, i.caminho))))),
        h('div', { class: 'card pad' }, h('h3', null, t('serie1.fica_titulo')), lista('fica'))),
      h('div', { style: 'display:flex;flex-direction:column;gap:16px' },
        h('div', { class: 'card pad', style: 'display:flex;flex-direction:column;gap:10px;border-color:var(--er)' }, h('h3', null, t('serie1.remover_titulo')), h('p', { class: 'mu' }, t('serie1.remover_desc')), h('div', null, remover)),
        backup)));

  function abrirRemover() {
    const ok = h('input', { type: 'checkbox', id: 's1-ok' });
    const go = botao(t('serie1.confirmar'), { classe: 'perigo', icone: 'trash', desativado: true, onclick: async () => {
      go.disabled = true; go.textContent = t('serie1.removendo');
      try {
        const x = await post('/api/serie1/remover', { confirmar: true });
        fecharModal(); limpar(corpo);
        corpo.append(h('div', { class: 'card pad', style: 'max-width:640px;margin:32px auto;text-align:center' },
          h('h2', null, t(x.simulado ? 'serie1.simulado' : 'serie1.pronto')), h('p', { class: 'mu' }, t(x.simulado ? 'serie1.simulado_desc' : 'serie1.pronto_desc')),
          h('div', { style: 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:12px' }, botao(t('serie1.ir_inicio'), { classe: 'pri', onclick: () => ir('/inicio') }), linkBackup(r.backup))));
      } catch (e) { fecharModal(); toast(textoErro(e), 'er'); }
    } });
    ok.addEventListener('change', () => { go.disabled = !ok.checked; });
    modal(t('serie1.remover_titulo'), h('div', null, aviso(t('serie1.antes'), 'er', 'x'),
      h('label', { class: 'switch', style: 'margin-top:14px;display:flex' }, ok, h('span', null, t('serie1.entendo')))),
      [botao(t('geral.cancelar'), { onclick: fecharModal }), go]);
  }
}

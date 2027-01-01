// Chaves MOK na tela do EAC: ver o que cada chave é, pedir a remoção das que atrapalham, restaurar e cancelar.
// O navegador só envia impressões digitais (SHA1) e a senha provisória; quem decide o que pode ser removido é o helper.
import { h, t, tn } from '../dom.js';
import { post, textoErro } from '../api.js';
import { ir } from '../router.js';
import { badge, botao, aviso, modal, fecharModal, toast } from '../ui.js';

const TOM_PERIGO = { alto: 'er', medio: 'wn', baixo: 'ok', nenhum: 'ok' };
const curto = fp => fp ? fp.match(/.{2}/g).join(':').toUpperCase() : '—';

// Janela com tudo sobre UMA chave: o que é, o que acontece se for removida e os dados técnicos do certificado.
function abrirDetalhes(c) {
  const linha = (k, v) => v ? [h('dt', null, k), h('dd', { class: 'mono', style: 'word-break:break-all' }, v)] : [];
  modal(t('mok.det_titulo', { nome: c.nome }), h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
    h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, badge(t('mok.classe.' + c.classe), c.conhecida ? 'ok' : 'wn'), !c.conhecida && badge(t('mok.perigo.' + c.perigo), TOM_PERIGO[c.perigo])),
    h('p', null, tn('mok.oque.' + c.classe)),
    !c.conhecida && h('div', null, h('b', null, t('mok.se_remover')), h('p', { class: 'mu', style: 'margin:4px 0 0' }, tn('mok.risco.' + c.classe))),
    c.emUso && c.emUso.length ? aviso(t('mok.em_uso', { lista: c.emUso.join(', ') }), 'er', 'x') : null,
    c.nvidia && !(c.emUso && c.emUso.length) ? aviso(t('mok.nvidia_instalado'), 'wn', 'alert') : null,
    c.conhecida && aviso(t('mok.conhecida_manter'), 'info', 'check'),
    h('b', null, t('mok.det_tecnico')),
    h('dl', { style: 'margin:0;display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:13px' },
      linha(t('mok.det_assunto'), c.assunto), linha(t('mok.det_emissor'), c.emissor), linha(t('mok.det_validade'), c.validade), linha('SHA1', curto(c.sha1)))),
  botao(t('geral.fechar'), { onclick: fecharModal }));
}

// Passo a passo da tela azul do firmware (MokManager), depois que o pedido foi feito.
function abrirPassos(tipo) {
  modal(t('mok.passos_titulo.' + tipo), h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
    aviso(t('mok.passos_intro.' + tipo), 'ok', 'check'),
    h('ol', { style: 'margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px' }, [1, 2, 3, 4, 5, 6].map(n => h('li', null, t(`mok.passos.${tipo}.${n}`)))),
    aviso(t('mok.passos_cancelar'), 'info', 'info')),
  botao(t('geral.fechar'), { onclick: fecharModal }));
}

// Pede a senha provisória (duas vezes) e chama a ação. `extra` aparece acima dos campos.
function pedirSenha({ titulo, extra, botaoTxt, url, corpo, aoConcluir, podeEnviar }) {
  const s1 = h('input', { class: 'input', type: 'password', autocomplete: 'off', maxlength: 16, placeholder: t('sb.senha'), 'aria-label': t('sb.senha') });
  const s2 = h('input', { class: 'input', type: 'password', autocomplete: 'off', maxlength: 16, placeholder: t('sb.senha2'), 'aria-label': t('sb.senha2') });
  const msg = h('p', { class: 'mu', style: 'margin:8px 0 0;min-height:1.4em' });
  const go = botao(botaoTxt, { classe: 'pri', icone: 'shield', onclick: async () => {
    const a = s1.value;
    if (podeEnviar && !podeEnviar()) return;
    if (!/^[A-Za-z0-9]{8,16}$/.test(a)) { msg.textContent = t('erros.SENHA_MOK'); return; }
    if (a !== s2.value) { msg.textContent = t('sb.senhas_diferentes'); return; }
    go.disabled = true;
    try { await post(url, { ...corpo(), senha: a }); s1.value = s2.value = ''; fecharModal(); aoConcluir(); }
    catch (err) { go.disabled = false; msg.textContent = textoErro(err); }
  } });
  modal(titulo, h('div', { style: 'display:flex;flex-direction:column;gap:12px' }, extra, h('p', { class: 'mu', style: 'margin:0' }, t('mok.senha_desc')),
    h('div', { style: 'display:grid;gap:8px' }, s1, s2), msg), [botao(t('geral.cancelar'), { onclick: fecharModal }), go]);
  setTimeout(() => s1.focus(), 50);
  return go;
}

// Confirmação da remoção: escolha das chaves, riscos de cada uma e, se houver risco alto, um aceite explícito.
function abrirRemocao(est, recarregar) {
  const removiveis = est.chaves.filter(c => c.removivel);
  const sel = new Set(removiveis.filter(c => c.perigo !== 'alto').map(c => c.sha1));   // as de risco alto começam desmarcadas
  const lista = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
  const alerta = h('div');
  const aceite = h('input', { type: 'checkbox', onchange: () => atualizar() });
  const aceiteLinha = h('label', { style: 'display:flex;gap:8px;align-items:flex-start' }, aceite, h('span', null, tn('mok.aceite')));
  let go;
  const altas = () => removiveis.filter(c => sel.has(c.sha1) && c.perigo === 'alto');
  function atualizar() {
    const a = altas();
    alerta.replaceChildren(...(a.length ? [aviso(h('div', { style: 'display:flex;flex-direction:column;gap:6px' },
      h('b', null, t('mok.alto_titulo')), h('span', null, tn('mok.alto_txt')), a.some(c => c.nvidia) ? h('span', null, t('mok.alto_nvidia')) : null,
      a.some(c => c.nvidia) ? botao(t('mok.abrir_video'), { classe: 'sm', onclick: () => { fecharModal(); ir('/avancado/video'); } }) : null), 'er', 'x')] : []));
    aceiteLinha.style.display = a.length ? 'flex' : 'none';
    if (!a.length) aceite.checked = false;
    if (go) go.disabled = !sel.size || (a.length > 0 && !aceite.checked);
  }
  removiveis.forEach(c => lista.append(h('label', { class: 'card pad', style: 'display:flex;gap:10px;align-items:flex-start;padding:10px' },
    h('input', { type: 'checkbox', checked: sel.has(c.sha1), onchange: e => { e.target.checked ? sel.add(c.sha1) : sel.delete(c.sha1); atualizar(); } }),
    h('div', { style: 'min-width:0;flex:1' },
      h('div', null, h('b', null, c.nome), ' ', badge(t('mok.classe.' + c.classe), 'wn'), ' ', badge(t('mok.perigo.' + c.perigo), TOM_PERIGO[c.perigo])),
      h('div', { class: 'mu', style: 'font-size:13px' }, tn('mok.risco_curto.' + c.classe)),
      c.emUso.length ? h('div', { style: 'font-size:13px;color:var(--er)' }, t('mok.em_uso', { lista: c.emUso.join(', ') })) : null))));
  const extra = h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
    h('p', { style: 'margin:0' }, t('mok.remover_intro')), lista, alerta, aceiteLinha,
    aviso(t('mok.remover_geral'), 'wn', 'alert'), aviso(t('mok.remover_tpm'), 'wn', 'alert'), aviso(t('mok.remover_backup'), 'info', 'info'));
  go = pedirSenha({ titulo: t('mok.remover_titulo'), extra, botaoTxt: t('mok.remover_botao'), url: '/api/mok/remover',
    corpo: () => ({ fps: [...sel] }), podeEnviar: () => sel.size > 0 && (altas().length === 0 || aceite.checked),
    aoConcluir: () => { toast(t('mok.remover_ok'), 'ok'); recarregar(); abrirPassos('remover'); } });
  atualizar();
}

function abrirRestauracao(est, alvo, recarregar) {
  const so = est.backups.filter(b => alvo.includes(b.sha1));
  const aguardando = so.some(b => b.status === 'aguardando-remocao');
  pedirSenha({ titulo: t('mok.restaurar_titulo'),
    extra: h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, h('p', { style: 'margin:0' }, t('mok.restaurar_intro')),
      h('ul', { style: 'margin:0;padding-left:18px' }, so.map(b => h('li', null, b.nome))), aviso(t('mok.restaurar_eac'), 'wn', 'alert'),
      aguardando && aviso(t('mok.restaurar_pendente'), 'info', 'info')),
    botaoTxt: t('mok.restaurar_botao'), url: '/api/mok/restaurar', corpo: () => ({ fps: so.map(b => b.sha1) }),
    aoConcluir: () => { toast(t('mok.restaurar_ok'), 'ok'); recarregar(); abrirPassos('restaurar'); } });
}

async function cancelarPedidos(recarregar) {
  try { await post('/api/mok/cancelar', {}); toast(t('mok.cancelar_ok'), 'ok'); } catch (e) { toast(textoErro(e), 'er'); }
  recarregar();
}

export function cardMok(est, recarregar) {
  if (!est) return null;
  const corpo = h('div', { class: 'card pad', id: 'mok-card', style: 'display:flex;flex-direction:column;gap:12px' }, h('h3', null, t('mok.titulo')));
  if (!est.lido) { corpo.append(h('p', { class: 'mu' }, t('mok.ilegivel'))); return corpo; }
  const removiveis = est.chaves.filter(c => c.removivel), conhecidas = est.chaves.filter(c => c.conhecida);
  corpo.append(h('p', { class: 'mu', style: 'margin:0' }, t('mok.intro')));
  if (est.secureBoot === false) corpo.append(aviso(t('mok.sb_desligado'), 'info', 'info'));
  if (!est.chaves.length) corpo.append(h('p', { class: 'vazio' }, t('mok.nenhuma')));
  else {
    corpo.append(h('p', { style: 'margin:0' }, t('mok.resumo', { total: est.chaves.length, conhecidas: conhecidas.length, outras: est.chaves.length - conhecidas.length })));
    corpo.append(h('div', { class: 'card itens' }, est.chaves.map(c => h('div', { class: 'linha-ajuste' }, h('div', { class: 'corpo' },
      h('div', { class: 'nome' }, c.nome, badge(t('mok.classe.' + c.classe), c.conhecida ? 'ok' : 'wn', c.conhecida ? 'check' : null),
        !c.conhecida && badge(t('mok.perigo.' + c.perigo), TOM_PERIGO[c.perigo]), c.emUso.length ? badge(t('mok.badge_uso'), 'er') : null),
      h('div', { class: 'desc' }, tn('mok.oque_curto.' + c.classe))),
      botao(t('mok.detalhes'), { classe: 'sm', icone: 'info', onclick: () => abrirDetalhes(c) })))));
  }
  if (est.semImpressao) corpo.append(aviso(t('mok.sem_impressao'), 'wn', 'alert'));
  if (removiveis.length) {
    corpo.append(aviso(t('mok.explica_eac'), 'info', 'info'),
      botao(t('mok.remover_btn', { qtd: removiveis.length }), { classe: 'pri quebra', icone: 'trash', onclick: () => abrirRemocao(est, recarregar) }));
  } else if (est.chaves.length) corpo.append(aviso(t('mok.so_conhecidas'), 'ok', 'check'));
  if (est.backups.length) {
    const pend = est.backups.some(b => b.status.startsWith('aguardando'));
    const restauraveis = est.backups.filter(b => b.status === 'removida' || b.status === 'aguardando-remocao');
    corpo.append(h('h4', { style: 'margin:6px 0 0' }, t('mok.removidas_titulo')), h('p', { class: 'mu', style: 'margin:0' }, t('mok.removidas_desc')),
      h('div', { class: 'card itens' }, est.backups.map(b => h('div', { class: 'linha-ajuste' }, h('div', { class: 'corpo' },
        h('div', { class: 'nome' }, b.nome, badge(t('mok.status.' + b.status), b.status === 'removida' ? 'ok' : 'wn')),
        h('div', { class: 'desc' }, t('mok.classe.' + b.classe) + (b.quando ? ' · ' + new Date(b.quando).toLocaleDateString() : ''))),
        b.status === 'aguardando-restauracao' ? null : botao(t('mok.restaurar'), { classe: 'sm quebra', icone: 'undo', onclick: () => abrirRestauracao(est, [b.sha1], recarregar) })))),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
        restauraveis.length > 1 && botao(t('mok.restaurar_todas'), { classe: 'quebra', icone: 'undo', onclick: () => abrirRestauracao(est, restauraveis.map(b => b.sha1), recarregar) }),
        pend && botao(t('mok.cancelar_pedidos'), { classe: 'quebra', icone: 'x', onclick: () => cancelarPedidos(recarregar) }),
        pend && botao(t('mok.ver_passos'), { classe: 'quebra', icone: 'info', onclick: () => abrirPassos(est.backups.some(b => b.status === 'aguardando-restauracao') ? 'restaurar' : 'remover') })));
  }
  return corpo;
}

export { abrirDetalhes };

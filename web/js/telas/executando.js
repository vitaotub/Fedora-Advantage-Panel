import { h, icone, limpar, t } from '../dom.js';
import { post, textoErro } from '../api.js';
import { S, atualizarEstado } from '../estado.js';
import { ir, trava } from '../router.js';
import { badge, botao, barra, aviso, toast, modal } from '../ui.js';
import { nomeItem, confirmarEExecutar, executar, origemExec } from '../comum.js';

const MAX_LOG = 1500;

export async function renderExecutando(raiz, [id]) {
  if (!/^[0-9a-f]{16}$/.test(id || '')) return ir('/inicio');
  const M = { acao: 'aplicar', itens: [], status: {}, n: 0, total: 0, atual: '', log: [], fim: null, erro: null, parando: false };
  const topo = h('div', { class: 'card topo-exec' }), lista = h('div', { class: 'card lista-passos' }), fimEl = h('div'), voltarEl = h('div'), logEl = h('pre', { class: 'log mono', tabindex: 0 });
  const detalhes = h('details', null, h('summary', null, icone('chevron', 'sm chev'), t('exec.detalhes')), h('div', { style: 'margin-top:10px' }, logEl));
  raiz.append(h('div', { class: 'exec' }, h('div', { class: 'cab', style: 'margin:0' }, h('h1', null, t('exec.titulo'))), topo, lista, fimEl, voltarEl, detalhes));

  // Enquanto roda, a pessoa fica nesta tela (sair no meio de um dnf/akmods pode deixar o sistema pela metade).
  trava.ativa = true; trava.aviso = () => toast(t('exec.trava'), 'er');
  const es = new EventSource(`/api/execucoes/${id}/eventos`);
  es.onmessage = e => { aplicarEvento(JSON.parse(e.data)); desenhar(); };
  es.onerror = () => { es.close(); trava.ativa = false; if (!M.fim && !M.erro) { M.erro = { codigo: 'ERRO' }; desenhar(); } };
  const sair = () => { es.close(); trava.ativa = false; };
  window.addEventListener('hashchange', () => { if (!trava.ativa) es.close(); }, { once: true });

  function aplicarEvento(ev) {
    switch (ev.ev) {
      case 'inicio': M.acao = ev.acao || 'aplicar'; M.itens = ev.itens; M.total = ev.total; for (const i of ev.itens) M.status[i] = 'pend'; break;
      case 'item': M.status[ev.id] = 'ativo'; break;
      case 'passo': M.n = ev.n; M.atual = nomeItem(ev.id); M.log.push({ e: false, l: '$ ' + String(ev.descricao || '').replace(/\s+/g, ' ').slice(0, 300) }); break;   // sob a barra só o nome do que está sendo feito; o comando vai para o log
      case 'log': {
        const mm = /^FAP-DOWNLOAD-MANUAL (https:\/\/[\w.\/-]+)$/.exec(ev.linha || '');
        if (mm) {
          const u = mm[1];
          modal(t('exec.manual_titulo'), h('div', null, h('p', null, t('exec.manual_texto')), h('p', null, h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, u))),
            botao(t('exec.manual_abrir'), { onclick: () => window.open(u, '_blank', 'noopener,noreferrer') }));
        }
        M.log.push({ e: ev.canal === 'err', l: ev.linha }); if (M.log.length > MAX_LOG) M.log.splice(0, 300);
        break;
      }
      case 'item-ok': M.status[ev.id] = 'ok'; break;
      case 'passo-falhou': M.status[ev.id] = 'er'; break;
      case 'item-falhou': M.status[ev.id] = 'er'; M.log.push({ e: true, l: ev.motivo || '' }); break;
      case 'fim': M.fim = ev; M.atual = ''; sair(); atualizarEstado().catch(() => {}); break;
      case 'bloqueado': M.erro = { codigo: 'BLOQUEADO' }; sair(); break;
      case 'erro': M.erro = { codigo: ev.codigo === 'autorizacao' ? 'autorizacao' : 'ERRO', mensagem: ev.mensagem }; sair(); break;
      case 'parando': M.parando = true; M.parandoOk = true; break;
      case 'parado': M.parando = false; M.parado = true; break;
    }
  }

  function desenhar() {
    limpar(topo); limpar(lista); limpar(fimEl); limpar(voltarEl);
    const concluido = !!(M.fim || M.erro);
    topo.append(
      h('div', { class: 'passo' }, h('b', null, M.erro ? t('exec.falhou') : (M.fim ? t('exec.concluido') : t('exec.passo', { n: M.n, total: M.total }))), h('span', null, M.total ? `${Math.round((M.fim ? 1 : M.n / M.total) * 100)}%` : '')),
      barra(M.total ? (M.fim ? 1 : Math.max(0, (M.n - 1) / M.total)) : 0, M.erro || (M.fim && M.fim.resultado.falhou.length) ? 'er' : (M.fim ? 'ok' : '')),
      h('div', { class: 'cmd-atual mono' }, M.atual),
      ...(concluido ? [] : [h('div', { class: 'opcoes' },
        botao(M.parando ? t('exec.parando') : t('exec.parar_apos'), { classe: 'sm', icone: 'stop', desativado: M.parando, onclick: async () => { M.parando = true; desenhar(); try { await post(`/api/execucoes/${id}/parar`, {}); } catch (e) { toast(textoErro(e), 'er'); } } }),
        h('span', { class: 'mu' }, t('exec.nao_perturbe'))),
        ...(M.parando ? [h('p', { class: 'mu' }, t(M.parandoOk ? 'exec.parando_ok' : 'exec.parando_msg'))] : [])]));
    for (const i of M.itens) {
      const st = M.status[i] || 'pend';
      lista.append(h('div', { class: 'lp ' + st }, h('span', { class: 'st' }, st === 'ok' ? icone('check', 'sm') : (st === 'er' ? icone('x', 'sm') : null)), h('span', { class: 'nome' }, nomeItem(i))));
    }
    if (M.erro) fimEl.append(h('div', { class: 'card fim-card' }, h('div', { class: 'tit' }, h('span', { class: 'ico er' }, icone('alert', 'lg')), h('div', null, h('h2', null, t('exec.nao_concluiu')), h('p', { class: 'mu' }, M.erro.codigo === 'autorizacao' ? t('execucao.autorizacao') : (t('erros.' + M.erro.codigo) !== 'erros.' + M.erro.codigo ? t('erros.' + M.erro.codigo) : M.erro.mensagem || '')))),
      ));
    // Itens que agendam o reinício sozinhos (driver NVIDIA): no lugar do "terminou" com botões de voltar, avisa que o computador reinicia.
    if (M.fim && M.fim.reinicioAuto) { fimEl.append(cartaoReinicioAuto()); }
    else if (M.fim) fimEl.append(resumoFinal());
    // Depois de tudo (resumo, avisos, desfazer) e logo antes do log: os botões para sair desta tela, em destaque.
    if (concluido && !(M.fim && M.fim.reinicioAuto)) voltarEl.append(h('div', { class: 'voltar-bloco' }, h('p', { class: 'mu' }, t('exec.sair_aqui')), h('div', { class: 'acoes' }, botaoVoltar(true), voltaDiferente() && botao(t('exec.voltar_inicio'), { onclick: () => ir('/inicio') }))));
    logEl.replaceChildren(...M.log.map(x => h('div', { class: x.e ? 'e' : '' }, x.l)));
    logEl.scrollTop = logEl.scrollHeight;
  }

  let alvoReinicio = 0, relogio = null;
  function cartaoReinicioAuto() {
    const min = M.fim.reinicioAuto, r = M.fim.resultado;
    if (!alvoReinicio) alvoReinicio = Date.now() + min * 60000;
    const contagem = h('p', { class: 'mono', style: 'font-size:22px;margin:8px 0' });
    const tick = () => { const s = Math.max(0, Math.round((alvoReinicio - Date.now()) / 1000)); contagem.textContent = t('exec.reinicio_auto_contagem', { tempo: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }); };
    tick(); clearInterval(relogio); relogio = setInterval(() => { if (!contagem.isConnected) return clearInterval(relogio); tick(); }, 1000);
    return h('div', { class: 'card fim-card' },
      h('div', { class: 'tit' }, h('span', { class: 'ico wn' }, icone('restart', 'lg')), h('div', null, h('h2', null, t('exec.reinicio_auto_titulo', { min })), h('p', { class: 'mu' }, t('exec.reinicio_auto_txt')))),
      contagem,
      (r.falhou.length > 0 || r.pulados.length > 0) && aviso(t('exec.reinicio_auto_falhas'), 'wn', 'alert'),
      h('p', { class: 'mu', style: 'font-size:13px;margin:0' }, t('exec.reinicio_auto_cancelar')));
  }

  function resumoFinal() {
    const r = M.fim.resultado, tudo = !r.falhou.length && !r.pulados.length;
    const refazer = [...r.falhou, ...r.pulados];
    const desfazivel = M.acao === 'aplicar' ? r.ok.filter(i => S.mapa.get(i) && S.mapa.get(i).temDesfazer) : [];
    return h('div', { class: 'card fim-card' },
      h('div', { class: 'tit' }, h('span', { class: 'ico ' + (tudo ? 'ok' : 'wn') }, icone(tudo ? 'check' : 'alert', 'lg')),
        h('div', null, h('h2', null, tudo ? t('exec.tudo_certo') : t('exec.parcial')), h('p', { class: 'mu' }, t('exec.resumo', { ok: r.ok.length, falhou: r.falhou.length, pulados: r.pulados.length })))),
      M.fim.pedeReinicio && aviso(t('execucao.reinicie'), 'info', 'restart'),
      r.ok.length > 0 && h('div', null, h('h3', { style: 'margin-bottom:8px' }, t('exec.o_que_mudou')), h('div', { class: 'mudou' }, r.ok.map(i => badge(nomeItem(i), 'ok', 'check')))),
      r.falhou.length > 0 && h('div', null, h('h3', { style: 'margin-bottom:8px' }, t('exec.o_que_falhou')), h('div', { class: 'mudou' }, r.falhou.map(i => badge(nomeItem(i), 'er', 'x')))),
      h('div', { class: 'acoes' },
        refazer.length > 0 && botao(t('exec.tentar_de_novo'), { classe: 'pri', icone: 'refresh', onclick: () => executar({ acao: M.acao, ids: refazer, params: S.plano ? S.plano.params : {}, politica: 'parar' }) }),
        desfazivel.length > 0 && botao(t('exec.desfazer_tudo'), { classe: 'perigo', icone: 'undo', onclick: () => confirmarEExecutar({ acao: 'desfazer', ids: desfazivel, params: S.plano ? S.plano.params : {}, politica: 'pular', titulo: t('exec.desfazer_titulo') }) }),
        ));
  }
  const voltaDiferente = () => !!origemExec.caminho && origemExec.caminho !== '/inicio';
  const botaoVoltar = pri => voltaDiferente() ? botao(t('geral.voltar'), { classe: pri ? 'pri' : '', icone: 'back', onclick: () => ir(origemExec.caminho) }) : botao(t('exec.voltar_inicio'), { classe: pri ? 'pri' : '', onclick: () => ir('/inicio') });
  desenhar();
}

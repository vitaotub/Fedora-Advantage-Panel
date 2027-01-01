import { h, icone, limpar, t, tn, definirSemNvidia } from '../dom.js';
import { get, post, textoErro, sessao } from '../api.js';
import { S, hardwareSemNvidia, previa, instalado, atualizarEstado, SEL, carregarSelecao, salvarSelecao, alternarSelecao, limparSelecao } from '../estado.js';
import { ir } from '../router.js';
import { badge, botao, modal, fecharModal, toast, aviso, seletorDias } from '../ui.js';
import { nomeItem, descItem, origemBadge, riscoBadge, reinicioBadge, confirmarEExecutar, corpoPrevia } from '../comum.js';
import { hwPresente } from './montar.js';
import { linkBackup } from './serie1.js';
import { verificar, abrirAtualizar } from '../atualizacao.js';

// Sessões do modo avançado (como no FAP 1): cada item do manifesto declara a sua em `sessao`.
const GRUPOS = [['primeiros-passos', 'layers'], ['codecs', 'film'], ['secureboot', 'shield'], ['eac', 'shield'], ['video', 'monitor'], ['notebooks', 'laptop'], ['dispositivos', 'cpu'], ['desempenho', 'settings'],
  ['casa-escritorio', 'home'], ['aplicativos', 'grid'], ['jogos', 'gamepad'], ['diagnostico', 'pulse'], ['sobre', 'book']];
let busca = '', mostrarTudo = false, modoDes = false;
const SELD = new Set();   // itens marcados para desfazer em lote (só na memória: nunca sobrevive ao fechar a tela)

export async function renderAvancado(raiz, [grupo]) {
  grupo = GRUPOS.some(g => g[0] === grupo) ? grupo : 'primeiros-passos';
  let nv = null;   // estado do fluxo NVIDIA (/api/nvidia)
  const nav = h('nav', { class: 'adv-nav', 'aria-label': t('avancado.grupos') }), corpo = h('div');
  const sw = h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: mostrarTudo, onchange: e => { mostrarTudo = e.target.checked; desenhar(); } }), h('span', null, t('avancado.mostrar_tudo')));
  const swDes = h('label', { class: 'switch', title: t('avancado.modo_des_dica') }, h('input', { type: 'checkbox', checked: modoDes, onchange: e => { modoDes = e.target.checked; SELD.clear(); desenhar(); } }), h('span', null, t('avancado.modo_des')));
  const campo = h('input', { class: 'input', type: 'search', placeholder: t('avancado.buscar', { n: S.itens.length }), value: busca, 'aria-label': t('geral.buscar'), oninput: e => { busca = e.target.value.trim().toLowerCase(); desenhar(); } });
  raiz.append(h('button', { class: 'voltar', type: 'button', onclick: () => ir('/inicio') }, icone('back', 'sm'), t('geral.voltar')),
    h('div', { class: 'cab' }, h('div', null, h('h1', null, t('avancado.titulo')), h('p', null, t('avancado.subtitulo')))),
    h('div', { class: 'adv-layout' }, nav, h('div', null, h('div', { class: 'adv-topo' }, h('div', { class: 'field' }, icone('search', 'sm'), campo), sw, swDes), corpo)));

  // Hardware e drivers: só o que este computador tem, a menos que a pessoa peça para ver tudo. Na busca, tudo aparece.
  const visivel = it => it.grupo !== 'hardware' || it.sessao === 'notebooks' || mostrarTudo || hwPresente(it);   // Notebooks: todos os modelos aparecem; o que não é do seu computador fica desabilitado
  const doGrupo = g => S.itens.filter(i => i.sessao === g && visivel(i));
  // Vários termos separados por vírgula, ponto e vírgula, ponto ou barra: basta casar com um deles.
  const termos = () => busca.split(/[,;.|/]+/).map(x => x.trim()).filter(Boolean);
  function casa(it) { const alvo = (nomeItem(it.id) + ' ' + descItem(it.id) + ' ' + it.id + ' ' + (it.pacotes || []).join(' ') + ' ' + (it.flatpakId || '')).toLowerCase(); return termos().some(x => alvo.includes(x)); }

  function desenhar() {
    desenharBarra();
    limpar(nav);
    for (const [g, ic] of GRUPOS) nav.append(h('button', { type: 'button', 'aria-current': String(!busca && g === grupo), onclick: () => { busca = ''; campo.value = ''; ir('/avancado/' + g); } },
      icone(ic, 'sm'), t('sessoes.' + g), !['sobre', 'eac'].includes(g) && h('span', { class: 'qtd' }, String(doGrupo(g).length))));
    sw.style.display = ['video', 'dispositivos'].includes(grupo) && !busca ? '' : 'none';
    limpar(corpo);
    if (busca) return desenharBusca();
    if (grupo === 'secureboot') return corpo.append(paginaSecureBoot());
    if (grupo === 'eac') corpo.append(h('div', { class: 'card pad', style: 'margin-bottom:16px' }, h('h2', { style: 'margin:0 0 6px' }, t('eac.sessao_titulo')), h('p', { class: 'mu', style: 'margin:0 0 10px' }, t('eac.sessao_desc')),
      botao(t('eac.sessao_verificar'), { classe: 'pri', icone: 'shield', onclick: () => ir('/eac') })));
    if (grupo === 'eac') return;
    if (grupo === 'sobre') return corpo.append(sobre());
    if (grupo === 'diagnostico') corpo.append(...S.itens.filter(i => i.tipo === 'consulta').map(consulta));
    const itens = doGrupo(grupo).filter(i => i.tipo !== 'consulta');
    if (grupo === 'video') return hardwareCorpo(itens);
    if (grupo === 'notebooks') return notebooksCorpo(itens);
    if (itens.length && itens.every(i => i.categoria)) porCategoria(itens); else if (itens.length) corpo.append(h('div', { class: 'card itens' }, itens.map(linha)));
  }
  // ---------- Hardware: guia de vídeo + seções por fabricante ----------
  const VENDORES = ['amd', 'intel', 'nvidia'];
  function hardwareCorpo(itens) {
    corpo.append(guiaVideo());
    const secoes = [...VENDORES.map(v => [v, itens.filter(i => i.hw === v)]), ['outros', itens.filter(i => !VENDORES.includes(i.hw))]];
    for (const [s, lista] of secoes) if (lista.length) corpo.append(h('section', { class: 'fase' }, h('h2', null, t('hwguia.secao.' + s)), h('div', { class: 'card itens' }, lista.map(linha))));
    if (!itens.length) corpo.append(h('p', { class: 'mu' }, t('hwguia.nada')));
  }
  // ---------- Notebooks: uma área por modelo; todas aparecem, só a do seu computador fica habilitada ----------
  const AREAS_NB = [['asus', 'asus-rog', ['asusctl', 'asusctl-rog-gui']], ['surface', 'surface', ['surface-repo', 'surface-secureboot', 'surface-kernel']], ['tuxedo', 'tuxedo', ['tuxedo-repo', 'tuxedo-control-center']],
    ['razer', 'razer', ['driver-openrazer']], ['legion', 'nb-legion', []], ['thinkpad', 'nb-thinkpad', []], ['system76', 'nb-system76', []], ['acer', 'nb-acer', []], ['msi', 'nb-msi', []],
    ['macbook', 'nb-macbook', []], ['slimbook', 'nb-slimbook', []], ['qualquer', null, []]];
  function notebooksCorpo(itens) {
    const tags = (S.estado && S.estado.hardware && S.estado.hardware.tags) || [];
    const meus = AREAS_NB.filter(a => a[1] && tags.includes(a[1])).map(a => t('notebooks.area.' + a[0] + '.nome'));
    corpo.append(h('div', { class: 'card pad', style: 'margin-bottom:16px' }, h('h2', { style: 'margin:0 0 6px' }, t('notebooks.titulo')), h('p', { class: 'mu', style: 'margin:0 0 8px' }, t('notebooks.intro')),
      aviso(meus.length ? t('notebooks.detectado', { lista: meus.join(', ') }) : t('notebooks.nenhum'), meus.length ? 'info' : 'wn', 'info')));
    for (const [id, tag, ids] of AREAS_NB) {
      const meu = tag ? tags.includes(tag) : true, lista = ids.map(i => itens.find(x => x.id === i)).filter(Boolean);
      corpo.append(h('section', { class: 'fase area-nb' + (meu ? '' : ' off') },
        h('h2', null, t('notebooks.area.' + id + '.nome'), ' ', tag ? badge(t(meu ? 'notebooks.e_o_seu' : 'notebooks.nao_e_o_seu'), meu ? 'ok' : 'wn', meu ? 'check' : 'alert') : null),
        h('p', { class: 'mu', style: 'margin:0 0 8px' }, t('notebooks.area.' + id + '.desc')),
        lista.length ? h('div', { class: 'card itens' }, lista.map(linha)) : null,
        !lista.length && id !== 'qualquer' ? h('p', { class: 'mu', style: 'margin:0' }, icone('info', 'sm'), ' ', t('notebooks.area.' + id + '.fora')) : null,
        id === 'qualquer' ? h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, botao(t('notebooks.ir_video'), { icone: 'monitor', onclick: () => ir('/avancado/video') })) : null));
    }
  }
  function guiaVideo() {
    const gpus = (S.estado && S.estado.hardware && S.estado.hardware.gpus) || [];
    const vendores = VENDORES.filter(v => gpus.includes(v) || mostrarTudo);
    const cartao = h('div', { class: 'card pad', style: 'margin-bottom:18px' }, h('h2', { style: 'margin:0 0 6px' }, t('hwguia.titulo')),
      h('p', { class: 'mu', style: 'margin:0 0 10px' }, gpus.length ? t('hwguia.detectada', { lista: gpus.map(g => t('hwguia.nome.' + g)).join(', ') }) : t('hwguia.nenhuma')));
    for (const v of vendores) cartao.append(h('div', { style: 'margin-top:10px' }, h('strong', null, t('hwguia.nome.' + v)), h('p', { class: 'mu', style: 'margin:2px 0 0' }, t('hwguia.' + v)), v === 'nvidia' && h('details', { class: 'explica' }, h('summary', null, t('hwguia.mais')), h('p', { class: 'mu' }, t('hwguia.nvidia_mais')))));
    if (vendores.includes('nvidia')) {
      const alvo = h('div', { style: 'margin-top:12px' }, h('p', { class: 'mu' }, t('geral.carregando')));
      cartao.append(alvo);
      get('/api/nvidia').then(e => { nv = e; limpar(alvo); alvo.append(...fluxoNvidia(e)); }, () => limpar(alvo));
    }
    return cartao;
  }
  const marca = (ok, texto) => h('li', { style: 'list-style:none;display:flex;gap:8px;align-items:flex-start;margin:4px 0' }, icone(ok === true ? 'check' : ok === false ? 'x' : 'info', 'sm'), h('span', null, texto));
  // Fluxo NVIDIA em ordem: Secure Boot -> driver -> reiniciar/carregado -> VA-API e variáveis.
  function fluxoNvidia(e) {
    const g = e.placa || {}, sbOn = e.secureBoot === true;
    const linhas = [];
    linhas.push(marca(sbOn ? (e.chaveCadastrada === true ? true : e.chaveCriada && e.chaveCadastrada === null ? null : false) : true, sbOn ? t(e.chaveCadastrada === true ? 'nvidia.sb_ok' : e.chaveCriada && e.chaveCadastrada === null ? 'nvidia.sb_nao_verificado' : 'nvidia.sb_falta') : t('nvidia.sb_desligado')));
    linhas.push(marca(g.detectada ? (g.bloqueado ? false : true) : null, !g.detectada ? t('nvidia.sem_placa') : g.bloqueado ? t('nvidia.placa_bloqueada', { modelo: g.modelo }) : t('nvidia.placa_ok', { modelo: g.modelo, serie: g.nome, pacote: g.pkg })));
    linhas.push(marca(e.instalado, t(e.instalado ? 'nvidia.driver_sim' : 'nvidia.driver_nao')));
    linhas.push(marca(e.carregado, t(e.carregado ? 'nvidia.carregado_sim' : (e.instalado ? 'nvidia.carregado_nao' : 'nvidia.carregado_aguarda'))));
    if (e.modeset !== null && e.carregado) linhas.push(marca(e.modeset, t(e.modeset ? 'nvidia.modeset_sim' : 'nvidia.modeset_nao')));
    // Trava do driver: explica o porquê e o que fazer (o botão do driver fica bloqueado até a chave estar cadastrada).
    const trava = e.passo === 'secureboot' ? h('div', { class: 'card pad', style: 'margin:8px 0;border-color:var(--wn)' }, h('h3', { style: 'margin:0 0 6px' }, t('nvidia.trava_titulo')),
      h('p', { style: 'margin:0 0 6px' }, t(e.secureBoot === true && e.chaveCadastrada === false ? 'nvidia.trava_ligado' : 'nvidia.trava_nao_sei')), h('p', { class: 'mu', style: 'margin:0' }, t('nvidia.trava_como'))) : null;
    const aviso1 = e.passo === 'extras' ? aviso(t('nvidia.prox_extras'), 'info', 'check') : aviso(t('nvidia.prox_' + String(e.passo).replace('-', '_')), e.passo === 'bloqueada' ? 'er' : 'wn', 'info');
    return [h('strong', null, t('nvidia.fluxo')), h('ul', { style: 'margin:4px 0 8px;padding:0' }, linhas), trava, aviso1,
      h('div', { class: 'acoes', style: 'margin-top:10px;display:flex;gap:8px;flex-wrap:wrap' },
        sbOn && botao(t('sb.abrir_assistente'), { icone: 'shield', onclick: () => ir('/avancado/secureboot') }),
        botao(t('sb.atualizar'), { icone: 'refresh', onclick: () => desenhar() }))];
  }

  // ---------- Secure Boot ----------
  function paginaSecureBoot() {
    const raizSb = h('div', null, h('p', { class: 'mu' }, t('geral.carregando')));
    const carregar = () => get('/api/secureboot').then(async e => {
      limpar(raizSb); raizSb.append(...conteudoSb(e, carregar));
    }, e => { limpar(raizSb); raizSb.append(aviso(textoErro(e), 'er', 'x')); });
    carregar();
    return raizSb;
  }
  async function verificarChave(recarregar) {
    try { const r = await post('/api/secureboot/verificar', {}); toast(t(r.cadastrada === true ? 'sb.verif_sim' : r.cadastrada === false ? 'sb.verif_nao' : 'sb.verif_ind'), r.cadastrada === true ? 'ok' : 'info'); }
    catch (err) { toast(textoErro(err), 'er'); }
    recarregar();
  }
  function conteudoSb(e, recarregar) {
    definirSemNvidia(hardwareSemNvidia() && !e.driverNvidiaInstalado && !e.moduloNvidia);
    const naoVerif = e.chaveCriada && e.chaveCadastrada === null;
    const itemChave = S.itens.find(i => i.id === 'secureboot-chave');
    const sbOn = e.secureBoot === true;
    const passos = [
      [t('sb.p1_titulo'), t('sb.p1_desc'), e.chaveCriada, itemChave && botao(e.chaveCriada ? t('sb.p1_refazer') : t('sb.p1_botao'), { classe: e.chaveCriada ? '' : 'pri', icone: 'plus', desativado: !sbOn, onclick: () => acao(itemChave, 'aplicar') })],
      [t('sb.p2_titulo'), h('span', null, t('sb.p2_desc'), sbOn && !e.chaveCriada && h('span', { style: 'display:block;margin-top:6px;color:var(--wn)' }, t('sb.p2_sem_chave')), sbOn && naoVerif && h('span', { style: 'display:block;margin-top:6px;color:var(--wn)' }, t('sb.p2_nao_verificado'), ' ', botao(t('sb.verificar'), { classe: 'sm', icone: 'shield', onclick: () => verificarChave(recarregar) })), e.diag && h('details', { class: 'explica', style: 'margin-top:6px' }, h('summary', null, t('sb.diag')), h('div', { class: 'desc mono' }, `chaveCriada: ${e.chaveCriada}\nchaveCadastrada: ${e.chaveCadastrada}${e.diag.viaAdmin ? ' (verificado como administrador)' : ''}\npedidoPendente: ${e.pendente}\nmokutil --test-key: ${e.diag.testKey}`))), e.chaveCadastrada === true ? true : (e.pendente ? null : false), botao(e.pendente ? t('sb.p2_refazer') : t('sb.p2_botao'), { classe: e.chaveCriada && e.chaveCadastrada !== true && !e.pendente ? 'pri' : '', icone: 'shield', desativado: !sbOn || !e.chaveCriada || e.chaveCadastrada === true, onclick: () => modalCadastrar(recarregar) })],
      [t('sb.p3_titulo'), t('sb.p3_desc'), e.chaveCadastrada === true, null],
    ];
    const out = [h('div', { class: 'card pad', style: 'margin-bottom:16px' }, h('h2', { style: 'margin:0 0 6px' }, t('sb.titulo')), h('p', { class: 'mu', style: 'margin:0 0 10px' }, tn('sb.intro')), h('details', { class: 'explica', style: 'margin:0 0 10px' }, h('summary', null, t('sb.intro_mais')), h('p', { class: 'mu' }, tn('sb.intro_mais_txt'))),
      h('ul', { style: 'margin:0;padding:0' }, marca(sbOn ? null : true, t(sbOn ? 'sb.st_ligado' : e.secureBoot === false ? 'sb.st_desligado' : 'sb.st_desconhecido'))))];
    if (!sbOn) out.push(aviso(t(e.secureBoot === false ? 'sb.desligado' : 'sb.desconhecido'), 'info', 'info'));
    // Sem NVIDIA (ou Secure Boot desligado) e sem chave criada: não há o que fazer. Mostra só o estado; os passos ficam recolhidos.
    const semNv = hardwareSemNvidia() && !e.driverNvidiaInstalado && !e.moduloNvidia;
    const simples = !e.chaveCriada && e.chaveCadastrada !== true && !e.pendente && (e.secureBoot !== true || semNv);
    const cartoes = [];
    passos.forEach(([titulo, desc, ok, bt], n) => cartoes.push(h('div', { class: 'card pad', style: 'margin-bottom:12px;' + (sbOn ? '' : 'opacity:.6') },
      h('div', { style: 'display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap' },
        h('div', { style: 'min-width:0;flex:1 1 320px' }, h('strong', null, `${n + 1}. ${titulo} `), ok === true && badge(t('sb.feito'), 'ok', 'check'), ok === null && badge(t('sb.aguardando'), 'wn', 'info'), h('p', { class: 'mu', style: 'margin:4px 0 0' }, desc)), bt))));
    cartoes.push(h('div', { class: 'card pad', style: 'margin-bottom:12px' }, h('strong', null, t('sb.azul_titulo')), h('ol', { style: 'margin:6px 0 0 18px' }, ['sb.azul1', 'sb.azul2', 'sb.azul3', 'sb.azul4', 'sb.azul5'].map(k => h('li', null, t(k))))));
    cartoes.push(aviso(tn('sb.eac'), 'wn', 'alert'));
    const atualizar = h('div', { style: 'margin-top:12px' }, botao(t('sb.atualizar'), { icone: 'undo', onclick: recarregar }));
    if (simples) {
      const lista = [h('div', { class: 'card pad', style: 'margin-bottom:12px' }, h('h2', { style: 'margin:0 0 6px' }, t('sb.titulo')),
        h('ul', { style: 'margin:0 0 8px;padding:0' }, marca(e.secureBoot === null || e.secureBoot === undefined ? null : true, t(sbOn ? 'sb.st_ligado_simples' : e.secureBoot === false ? 'sb.st_desligado' : 'sb.st_desconhecido'))),
        h('p', { class: 'mu', style: 'margin:0' }, t(sbOn ? 'sb.simples_ligado' : e.secureBoot === false ? 'sb.desligado' : 'sb.desconhecido')))];
      if (sbOn) lista.push(h('details', { class: 'card pad explica', style: 'margin-bottom:12px' }, h('summary', { style: 'margin:0' }, t('sb.avancado_resumo')), h('div', { style: 'margin-top:12px' }, h('p', { class: 'mu', style: 'margin:0 0 12px' }, tn('sb.intro')), ...cartoes)));
      lista.push(atualizar);
      return lista;
    }
    out.push(...cartoes, atualizar);
    return out;
  }
  function modalCadastrar(recarregar) {
    const s1 = h('input', { class: 'input', type: 'password', autocomplete: 'off', maxlength: 16, placeholder: t('sb.senha'), 'aria-label': t('sb.senha') });
    const s2 = h('input', { class: 'input', type: 'password', autocomplete: 'off', maxlength: 16, placeholder: t('sb.senha2'), 'aria-label': t('sb.senha2') });
    const msg = h('p', { class: 'mu', style: 'margin:8px 0 0;min-height:1.4em' });
    const go = botao(t('sb.cadastrar'), { classe: 'pri', icone: 'shield', onclick: async () => {
      const a = s1.value, b = s2.value;
      if (!/^[A-Za-z0-9]{8,16}$/.test(a)) { msg.textContent = t('erros.SENHA_MOK'); return; }
      if (a !== b) { msg.textContent = t('sb.senhas_diferentes'); return; }
      go.disabled = true;
      try { await post('/api/secureboot/cadastrar', { senha: a }); s1.value = s2.value = ''; fecharModal(); toast(t('sb.cadastro_ok'), 'ok'); recarregar(); }
      catch (err) { go.disabled = false; msg.textContent = textoErro(err); }
    } });
    modal(t('sb.p2_titulo'), h('div', null, h('p', null, t('sb.modal_desc')), aviso(t('sb.modal_aviso'), 'wn', 'alert'), h('div', { style: 'display:grid;gap:8px;margin-top:12px' }, s1, s2), msg),
      [botao(t('geral.cancelar'), { onclick: fecharModal }), go]);
    setTimeout(() => s1.focus(), 50);
  }

  function porCategoria(itens) {
    const cats = [...new Set(itens.map(i => i.categoria))];
    for (const c of cats) corpo.append(h('section', { class: 'fase' }, h('h2', null, t('categorias.' + c)), h('div', { class: 'card itens' }, itens.filter(i => i.categoria === c).map(linha))));
  }
  function desenharBusca() {
    const r = S.itens.filter(i => casa(i) && i.sessao !== 'eac');   // itens do EAC ficam só na tela do EAC
    corpo.append(h('p', { class: 'mu', style: 'margin-bottom:10px' }, t('avancado.resultados', { n: r.length })));
    if (r.length) corpo.append(h('div', { class: 'card itens' }, r.map(i => i.tipo === 'consulta' ? consultaLinha(i) : linha(i))));
  }
  const consultaLinha = it => h('div', { class: 'linha-adv' }, h('div', { class: 'corpo' }, h('div', { class: 'nome' }, nomeItem(it.id), badge(t('avancado.consulta')))), botao(t('avancado.abrir'), { classe: 'sm', onclick: () => ir('/avancado/diagnostico') }));

  // Por que um item não pode ser aplicado agora (ou null). Hardware que o PC não tem e a ordem do fluxo NVIDIA.
  function motivoBloqueio(it) {
    if (it.hw && !hwPresente(it)) return t('avancado.hw_nao_aplica');
    if (it.sequencial === 'nvidia' && nv) {
      if (it.id === 'nvidia-driver') return nv.liberado.driver ? null : t('nvidia.ordem_' + (nv.passo === 'sem-placa' ? 'sem_placa' : nv.passo));
      return nv.liberado.extras ? null : t('nvidia.ordem_' + (nv.passo === 'sem-placa' ? 'sem_placa' : nv.passo));
    }
    return null;
  }
  // Desfazer em lote: só o que o FAP confirma que está aplicado e que tem desfazer próprio.
  const desfazivel = it => it.temDesfazer && it.tipo !== 'consulta' && instalado(it.id) === true && !(it.hw && !hwPresente(it));
  const selecionavel = it => instalado(it.id) !== true && !motivoBloqueio(it) && it.tipo !== 'consulta';

  function linha(it) {
    const ja = instalado(it.id) === true, bloq = motivoBloqueio(it), naSel = SEL.ids.includes(it.id);
    const cx = modoDes
      ? h('input', { type: 'checkbox', class: 'check', checked: SELD.has(it.id) && desfazivel(it), disabled: !desfazivel(it), 'aria-label': t('avancado.selecionar_des') + ': ' + nomeItem(it.id),
        title: desfazivel(it) ? t('avancado.selecionar_des') : t(it.temDesfazer ? 'avancado.nada_a_desfazer' : 'avancado.sem_desfazer'), onchange: e => { if (e.target.checked) SELD.add(it.id); else SELD.delete(it.id); desenharBarra(); } })
      : h('input', { type: 'checkbox', class: 'check', checked: naSel && selecionavel(it), disabled: !selecionavel(it), 'aria-label': t('avancado.selecionar') + ': ' + nomeItem(it.id),
        title: bloq || (ja ? t('avancado.ja_no_sistema') : t('avancado.selecionar')), onchange: async () => { await alternarSelecao(it.id); desenharBarra(); } });
    return h('div', { class: 'linha-adv' + (bloq ? ' off' : '') },
      cx,
      h('div', { class: 'corpo' }, h('div', { class: 'nome' }, nomeItem(it.id), ja && badge(t('geral.ja_instalado'), 'ok', 'check'), origemBadge(it), riscoBadge(it), reinicioBadge(it), it.hw && badge(it.hw.toUpperCase()), it.hw && !hwPresente(it) && badge(t('avancado.hw_nao_aplica_curto'), 'wn', 'alert')),
        descItem(it.id) && h('div', { class: 'mu', style: 'font-size:13px' }, descItem(it.id)), bloq && h('div', { class: 'mu', style: 'font-size:12.5px;color:var(--wn)' }, bloq)),
      h('div', { class: 'acoes' },
        botao(null, { classe: 'ghost icon sm', icone: 'info', aria: t('avancado.detalhes'), titulo: t('avancado.detalhes'), onclick: () => detalhes(it) }),
        !ja && !bloq && botao(t('avancado.previa'), { classe: 'sm', onclick: () => verPrevia(it, 'aplicar') }),
        // Já existe no sistema: não há o que instalar/aplicar. Desfazer só faz sentido se o item está presente (ou se não dá para saber).
        it.temDesfazer && botao(t('geral.desfazer'), { classe: 'sm', icone: 'undo', desativado: instalado(it.id) === false || (it.hw && !hwPresente(it)), titulo: instalado(it.id) === false ? t('avancado.nada_a_desfazer') : undefined, onclick: () => acao(it, 'desfazer') }),
        botao(ja ? t('geral.ja_instalado') : t('avancado.instalar'), { classe: 'sm' + (ja || bloq ? '' : ' pri'), icone: ja ? 'check' : undefined, desativado: ja || !!bloq, titulo: bloq || (ja ? t('avancado.ja_no_sistema') : undefined), onclick: () => acao(it, 'aplicar') })));
  }

  // ---------- Seleção (não é um plano: não salva nem exporta; sobrevive ao reinício) ----------
  const barra = h('div', { class: 'barra-sel', role: 'region', 'aria-label': t('avancado.selecao') });
  raiz.append(barra);
  function desenharBarraDes() {
    const ids = [...SELD].filter(id => S.mapa.has(id) && desfazivel(S.mapa.get(id)));
    const todos = S.itens.filter(desfazivel).map(i => i.id);
    barra.style.display = '';
    const reinicia = ids.filter(id => S.mapa.get(id).reinicio);
    barra.append(h('div', { class: 'info' }, h('strong', null, t('avancado.des_n', { n: ids.length })), h('span', { class: 'mu' }, ' · ' + t('avancado.des_aplicados', { n: todos.length })),
      reinicia.length > 0 && h('div', { class: 'mu', style: 'font-size:12.5px' }, t('avancado.des_reinicio', { lista: reinicia.map(nomeItem).join(', ') }))),
      h('div', { class: 'acoes' },
        botao(t('avancado.des_todos'), { classe: 'sm', onclick: () => { todos.forEach(id => SELD.add(id)); desenhar(); } }),
        botao(t('avancado.sel_limpar'), { classe: 'sm', onclick: () => { SELD.clear(); desenhar(); } }),
        botao(t('avancado.des_botao', { n: ids.length }), { classe: 'pri', icone: 'undo', desativado: !ids.length, onclick: () => desfazerSelecao(ids) })));
  }
  function desfazerSelecao(ids) {
    const lote = ids.slice();   // cada item roda o próprio desfazer, com todos os passos e resíduos; uma senha só; para no primeiro erro
    SELD.clear();
    confirmarEExecutar({ acao: 'desfazer', ids: lote, politica: 'parar', forcarConfirmacao: true, titulo: t('avancado.des_botao', { n: lote.length }) });
  }
  function desenharBarra() {
    limpar(barra);
    if (modoDes) return desenharBarraDes();
    const ids = SEL.ids.filter(id => S.mapa.has(id));
    if (!ids.length) { barra.style.display = 'none'; return; }
    barra.style.display = '';
    const pend = ids.filter(id => selecionavel(S.mapa.get(id))), feitos = ids.filter(id => instalado(id) === true);
    const reinicia = pend.filter(id => S.mapa.get(id).reinicio);
    barra.append(h('div', { class: 'info' }, h('strong', null, t('avancado.sel_n', { n: pend.length })), feitos.length > 0 && h('span', { class: 'mu' }, ' · ' + t('avancado.sel_feitos', { n: feitos.length })),
      reinicia.length > 0 && h('div', { class: 'mu', style: 'font-size:12.5px' }, t('avancado.sel_reinicio', { lista: reinicia.map(nomeItem).join(', ') }))),
      h('div', { class: 'acoes' },
        botao(t('avancado.sel_ver'), { classe: 'sm', onclick: () => verSelecao() }),
        botao(t('avancado.sel_limpar'), { classe: 'sm', onclick: async () => { await limparSelecao(); desenhar(); } }),
        botao(t('avancado.sel_aplicar', { n: pend.length }), { classe: 'pri', icone: 'play', desativado: !pend.length, onclick: aplicarSelecao })));
  }
  function verSelecao() {
    const ids = SEL.ids.filter(id => S.mapa.has(id));
    modal(t('avancado.selecao'), h('div', null, h('p', { class: 'mu' }, t('avancado.sel_explica')), h('div', { class: 'card itens' }, ids.map(id => h('div', { class: 'linha-adv' },
      h('div', { class: 'corpo' }, h('div', { class: 'nome' }, nomeItem(id), instalado(id) === true && badge(t('avancado.sel_aplicado'), 'ok', 'check'), reinicioBadge(S.mapa.get(id)))),
      botao(null, { classe: 'ghost icon sm', icone: 'x', aria: t('geral.remover'), onclick: async () => { await alternarSelecao(id); fecharModal(); desenhar(); verSelecao(); } }))))),
      [botao(t('geral.fechar'), { onclick: fecharModal })]);
  }
  async function aplicarSelecao() {
    const itens = SEL.ids.map(id => S.mapa.get(id)).filter(i => i && selecionavel(i));
    if (!itens.length) return;
    // Quem pede reinício vai por último, para nada ficar pela metade; os outros itens vêm primeiro.
    const ordenados = [...itens.filter(i => !i.reinicio), ...itens.filter(i => i.reinicio)];
    const params = { ...SEL.params };
    for (const it of ordenados) { if (!(it.parametros || []).some(p => params[p] === undefined)) continue; const pr = await parametros(it); if (pr === null) return; Object.assign(params, pr); }
    SEL.params = params; await salvarSelecao();
    confirmarEExecutar({ acao: 'aplicar', ids: ordenados.map(i => i.id), params, politica: 'parar', forcarConfirmacao: true, titulo: t('avancado.sel_aplicar', { n: ordenados.length }) });
  }

  // itens com parâmetro pedem o valor antes
  async function parametros(it, a = 'aplicar') {
    const params = {};
    if ((it.parametros || []).includes('conexoes')) {
      const v = await perguntar(t('avancado.param_conexoes'), h('input', { class: 'input', type: 'number', min: 1, max: 20, value: 5 }));
      if (v === null) return null; params.conexoes = Number(v);
    }
    if (a === 'aplicar' && (it.parametros || []).includes('avisoDias')) {
      const sel = seletorDias('15');
      const v = await perguntar(t('avancado.param_aviso_dias'), sel); if (v === null) return null;
      if (!v) { toast(t('avancado.aviso_dias_minimo'), 'er'); return null; }
      params.avisoDias = v;
    }
    if (it.opcoes && a === 'aplicar') {   // emuladores com várias compilações: o usuário escolhe uma no menu
      const sel = h('select', { class: 'select' }, it.opcoes.valores.map(v => h('option', { value: v }, t('compilacao.' + it.opcoes.param + '.' + v))));
      sel.value = it.opcoes.padrao;
      const v = await perguntar(t('compilacao.titulo', { nome: nomeItem(it.id) }), sel); if (v === null) return null; params[it.opcoes.param] = v;
    }
    if ((it.parametros || []).includes('kernel')) {
      let ks = []; try { ks = (await get('/api/kernels')).kernels; } catch (e) { toast(textoErro(e), 'er'); return null; }
      if (!ks.some(k => !k.emUso)) { toast(t('avancado.sem_kernels')); return null; }
      const sel = h('select', { class: 'select' }, ks.map(k => h('option', { value: k.versao, disabled: k.emUso }, k.emUso ? `${k.versao} — ${t('avancado.kernel_em_uso')}` : k.versao)));
      sel.value = ks.find(k => !k.emUso).versao;
      const v = await perguntar(t('avancado.param_kernel'), sel); if (v === null) return null; params.kernel = v;
    }
    return params;
  }
  function perguntar(rotulo, campoEl) {
    return new Promise(res => {
      let feito = false;
      const m = modal(rotulo, h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, h('p', { class: 'mu' }, rotulo), campoEl),
        [botao(t('geral.cancelar'), { onclick: () => { feito = true; fecharModal(); res(null); } }), botao(t('geral.continuar'), { classe: 'pri', onclick: () => { feito = true; const v = campoEl.value; fecharModal(); res(v); } })]);
    });
  }
  async function acao(it, a) {
    const params = await parametros(it, a); if (params === null) return;
    confirmarEExecutar({ acao: a, ids: [it.id], params, politica: 'parar', forcarConfirmacao: true, titulo: `${nomeItem(it.id)}` });
  }
  async function verPrevia(it, a) {
    const params = await parametros(it, a); if (params === null) return;
    try { const p = await previa(a, [it.id], params); modal(nomeItem(it.id), corpoPrevia(p, a), [botao(t('geral.fechar'), { onclick: fecharModal })]); } catch (e) { toast(textoErro(e), 'er'); }
  }
  function detalhes(it) {
    const dependentes = S.itens.filter(x => x.requer.includes(it.id)).map(x => nomeItem(x.id));
    const emu = !!it.sistema;
    const rotulo = emu ? t('avancado.det_emu') : t('det_tipos.' + it.tipo);
    const instala = [...(it.pacotes || []), it.flatpakId].filter(Boolean).join(', ');
    const mec = t('det_mec.' + it.mecanismo);
    const linhas = [
      emu && [t('avancado.det_sistema'), t('sistemas.' + it.sistema)],
      descItem(it.id) && [t('avancado.det_desc'), descItem(it.id)],
      instala && [t('avancado.det_instala'), instala],
      [t('avancado.det_tipo'), `${t('det_tipos.' + it.tipo)} · ${mec}`],
      it.requer.length && [t('avancado.det_depende'), it.requer.map(nomeItem).join(', ')],
      dependentes.length && [t('avancado.det_sem_isto'), dependentes.join(', ')],
      it.conflita.length && [t('avancado.det_conflita'), it.conflita.map(nomeItem).join(', ')],
      it.tipo !== 'consulta' && [t('avancado.det_desfazer'), it.temDesfazer ? t('avancado.det_desfazer_ok') : t('avancado.det_desfazer_nao')],
      [t('avancado.det_id'), it.id]].filter(Boolean);
    modal(`${rotulo}: ${nomeItem(it.id)}`, h('div', { class: 'det' }, h('dl', null, linhas.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])), it.avisos.map(a => h('div', { style: 'margin-top:12px' }, aviso(t('avisos.' + a))))), [botao(t('geral.fechar'), { onclick: fecharModal })]);
  }

  // ---- diagnóstico (somente leitura) ----
  function consulta(it) {
    const saida = h('div'); const carregar = async () => {
      limpar(saida); saida.append(h('span', { class: 'mu' }, t('geral.carregando')));
      try { const r = it.id === 'estado-ajustes' ? null : await get('/api/consultas/' + it.id); limpar(saida); saida.append(it.id === 'estado-ajustes' ? estadoAjustes() : render(it.id, r)); } catch (e) { limpar(saida); saida.append(aviso(textoErro(e), 'er')); }
    };
    const el = h('div', { class: 'card consulta' }, h('header', null, h('h3', null, nomeItem(it.id)), botao(t('avancado.atualizar'), { classe: 'sm', icone: 'refresh', onclick: carregar })), saida);
    carregar(); return el;
  }
  const bytes = n => (n / 2 ** 30).toFixed(1) + ' GiB';
  function render(id, r) {
    if (id === 'painel-sistema') return h('div', { class: 'kv' }, kv('CPU', `${r.cpus} ${t('avancado.nucleos')}`), kv(t('avancado.carga'), r.carga.map(x => x.toFixed(2)).join(' · ')), kv(t('avancado.memoria'), `${bytes(r.memTotal - r.memLivre)} / ${bytes(r.memTotal)}`), kv(t('avancado.ligado_ha'), `${Math.floor(r.uptime / 3600)} h`));
    if (id === 'versao-fedora') return h('div', { class: 'kv' }, kv('Fedora', r.nome || '—'), kv(t('avancado.variante'), r.variante || '—'), kv('Atomic', r.atomic ? t('geral.sim') : t('geral.nao')), kv('Kernel', r.kernel), kv(t('inicio.desktop'), r.desktop || '—'), kv('Secure Boot', r.secureBoot === null ? '—' : (r.secureBoot ? t('inicio.ligado') : t('inicio.desligado'))));
    return h('pre', { class: 'log mono' }, r.saida || t('avancado.sem_dados'));
  }
  const kv = (k, v) => h('div', null, h('small', null, k), h('b', null, v));
  function estadoAjustes() {
    const its = S.itens.filter(i => (i.grupo === 'ajustes' || i.tipo === 'ajuste') && i.detecta);
    return h('div', { class: 'card itens', style: 'box-shadow:none' }, its.map(i => h('div', { class: 'linha-adv' }, h('div', { class: 'corpo' }, nomeItem(i.id)), instalado(i.id) === true ? badge(t('avancado.ativo'), 'ok', 'check') : (instalado(i.id) === false ? badge(t('avancado.inativo')) : badge('—')))));
  }

  function sobre() {
    return h('div', { class: 'sobre' },
      h('div', { class: 'card' }, h('h2', null, `${t('app.descricao')} ${sessao.versao}`), h('p', null, t('sobre.o_que_e'))),
      h('div', { class: 'card' }, h('h3', null, t('sobre.nao_faz')), h('p', { class: 'mu' }, t('sobre.nao_faz_desc'))),
      h('div', { class: 'card' }, h('h3', null, t('serie1.sobre_titulo')), h('p', { class: 'mu' }, t('serie1.sobre_desc')),
        h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, botao(t('serie1.abrir'), { classe: 'sm', onclick: () => ir('/serie1') }), linkBackup(sessao.backupSerie1))),
      h('div', { class: 'card' }, h('h3', null, t('sobre.manutencao')), h('p', { class: 'mu' }, t('sobre.manutencao_desc')),
        h('pre', { class: 'log mono' }, '/usr/lib/fap/install.sh --update\n/usr/lib/fap/install.sh --uninstall')),
      cartaoAgradecimentos(),
      cartaoAtualizacao(),
      h('div', { class: 'card', style: 'border-color:var(--er)' }, h('h3', null, t('sobre.des_titulo')), h('p', { class: 'mu' }, t('sobre.des_desc')),
        botao(t('sobre.des_botao'), { classe: 'perigo', icone: 'trash', onclick: abrirDesinstalar })));
  }
  // Quem ajudou com ideias, testes e feedback (lista em web/colaboradores.json: para incluir mais gente basta acrescentar ali).
  function cartaoAgradecimentos() {
    const cartao = h('div', { class: 'card', hidden: true }, h('h3', null, t('sobre.agradecimentos')), h('p', { class: 'mu' }, t('sobre.agradecimentos_desc')));
    const lang = (window.FAPi18n && window.FAPi18n.idioma && window.FAPi18n.idioma()) || 'pt-BR';
    fetch('/colaboradores.json').then(r => r.ok ? r.json() : null).then(j => {
      const lista = (j && Array.isArray(j.colaboradores)) ? j.colaboradores : [];
      for (const c of lista) cartao.append(h('div', { class: 'colab' },
        c.foto ? h('img', { class: 'colab-foto', src: '/' + String(c.foto).replace(/^\/+/, ''), alt: c.nome, width: 56, height: 56 }) : null,
        h('div', { class: 'colab-info' }, h('b', null, c.nome), h('span', { class: 'mu' }, (c.papel && (c.papel[lang] || c.papel['pt-BR'])) || ''),
          h('div', { class: 'colab-links' }, (c.links || []).filter(l => /^https:\/\//.test(l.url)).map(l => h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, `${l.rede}: ${l.texto}`))))));
      cartao.hidden = !lista.length;
    }).catch(() => { /* sem a lista, o cartão simplesmente não aparece */ });
    return cartao;
  }
  function cartaoAtualizacao() {
    const res = h('p', { class: 'mu', 'aria-live': 'polite' }), acoes = h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' });
    const mostrar = i => {
      limpar(acoes);
      if (i.erro) res.textContent = t('atualizacao.erro', { e: i.erro });
      else if (i.desligado) res.textContent = t('atualizacao.desligado');
      else if (i.disponivel) { res.textContent = t('atualizacao.disponivel', { v: i.ultima.versao }); acoes.append(botao(t('atualizacao.ver'), { classe: 'pri sm', onclick: () => abrirAtualizar(i, raiz) })); }
      else res.textContent = t('atualizacao.em_dia', { v: i.atual });
    };
    const checar = botao(t('atualizacao.verificar'), { classe: 'sm', icone: 'undo', onclick: async () => { checar.disabled = true; try { mostrar(await verificar(true)); } catch (e) { toast(textoErro(e), 'er'); } checar.disabled = false; } });
    const auto = h('input', { type: 'checkbox', checked: sessao.atualizacoes !== false, onchange: async e => { try { const r = await post('/api/preferencias', { atualizacoes: e.target.checked }); sessao.atualizacoes = r.atualizacoes; } catch (x) { toast(textoErro(x), 'er'); } } });
    return h('div', { class: 'card' }, h('h3', null, t('atualizacao.titulo')), h('p', { class: 'mu' }, t('atualizacao.desc')), res,
      h('div', { style: 'display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:10px' }, checar, h('label', { class: 'switch' }, auto, h('span', null, t('atualizacao.auto')))), h('div', { style: 'margin-top:10px' }, acoes));
  }
  function abrirDesinstalar() {
    const dados = h('input', { type: 'checkbox', id: 'des-dados' });
    const avisosAtivos = instalado('avisos-atualizacao') === true;   // os avisos por dia do mês mexem em arquivos do usuário: o usuário escolhe se restaura
    const restAv = h('select', { class: 'select', 'aria-label': t('sobre.des_avisos_titulo') },
      h('option', { value: 'restaurar' }, t('sobre.des_avisos_restaurar')), h('option', { value: 'manter' }, t('sobre.des_avisos_manter')));
    const ok = h('input', { type: 'checkbox', id: 'des-ok' });
    const go = botao(t('sobre.des_confirmar'), { classe: 'perigo', icone: 'trash', desativado: true, onclick: async () => {
      go.disabled = true; go.textContent = t('sobre.des_removendo');
      try {
        const r = await post('/api/desinstalar-fap', { dados: dados.checked, restaurarAvisos: avisosAtivos ? restAv.value === 'restaurar' : false });
        fecharModal(); limpar(raiz);
        raiz.append(h('div', { class: 'card pad', style: 'max-width:640px;margin:48px auto;text-align:center' }, h('h2', null, t(r.simulado ? 'sobre.des_simulado' : 'sobre.des_pronto')), h('p', { class: 'mu' }, t(r.dados ? 'sobre.des_pronto_dados' : 'sobre.des_pronto_guardou')), avisosAtivos && !r.simulado && h('p', { class: 'mu' }, t(r.avisos ? 'sobre.des_pronto_avisos' : 'sobre.des_pronto_avisos_mantidos')), r.atalhos > 0 && h('p', { class: 'mu' }, t('sobre.des_atalhos', { n: r.atalhos })), !r.simulado && h('p', { class: 'mu' }, t('sobre.des_fixados')), h('p', { class: 'mu' }, t('sobre.des_pode_fechar'))));
      } catch (e) { fecharModal(); toast(textoErro(e), 'er'); }
    } });
    ok.addEventListener('change', () => { go.disabled = !ok.checked; });
    modal(t('sobre.des_titulo'), h('div', null,
      aviso(t('sobre.des_antes'), 'er', 'x'),
      h('h4', { style: 'margin:14px 0 6px' }, t('sobre.des_remove_titulo')), h('ul', null, ['des_r1', 'des_r2', 'des_r3'].map(k => h('li', null, t('sobre.' + k)))),
      h('h4', { style: 'margin:14px 0 6px' }, t('sobre.des_fica_titulo')), h('ul', null, ['des_f1', 'des_f2', 'des_f3'].map(k => h('li', null, t('sobre.' + k)))),
      avisosAtivos && h('div', { style: 'margin-top:14px' }, aviso(t('sobre.des_avisos_aviso'), 'er', 'x'), h('h4', { style: 'margin:10px 0 6px' }, t('sobre.des_avisos_titulo')), restAv),
      h('label', { class: 'switch', style: 'margin-top:14px;display:flex' }, dados, h('span', null, t('sobre.des_dados'))),
      h('label', { class: 'switch', style: 'margin-top:10px;display:flex' }, ok, h('span', null, t('sobre.des_entendo')))),
      [botao(t('geral.cancelar'), { onclick: fecharModal }), go]);
  }
  desenhar();
  // Dados que chegam depois: estado do sistema, seleção guardada e fluxo NVIDIA. A tela já aparece enquanto isso.
  Promise.all([atualizarEstado().catch(() => {}), carregarSelecao(), get('/api/nvidia').then(x => { nv = x; }, () => {})]).then(async () => {
    desenhar();
    // Secure Boot ligado e chave ilegível para o usuário comum: confere como administrador, sem a pessoa precisar clicar.
  });
}

'use strict';
// FAP 2.0 — servidor local. Escuta só em 127.0.0.1. O navegador envia IDs;
// nenhum texto de comando é aceito em nenhuma rota.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { carregar, validar } = require('./lib/manifesto');
const { planejar, descrever } = require('./lib/plano');
const { rodarPlano } = require('./lib/executor');
const { ambiente, consultar } = require('./lib/consultas');
const { detectar } = require('./lib/deteccao');
const { detectarHardware } = require('./lib/hardware');
const planos = require('./lib/planos');
const previaDnf = require('./lib/previa-dnf');
const eac = require('./lib/eac');
const sistema = require('./lib/sistema');
const { versaoFedora } = require('./lib/receitas');
const i18n = require('./lib/i18n').criar();
const CODIGOS = require('./lib/erros');
const VERSAO = require('./package.json').version;
const atualizacao = require('./lib/atualizacao');
const serie1 = require('./lib/serie1');
let cacheAtualizacao = null;

const PORTA = Number(process.env.FAP_PORT || 3000);
const HELPER = process.env.FAP_HELPER || '/usr/libexec/fap-helper';
const DRYRUN = process.env.FAP_DRYRUN === '1';          // desenvolvimento: nada é executado
const ESTADO = process.env.FAP_STATE_DIR || path.join(process.env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state'), 'fap');
const TOKEN = crypto.randomBytes(24).toString('hex');
const WEB = path.join(__dirname, 'web');
require('./lib/secureboot').usarCache(path.join(ESTADO, 'sb-verificacao.json'));
const ARQ_PREFS = path.join(ESTADO, 'preferencias.json');
const TEMAS = ['claro', 'escuro'];   // padrão: escuro, independente do tema do sistema

// Preferências ficam no servidor (não no localStorage do WebKit): idioma e tema.
function lerPrefs() {
  let p = {}; try { p = JSON.parse(fs.readFileSync(ARQ_PREFS, 'utf8')); } catch { /* primeira execução */ }
  const idioma = i18n.idiomas().some(i => i.tag === p.idioma) ? p.idioma : i18n.escolher([process.env.LC_ALL, process.env.LC_MESSAGES, process.env.LANG && process.env.LANG.split('.')[0]].filter(Boolean));
  return { idioma, tema: TEMAS.includes(p.tema) ? p.tema : 'escuro', atualizacoes: p.atualizacoes !== false };
}

// FAP_DEMO=1 (só com FAP_DRYRUN=1): dados fictícios de um Fedora, para screenshots e testes visuais.
const DEMO = process.env.FAP_DEMO === '1' && DRYRUN ? JSON.parse(fs.readFileSync(path.join(__dirname, 'dev', 'demo.json'), 'utf8')) : null;
if (DEMO && process.env.FAP_DEMO_GPUS) DEMO.estado.hardware.gpus = process.env.FAP_DEMO_GPUS.split(',').filter(Boolean);   // só para testar telas por hardware (amd,intel,nvidia)
const manifesto = carregar();
const perfis = planos.carregarPerfis();
const DIR_SALVOS = path.join(ESTADO, 'planos');
const problemas = validar(manifesto);
if (problemas.length) { console.error('Manifesto inválido:\n' + problemas.join('\n')); process.exit(1); }

fs.mkdirSync(path.join(ESTADO, 'execucoes'), { recursive: true });
const execucoes = new Map();   // id -> { eventos:[], clientes:Set, fim:bool }
let tentouAuto = false;   // a verificação automática da chave (pede senha) só roda uma vez por execução do FAP
let emAndamento = null;

const json = (res, cod, obj) => { res.writeHead(cod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const erro = (res, cod, codigo, msg) => json(res, cod, { erro: codigo, mensagem: msg });

function hostOk(req) { return /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || ''); }
function origemOk(req) { const o = req.headers.origin; return !o || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o); }

function lerCorpo(req) {
  return new Promise((ok, no) => {
    let b = '';
    req.on('data', d => { b += d; if (b.length > 65536) { no(Object.assign(new Error('Corpo grande demais'), { cod: 413 })); req.destroy(); } });
    req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch { no(Object.assign(new Error('JSON inválido'), { cod: 400 })); } });
  });
}

// Parâmetros: só os nomes conhecidos passam adiante (a regex é aplicada em receitas.js).
function paramsDe(corpo) {
  const p = {};
  if (corpo.params && typeof corpo.params === 'object') for (const k of Object.keys(require('./lib/receitas').PARAMETROS)) if (corpo.params[k] !== undefined) p[k] = corpo.params[k];
  return p;
}

async function contexto(corpo) {
  const amb = DEMO ? DEMO.estado.ambiente : await ambiente();
  return { fedora: versaoFedora(), usuario: amb.usuario, atomic: amb.atomic, params: paramsDe(corpo), eac: DEMO ? DEMO.eac.contexto : eac.contextoEac(undefined, { estado: ESTADO }), ram: DEMO ? 16 * 2 ** 30 - 400 * 2 ** 20 : sistema.ramBytes(), rpms: DEMO ? [] : sistema.rpmsInstalados(), flathub: DEMO ? null : sistema.flathubEscopo(os.homedir()),  ...(DEMO ? { secureBoot: true, chaveCadastrada: DEMO.secureboot.chaveCadastrada } : await estadoSb()) };
}
// Dados de demonstração das chaves MOK (FAP_DEMO_MOK=1 mostra chaves locais; FAP_DEMO_MOK_BACKUP=1 mostra cópias de chaves removidas).
function demoMok() {
  const mk = require('./lib/mok');
  const c = (i, nome, org, extra = {}) => ({ indice: i, sha1: (nome + i).split('').map(ch => ch.charCodeAt(0).toString(16).padStart(2, '0')).join('').padEnd(40, '0').slice(0, 40), assunto: `CN=${nome}, O=${org}`, emissor: `CN=${nome}, O=${org}`, validade: 'Dec 31 23:59:59 2046 GMT', nome, ...extra });
  const lista = process.env.FAP_DEMO_MOK === '1'
    ? [c(1, 'fedoraca', 'Red Hat, Inc.'), c(2, 'fedora-demo_4102938_9f3a1c', 'fedora-demo'), c(3, 'Ventoy Secure Boot Root CA', 'ventoy.net'), c(4, 'VMware, Inc.', 'VMware')]
    : [c(1, 'fedoraca', 'Red Hat, Inc.')];
  const chaves = lista.map(k => mk.avaliarChave(k, { modulos: process.env.FAP_DEMO_MOK === '1' ? [{ nome: 'nvidia', assinante: 'fedora-demo_4102938_9f3a1c' }, { nome: 'nvidia_drm', assinante: 'fedora-demo_4102938_9f3a1c' }] : [], nvidiaAkmod: process.env.FAP_DEMO_MOK === '1' }));
  const backups = process.env.FAP_DEMO_MOK_BACKUP === '1' ? [{ sha1: 'ab'.repeat(20), nome: 'Ventoy Secure Boot Root CA', classe: 'ventoy', quando: Date.UTC(2026, 11, 20), status: 'removida' }] : [];
  return { lido: true, vazio: false, chaves, semImpressao: false, backups, nvidiaAkmod: process.env.FAP_DEMO_MOK === '1', secureBoot: true };
}
async function estadoSb() { const e = await require('./lib/secureboot').estado().catch(() => null); return { secureBoot: e ? e.secureBoot : null, chaveCadastrada: e ? e.chaveCadastrada : null }; }

function publicarEvento(ex, ev) {
  ex.eventos.push(ev);
  if (ex.eventos.length > 5000) ex.eventos.splice(0, 1000);
  for (const c of ex.clientes) c.write(`data: ${JSON.stringify(ev)}\n\n`);
  if (ev.ev === 'fim' || ev.ev === 'erro' || ev.ev === 'bloqueado') {
    ex.fim = true; for (const c of ex.clientes) c.end();
    fs.writeFile(path.join(ESTADO, 'execucoes', ex.id + '.json'), JSON.stringify({ id: ex.id, ...ex.meta, eventos: ex.eventos }), () => {});
  }
}

// Dependências adicionadas ao plano que o computador já tem (ex.: o driver NVIDIA ao instalar o VA-API): não rodam de novo.
async function depsJaAplicadas(ids, acao) {
  if (acao !== 'aplicar' || !Array.isArray(ids) || DEMO) return [];
  try {
    const { adicionados } = require('./lib/manifesto').resolverPlano(manifesto, ids);
    const itens = adicionados.map(a => manifesto.mapa.get(a.id)).filter(i => i && i.detecta);
    if (!itens.length) return [];
    const inst = await detectar(itens, { estado: ESTADO });
    return itens.filter(i => inst[i.id] === true).map(i => i.id);
  } catch { return []; }
}

function iniciarExecucao(corpo, ctx, plano) {
  const id = crypto.randomBytes(8).toString('hex');
  const ex = { id, ctrl: {}, eventos: [], clientes: new Set(), fim: false, meta: { acao: plano.acao, ids: corpo.ids, quando: Date.now() } };
  // Arquivo-sinal de parada (canal redundante para o helper de root): só se a pasta de runtime padrão existir.
  const rt = process.env.XDG_RUNTIME_DIR;
  if (rt && typeof process.getuid === 'function' && rt === '/run/user/' + process.getuid()) ex.ctrl.arqParar = path.join(rt, 'fap-parar-' + id);
  execucoes.set(id, ex); emAndamento = ex;
  // O FAP anota quando cria/desfaz a entrada Fedora-EAC: é a última camada de detecção quando o usuário comum não consegue ler /boot/loader/entries.
  const marca = path.join(ESTADO, eac.MARCA_ENTRADA);
  const emitir = ev => {
    if (ev.ev === 'item-ok' && ev.id === 'eac-entrada-boot' && !DRYRUN) {
      try { fs.mkdirSync(ESTADO, { recursive: true }); fs.writeFileSync(marca, JSON.stringify({ existe: plano.acao === 'aplicar', quando: Date.now() })); } catch { /* sem marca: só perde a última camada */ }
    }
    publicarEvento(ex, ev);
  };
  const terminou = () => { if (emAndamento === ex) emAndamento = null; };
  rodarPlano({ plano, ctx, ids: corpo.ids, politica: corpo.politica, dryRun: DRYRUN, helper: HELPER, ctrl: ex.ctrl }, emitir)
    .then(terminou, e => { emitir({ ev: 'erro', mensagem: e.message }); terminou(); });
  return id;
}

function estatico(req, res, url) {
  const rel = url === '/' ? '/index.html' : url;
  const arq = path.normalize(path.join(WEB, rel));
  if (!arq.startsWith(WEB + path.sep) || !fs.existsSync(arq) || !fs.statSync(arq).isFile()) return erro(res, 404, 'NAO_ENCONTRADO', 'Não encontrado');
  const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png' };
  res.writeHead(200, { 'Content-Type': tipos[path.extname(arq)] || 'application/octet-stream',
    'Content-Security-Policy': "default-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'", 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(arq).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    if (!hostOk(req)) return erro(res, 403, 'HOST', 'Host não autorizado');
    const url = new URL(req.url, 'http://x').pathname;
    const post = req.method === 'POST';
    if (post) {
      if (!origemOk(req)) return erro(res, 403, 'ORIGEM', 'Origem não autorizada');
      if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return erro(res, 415, 'TIPO', 'Use application/json');
      if (req.headers['x-fap-token'] !== TOKEN) return erro(res, 403, 'TOKEN', 'Token inválido');
    }

    if (req.method === 'GET' && url === '/api/sessao') return json(res, 200, { token: TOKEN, dryRun: DRYRUN, versao: VERSAO, backupSerie1: serie1.LINK_BACKUP, ...lerPrefs() });
    if (req.method === 'GET' && url === '/api/idiomas') return json(res, 200, { padrao: i18n.PADRAO, idiomas: i18n.idiomas() });
    let mi;
    if (req.method === 'GET' && (mi = url.match(/^\/api\/i18n\/([A-Za-z-]{2,10})$/))) {
      const d = i18n.dicionario(mi[1]);
      return d ? json(res, 200, d) : erro(res, 404, 'IDIOMA_INVALIDO', 'Idioma indisponível');
    }
    if (post && url === '/api/preferencias') {
      const c = await lerCorpo(req), atual = lerPrefs();
      if (c.idioma !== undefined && !i18n.idiomas().some(i => i.tag === c.idioma)) return erro(res, 400, 'IDIOMA_INVALIDO', 'Idioma indisponível');
      if (c.tema !== undefined && !TEMAS.includes(c.tema)) return erro(res, 400, 'PREFERENCIA_INVALIDA', 'Tema inválido');
      if (c.atualizacoes !== undefined && typeof c.atualizacoes !== 'boolean') return erro(res, 400, 'PREFERENCIA_INVALIDA', 'Valor inválido');
      const novo = { idioma: c.idioma ?? atual.idioma, tema: c.tema ?? atual.tema, atualizacoes: c.atualizacoes ?? atual.atualizacoes };
      fs.writeFileSync(ARQ_PREFS, JSON.stringify(novo));
      return json(res, 200, novo);
    }
    // Seleção do modo avançado (não é um plano: não se salva nem se exporta). Fica no servidor para sobreviver a reinício.
    if (req.method === 'GET' && url === '/api/selecao') {
      let o = { ids: [], params: {} }; try { o = JSON.parse(fs.readFileSync(path.join(ESTADO, 'selecao.json'), 'utf8')); } catch { /* vazia */ }
      return json(res, 200, { ids: (o.ids || []).filter(id => manifesto.mapa.has(id)), params: o.params || {} });
    }
    if (post && url === '/api/selecao') {
      const c = await lerCorpo(req);
      if (!Array.isArray(c.ids) || c.ids.length > 300 || c.ids.some(id => typeof id !== 'string' || !manifesto.mapa.has(id) || manifesto.mapa.get(id).tipo === 'consulta')) return erro(res, 400, 'PEDIDO_INVALIDO', 'Seleção inválida');
      const params = {}; for (const [k, v] of Object.entries(c.params || {})) if (/^[a-z]{2,20}$/.test(k) && /^[0-9A-Za-z._+-]{1,64}$/.test(String(v))) params[k] = v;
      fs.writeFileSync(path.join(ESTADO, 'selecao.json'), JSON.stringify({ ids: [...new Set(c.ids)], params }));
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && url === '/api/ambiente') return json(res, 200, await ambiente());
    if (req.method === 'GET' && url === '/api/itens') return json(res, 200, { versao: 1, itens: manifesto.itens.map(({ aplicar, desfazer, ...resto }) => ({ ...resto, temDesfazer: !!desfazer })) });
    let m;
    if (DEMO && req.method === 'GET' && url === '/api/estado') {
      const e = DEMO.estado, inst = Object.fromEntries(manifesto.itens.filter(i => i.tipo !== 'consulta').map(i => [i.id, e.instaladoIds.includes(i.id)]));
      return json(res, 200, { ambiente: e.ambiente, hardware: e.hardware, instalado: inst, essencial: planos.essencial(perfis, e.hardware, inst) });
    }
    if (DEMO && req.method === 'GET' && url === '/api/eac') {
      const bootDemo = eac.bootAtual(process.env.FAP_DEMO_BOOT === '1' ? { ler: f => ({ '/proc/cmdline': 'root=/x quiet lockdown=integrity intel_iommu=on iommu.passthrough=0 sysctl.kernel.kexec_load_disabled=1', '/sys/kernel/security/lockdown': 'none [integrity] confidentiality', '/proc/sys/kernel/kexec_load_disabled': '1', '/sys/kernel/security/lsm': 'lockdown,capability,yama,bpf', '/proc/cpuinfo': 'GenuineIntel' }[f] ?? null), listar: () => ['dmar0'] } : undefined);
      if (process.env.FAP_DEMO_MOK !== '1') return json(res, 200, { ...DEMO.eac, boot: bootDemo });
      const nomes = ['fedora-demo_4102938_9f3a1c', 'Ventoy Secure Boot Root CA', 'VMware, Inc.'];
      const ag = eac.agruparChaves(nomes);
      return json(res, 200, { ...DEMO.eac, boot: bootDemo, resumo: { ...DEMO.eac.resumo, passou: DEMO.eac.resumo.passou - 1 }, requisitos: DEMO.eac.requisitos.map(q => q.id === 'mok-conhecidas' ? { ...q, estado: 'falhou', detalhe: 'mok-local', variante: 'mok-local', chaves: ag, total: nomes.length } : q) });
    }
    if (DEMO && req.method === 'GET' && url === '/api/kernels') return json(res, 200, { kernels: DEMO.kernels });
    if (DEMO && req.method === 'GET' && (m = url.match(/^\/api\/consultas\/([a-z0-9-]+)$/)) && DEMO.consultas[m[1]]) return json(res, 200, DEMO.consultas[m[1]]);
    if (req.method === 'GET' && url === '/api/perfis' && DEMO) return json(res, 200, { perfis: perfis.perfis.map(p => ({ id: p.id, icone: p.icone, rota: p.rota || null, atalhos: p.atalhos || [], avisos: p.avisos || [], opcionais: p.opcionais || [], itens: planos.resolverPerfil(perfis, p.id, DEMO.estado.hardware) })) });
    if (req.method === 'GET' && url === '/api/estado') {
      const [amb, hw] = await Promise.all([ambiente(), detectarHardware()]);
      const itensDet = manifesto.itens.filter(i => i.tipo !== 'consulta');
      const inst = await detectar(itensDet, { estado: ESTADO });
      return json(res, 200, { ambiente: amb, hardware: hw, instalado: inst, essencial: planos.essencial(perfis, hw, inst) });
    }
    if (req.method === 'GET' && url === '/api/perfis') {
      const hw = await detectarHardware();
      return json(res, 200, { perfis: perfis.perfis.map(p => ({ id: p.id, icone: p.icone, rota: p.rota || null, atalhos: p.atalhos || [], avisos: p.avisos || [], opcionais: p.opcionais || [], itens: planos.resolverPerfil(perfis, p.id, hw) })) });
    }
    if (post && url === '/api/plano/exportar') {
      const c = await lerCorpo(req);
      const v = planos.validarPlano({ formato: planos.FORMATO, versao: 1, nome: c.nome, itens: c.itens, params: c.params }, manifesto);
      const acao = c.acao === 'desfazer' ? 'desfazer' : 'aplicar';
      const conteudo = c.formato === 'sh' ? planos.exportarSh(v.nome, planejar(manifesto, v.itens, acao, await contexto({ params: v.params })))
                                          : planos.exportarJson(v.nome, v.itens, v.params);
      return json(res, 200, { nome: v.nome, formato: c.formato === 'sh' ? 'sh' : 'json', conteudo });
    }
    if (post && url === '/api/plano/salvar') {    // grava em ~/Downloads (o container WebKit não baixa por blob)
      const c = await lerCorpo(req);
      const v = planos.validarPlano({ formato: planos.FORMATO, versao: 1, nome: c.nome, itens: c.itens, params: c.params }, manifesto);
      const sh = c.formato === 'sh';
      const conteudo = sh ? planos.exportarSh(v.nome, planejar(manifesto, v.itens, 'aplicar', await contexto({ params: v.params }))) : planos.exportarJson(v.nome, v.itens, v.params);
      const caminho = planos.salvarArquivo(planos.dirDownloads(), 'fap-' + planos.slug(v.nome), sh ? 'sh' : 'json', conteudo);
      if (sh) fs.chmodSync(caminho, 0o755);
      return json(res, 200, { caminho });
    }
    if (post && url === '/api/plano/importar') {
      const c = await lerCorpo(req);
      let obj = c.plano; if (typeof c.texto === 'string') { try { obj = JSON.parse(c.texto.slice(0, 60000)); } catch { return erro(res, 400, 'PLANO_INVALIDO', 'JSON inválido'); } }
      return json(res, 200, planos.validarPlano(obj, manifesto));
    }
    if (req.method === 'GET' && url === '/api/planos') return json(res, 200, { planos: planos.listarSalvos(DIR_SALVOS) });
    if (post && url === '/api/planos') {
      const c = await lerCorpo(req);
      const v = planos.validarPlano({ formato: planos.FORMATO, versao: 1, nome: c.nome, itens: c.itens, params: c.params }, manifesto);
      return json(res, 200, { id: planos.gravarSalvo(DIR_SALVOS, v) });
    }
    if (req.method === 'GET' && (m = url.match(/^\/api\/planos\/([a-z0-9-]{1,50})$/))) return json(res, 200, planos.lerSalvo(DIR_SALVOS, m[1]));
    if (post && (m = url.match(/^\/api\/planos\/([a-z0-9-]{1,50})\/apagar$/))) { planos.apagarSalvo(DIR_SALVOS, m[1]); return json(res, 200, { ok: true }); }
    if (req.method === 'GET' && url === '/api/kernels') {
      const r = await require('./lib/exec-seguro').rodarLeitura('rpm', ['-q', 'kernel-core', '--qf', '%{VERSION}-%{RELEASE}.%{ARCH}\\n']);
      const emUso = os.release();
      return json(res, 200, { kernels: r.ok ? r.saida.split('\n').map(x => x.trim()).filter(x => /^[0-9][0-9A-Za-z._+-]{2,60}$/.test(x)).map(v => ({ versao: v, emUso: v === emUso })) : [] });
    }
    if (req.method === 'GET' && url === '/api/eac') return json(res, 200, { ...(await eac.verificar()), contexto: eac.contextoEac(undefined, { estado: ESTADO }), boot: eac.bootAtual() });
    if (req.method === 'GET' && (m = url.match(/^\/api\/consultas\/([a-z0-9-]+)$/))) {
      const it = manifesto.mapa.get(m[1]);
      if (!it || it.tipo !== 'consulta') return erro(res, 404, 'ITEM_DESCONHECIDO', 'Consulta desconhecida');
      return json(res, 200, await consultar(it.consulta));
    }
    if (post && url === '/api/previa') {
      const corpo = await lerCorpo(req);
      const plano = planejar(manifesto, corpo.ids, corpo.acao, { ...(await contexto(corpo)), semDep: await depsJaAplicadas(corpo.ids, corpo.acao) });
      const impacto = plano.acao === 'desfazer' && !DRYRUN ? await previaDnf.impacto(previaDnf.pacotesDeRemocao(plano)) : null;
      const reqs = require('./lib/requisitos');
      const requisitos = plano.acao !== 'aplicar' || (DRYRUN && !DEMO) ? [] :
        await reqs.avaliar(manifesto, plano.fases.map(f => f.id), DEMO ? { eac: DEMO.eac, moks: DEMO.moks || [], run: async () => ({ ok: false, saida: '' }), existe: () => false, kernel: '6.17.1', cpuinfo: 'vmx' } : {}).catch(() => []);
      return json(res, 200, { acao: plano.acao, impacto, requisitos, fases: descrever(plano), adicionados: plano.adicionados, conflitos: plano.conflitos,
        bloqueios: plano.bloqueios, avisos: plano.avisos, pedeReinicio: plano.pedeReinicio, precisaRoot: plano.precisaRoot });
    }
    if (post && url === '/api/executar') {
      const corpo = await lerCorpo(req);
      if (emAndamento && !emAndamento.fim) return erro(res, 409, 'OCUPADO', 'Já existe uma execução em andamento');
      if (Array.isArray(corpo.ids) && corpo.ids.includes('secureboot-chave')) require('./lib/secureboot').definirVerificacao(null);   // chave nova: o que foi verificado deixa de valer
      const ctx = { ...(await contexto(corpo)), semDep: await depsJaAplicadas(corpo.ids, corpo.acao) };
      const plano = planejar(manifesto, corpo.ids, corpo.acao, ctx);
      if (plano.bloqueios.length) return json(res, 422, { erro: 'BLOQUEADO', bloqueios: plano.bloqueios });
      if (plano.conflitos.length) return json(res, 422, { erro: 'CONFLITO', conflitos: plano.conflitos });
      return json(res, 202, { id: iniciarExecucao(corpo, ctx, plano) });
    }
    if (req.method === 'GET' && url === '/api/flathub') {
      return json(res, 200, DEMO ? { sistema: true, usuario: !!process.env.FAP_DEMO_FLATHUB_DUP } : sistema.flathubRemotos(os.homedir()));
    }
    if (req.method === 'GET' && url === '/api/nvidia') {
      if (DEMO) return json(res, 200, DEMO.nvidia || { placa: { sabe: true, detectada: false }, liberado: { driver: false, extras: false }, passo: 'sem-placa' });
      return json(res, 200, await require('./lib/nvidia').estado(require('./lib/exec-seguro').rodarLeitura));
    }
    if (req.method === 'GET' && url === '/api/secureboot') {
      return json(res, 200, DEMO ? (process.env.FAP_DEMO_SEM_CHAVE === '1' ? { ...DEMO.secureboot, chaveCriada: false, chaveCadastrada: false } : DEMO.secureboot) : await require('./lib/secureboot').estado());
    }
    if (post && url === '/api/secureboot/cadastrar') {
      const sb = require('./lib/secureboot');
      const corpo = await lerCorpo(req);
      if (!sb.validarSenha(corpo.senha)) return erro(res, 400, 'SENHA_MOK', 'A senha provisória precisa ter de 8 a 16 letras e números.');
      if (emAndamento && !emAndamento.fim) return erro(res, 409, 'OCUPADO', 'Já existe uma execução em andamento');
      if (DRYRUN) return json(res, 200, { ok: true, simulado: true });
      const r = await require('./lib/desinstalar').chamarHelper({ acao: 'mok-importar', senha: corpo.senha });
      sb.definirVerificacao(null);
      if (!r.ok) return erro(res, r.autorizacao ? 403 : 500, r.autorizacao ? 'autorizacao' : 'HELPER', r.autorizacao ? 'Autorização cancelada ou negada.' : 'Não foi possível pedir o cadastro da chave (' + r.mensagem + ').');
      return json(res, 200, { ok: true });
    }
    if (post && url === '/api/eac/verificar-entrada') {
      if (emAndamento && !emAndamento.fim) return erro(res, 409, 'OCUPADO', 'Já existe uma execução em andamento');
      if (DRYRUN) return json(res, 200, { ok: true, simulado: true, existe: null });
      const r = await require('./lib/desinstalar').chamarHelper({ acao: 'eac-verificar' });
      if (!r.ok) return erro(res, r.autorizacao ? 403 : 500, r.autorizacao ? 'autorizacao' : 'HELPER', r.autorizacao ? 'Autorização cancelada ou negada.' : 'Não foi possível verificar a entrada.');
      const existe = r.dados && typeof r.dados.existe === 'boolean' ? r.dados.existe : null;
      if (existe !== null) { try { fs.mkdirSync(ESTADO, { recursive: true }); fs.writeFileSync(path.join(ESTADO, eac.MARCA_ENTRADA), JSON.stringify({ existe, quando: Date.now() })); } catch { /* sem marca */ } }
      return json(res, 200, { ok: true, existe });
    }
    if (post && url === '/api/secureboot/verificar') {
      const sb = require('./lib/secureboot');
      const corpo = await lerCorpo(req);
      if (emAndamento && !emAndamento.fim) return erro(res, 409, 'OCUPADO', 'Já existe uma execução em andamento');
      if (DRYRUN) return json(res, 200, { ok: true, simulado: true, cadastrada: null });
      if (corpo.auto && tentouAuto) return json(res, 200, { ok: true, ignorado: true });   // a pessoa já viu o pedido de senha nesta execução: não insiste
      tentouAuto = true;
      const r = await require('./lib/desinstalar').chamarHelper({ acao: 'mok-verificar' });
      if (!r.ok) return erro(res, r.autorizacao ? 403 : 500, r.autorizacao ? 'autorizacao' : 'HELPER', r.autorizacao ? 'Autorização cancelada ou negada.' : 'Não foi possível verificar a chave.');
      const c = r.dados && typeof r.dados.cadastrada === 'boolean' ? r.dados.cadastrada : null;
      sb.definirVerificacao({ cadastrada: c });
      return json(res, 200, { ok: true, cadastrada: c, detalhe: r.dados ? r.dados.detalhe : null });
    }
    // ---- chaves MOK: ver (qualquer usuário), pedir remoção/restauração/cancelamento (helper de root, uma senha) ----
    if (req.method === 'GET' && url === '/api/mok') {
      if (DEMO) return json(res, 200, demoMok());
      const sbm = require('./lib/secureboot'), run = require('./lib/exec-seguro').rodarLeitura;
      const an = await eac.analisarModulos(run).catch(() => null);
      const rpm = await run('rpm', ['-q', 'akmod-nvidia', 'akmod-nvidia-open', 'akmod-nvidia-580xx']);
      const e = await require('./lib/mok').estado({ run, modulos: an ? an.externos : [], nvidiaAkmod: /^akmod-nvidia(-open|-580xx)?-\d/m.test(rpm.saida || '') });
      return json(res, 200, { ...e, secureBoot: await sbm.secureBootLigado(run).catch(() => null) });
    }
    if (post && (m = url.match(/^\/api\/mok\/(remover|restaurar|cancelar)$/))) {
      const sb = require('./lib/secureboot'), mk = require('./lib/mok');
      const corpo = await lerCorpo(req), acao = m[1];
      if (acao !== 'cancelar') {
        if (!Array.isArray(corpo.fps) || !corpo.fps.length || corpo.fps.length > 50 || !corpo.fps.every(f => typeof f === 'string' && mk.SHA1.test(mk.normFp(f)))) return erro(res, 400, 'MOK_CHAVES', 'Escolha pelo menos uma chave.');
        if (!sb.validarSenha(corpo.senha)) return erro(res, 400, 'SENHA_MOK', 'A senha provisória precisa ter de 8 a 16 letras e números.');
      }
      if (emAndamento && !emAndamento.fim) return erro(res, 409, 'OCUPADO', 'Já existe uma execução em andamento');
      if (DRYRUN) return json(res, 200, { ok: true, simulado: true });
      const r = await require('./lib/desinstalar').chamarHelper({ acao: 'mok-' + acao, fps: acao === 'cancelar' ? undefined : corpo.fps.map(mk.normFp), senha: acao === 'cancelar' ? undefined : corpo.senha });
      sb.definirVerificacao(null);
      if (!r.ok) return erro(res, r.autorizacao ? 403 : 500, r.autorizacao ? 'autorizacao' : 'HELPER', r.autorizacao ? 'Autorização cancelada ou negada.' : 'Não foi possível concluir o pedido (' + r.mensagem + ').');
      return json(res, 200, { ok: true });
    }
    // ---- atualização pelo GitHub (só consulta; instalar exige o clique e a senha do sistema) ----
    if (req.method === 'GET' && (url === '/api/atualizacao' || url === '/api/atualizacao?forcar=1')) {
      const forcar = url.endsWith('forcar=1');
      if (!forcar && lerPrefs().atualizacoes === false) return json(res, 200, { atual: VERSAO, desligado: true });
      if (DEMO) return json(res, 200, process.env.FAP_DEMO_UPDATE === '1' ? { atual: VERSAO, disponivel: true, ultima: { tag: 'v2.1.4', versao: '2.1.4', notas: 'Correções e melhorias.', url: '' } } : { atual: VERSAO, disponivel: false });
      if (forcar || !cacheAtualizacao || Date.now() - cacheAtualizacao.t > 6 * 3600e3) cacheAtualizacao = { t: Date.now(), r: await atualizacao.verificar(VERSAO) };
      return json(res, 200, cacheAtualizacao.r);
    }
    if (post && url === '/api/atualizar') {
      const corpo = await lerCorpo(req);
      if (emAndamento && !emAndamento.fim) return erro(res, 409, 'OCUPADO', 'Já existe uma execução em andamento');
      const conhecida = DEMO ? { tag: 'v2.1.4' } : cacheAtualizacao && cacheAtualizacao.r.ultima;
      // Só se atualiza para a versão que a verificação encontrou; o navegador não escolhe a tag livremente.
      if (!conhecida || corpo.tag !== conhecida.tag || !atualizacao.TAG_OK.test(corpo.tag)) return erro(res, 400, 'PEDIDO_INVALIDO', 'Versão desconhecida; verifique de novo.');
      if (DRYRUN) return json(res, 200, { ok: true, simulado: true, tag: corpo.tag });
      const r = await require('./lib/desinstalar').chamarHelper({ acao: 'atualizar-fap', tag: corpo.tag }, HELPER);
      if (!r.ok) return erro(res, r.autorizacao ? 403 : 500, r.autorizacao ? 'autorizacao' : 'HELPER', r.autorizacao ? 'Autorização cancelada ou negada.' : 'Não foi possível atualizar (' + r.mensagem + ').');
      json(res, 200, { ok: true, tag: corpo.tag });
      return void setTimeout(() => process.exit(0), 1500);   // o servidor antigo sai; abra o FAP de novo
    }
    // ---- FAP série 1 (descontinuada): detecta e remove o aplicativo antigo (só a pasta pessoal; sem senha) ----
    if (req.method === 'GET' && url === '/api/serie1') return json(res, 200, DEMO ? { ...(process.env.FAP_DEMO_SERIE1 === '1' ? DEMO.serie1 : { instalada: false, versao: null, itens: [] }), backup: serie1.LINK_BACKUP } : serie1.detectar());
    if (post && url === '/api/serie1/remover') {
      const corpo = await lerCorpo(req);
      if (corpo.confirmar !== true) return erro(res, 400, 'PEDIDO_INVALIDO', 'Falta a confirmação.');
      if (emAndamento && !emAndamento.fim) return erro(res, 409, 'OCUPADO', 'Já existe uma execução em andamento');
      if (DEMO) return json(res, 200, { ok: true, simulado: true, removidos: DEMO.serie1.itens.map(i => i.caminho) });
      return json(res, 200, { ok: true, ...serie1.remover(os.homedir(), { simular: DRYRUN }) });
    }
    if (post && url === '/api/desinstalar-fap') {
      const corpo = await lerCorpo(req);
      if (emAndamento && !emAndamento.fim) return erro(res, 409, 'OCUPADO', 'Já existe uma execução em andamento');
      const apagarDados = corpo.dados === true;
      const restaurarAvisos = corpo.restaurarAvisos === true;
      if (DRYRUN) return json(res, 200, { ok: true, simulado: true, dados: apagarDados, avisos: restaurarAvisos, atalhos: 0 });
      let avisosRestaurados = false;
      if (restaurarAvisos) { try { const av = require('./lib/avisos-usuario'); if (av.ativo(os.homedir())) { av.restaurar(os.homedir()); avisosRestaurados = true; } } catch { /* o desinstalar segue mesmo assim */ } }
      const r = await require('./lib/desinstalar').desinstalarViaHelper();
      if (!r.ok) return erro(res, r.autorizacao ? 403 : 500, r.autorizacao ? 'autorizacao' : 'HELPER', r.autorizacao ? 'Autorização cancelada ou negada.' : 'Não foi possível remover o FAP (' + r.mensagem + ').');
      if (apagarDados && path.basename(ESTADO) === 'fap') { try { fs.rmSync(ESTADO, { recursive: true, force: true }); } catch { /* segue */ } }
      let atalhos = 0; try { atalhos = require('./lib/atalhos-usuario').removerAtalhos(os.homedir()).length; } catch { /* atalho que sobrar só precisa ser apagado à mão */ }
      json(res, 200, { ok: true, dados: apagarDados, avisos: avisosRestaurados, atalhos });
      return void setTimeout(() => process.exit(0), 1500);
    }
    if (req.method === 'GET' && url === '/api/execucao-atual') return json(res, 200, { id: emAndamento && !emAndamento.fim ? emAndamento.id : null });
    if (post && (m = url.match(/^\/api\/execucoes\/([0-9a-f]{16})\/parar$/))) {
      const ex = execucoes.get(m[1]);
      if (!ex) return erro(res, 404, 'NAO_ENCONTRADO', 'Execução desconhecida');
      if (ex.ctrl.pedirParada) ex.ctrl.pedirParada(); else ex.ctrl.parou = true;
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && (m = url.match(/^\/api\/execucoes\/([0-9a-f]{16})\/eventos$/))) {
      const ex = execucoes.get(m[1]);
      if (!ex) return erro(res, 404, 'NAO_ENCONTRADO', 'Execução desconhecida');
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      for (const ev of ex.eventos) res.write(`data: ${JSON.stringify(ev)}\n\n`);
      if (ex.fim) return res.end();
      ex.clientes.add(res); req.on('close', () => ex.clientes.delete(res));
      return;
    }
    if (req.method === 'GET' && !url.startsWith('/api/')) return estatico(req, res, url);
    return erro(res, 404, 'NAO_ENCONTRADO', 'Rota desconhecida');
  } catch (e) {
    const cod = e.cod || (['PLANO_INVALIDO', 'ITEM_DESCONHECIDO', 'RECEITA_INVALIDA', 'NAO_EXECUTAVEL'].includes(e.codigo) ? 400 : 500);
    if (cod === 500) console.error('[FAP]', e);
    return erro(res, cod, e.codigo || 'ERRO', cod === 500 ? 'Erro interno' : e.message);
  }
});

if (require.main === module) server.listen(PORTA, '127.0.0.1', () => console.log(`FAP 2.0 em http://127.0.0.1:${PORTA}${DRYRUN ? ' (dry-run)' : ''}`));
module.exports = { server, TOKEN };

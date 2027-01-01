'use strict';
// Receitas: transformam os passos DECLARATIVOS do manifesto em comandos
// concretos (argv, sem shell). O navegador nunca fornece texto de comando:
// só ids (e parâmetros validados por regex). Este módulo é compartilhado
// pelo servidor (prévia) e pelo helper privilegiado (execução).

const fs = require('fs');
const { perfilZram } = require('./sistema');

// Subcomandos permitidos por ferramenta.
const PERMITIDOS = {
  dnf: new Set(['install', 'remove', 'swap', 'group', 'config-manager', 'copr',
                'clean', 'autoremove', 'makecache']),
  flatpak: new Set(['install', 'uninstall', 'remote-add', 'remote-delete']),
  systemctl: new Set(['enable', 'disable', 'start', 'stop', 'daemon-reload']),
  grubby: new Set(['--update-kernel=ALL', '--add-kernel', '--remove-kernel']),
  timedatectl: new Set(['set-local-rtc']),
  localectl: new Set(['set-locale']),
};

// Caracteres aceitos em qualquer argumento vindo do manifesto. Sem espaço,
// aspas, `;`, `|`, `&`, crase, `<`, `>` ou quebra de linha.
const ARG_OK = /^[A-Za-z0-9_@%+=:,.\/$*~{}\-]+$/;

// Arquivos que o FAP pode escrever/remover como root.
const PREFIXOS_ESCRITA = [
  '/etc/sysctl.d/99-fap-',
  '/etc/yum.repos.d/',
  '/usr/share/applications/fap-webapp-',
  '/usr/share/pixmaps/fap-webapp-',
  '/etc/modules-load.d/ntsync.conf',
  '/etc/sysctl.d/99-fap-eac.conf',
  '/etc/systemd/zram-generator.conf.d/99-fap-',
];

// Parâmetros que o navegador pode enviar, cada um com regex fechada.
const PARAMETROS = {
  conexoes: /^(?:[1-9]|1\d|20)$/,
  avisoDias: /^(?:5|10|15|20|25)(?:,(?:5|10|15|20|25)){0,4}$/,
  kernel: /^[0-9][0-9A-Za-z._+-]{2,60}$/,
  lichiiBuild: /^(?:standard|pgo)$/,
  edenBuild: /^(?:amd64|legacy|steamdeck|rog-ally)-(?:pgo|standard)$/,
};

function erro(msg) { const e = new Error(msg); e.codigo = 'RECEITA_INVALIDA'; return e; }

function versaoFedora(osReleasePath = process.env.FAP_OS_RELEASE || '/etc/os-release') {
  const txt = fs.readFileSync(osReleasePath, 'utf8');
  const m = txt.match(/^VERSION_ID="?(\d+)"?$/m);
  if (!m) throw erro('Não foi possível ler VERSION_ID do os-release');
  return m[1];
}

// Parâmetros de boot que o EAC Linux v2 pede (guia do easy.ac e instrução do próprio launcher da Epic). Valores do SISTEMA, nunca do navegador.
// 'lsm=' só entra se o BPF LSM não estiver ativo (no Fedora costuma estar). IOMMU: 'intel_iommu=on' só existe na Intel; na AMD o IOMMU liga sozinho quando a BIOS o ativa.
function argsEac(e) {
  const args = ['lockdown=integrity', 'iommu.passthrough=0', 'sysctl.kernel.kexec_load_disabled=1'];
  if (e.cpu === 'intel') args.splice(1, 0, 'intel_iommu=on');
  if (!e.lsm.split(',').includes('bpf')) args.splice(1, 0, 'lsm=' + e.lsm + ',bpf');
  return args;
}
function subst(arg, params) {
  return arg.replace(/\{\{(\w+)\}\}/g, (_, nome) => {
    const re = PARAMETROS[nome];
    if (!re) throw erro('Parâmetro desconhecido: ' + nome);
    const v = params && params[nome];
    if (typeof v !== 'string' && typeof v !== 'number') throw erro('Parâmetro ausente: ' + nome);
    if (!re.test(String(v))) throw erro('Parâmetro inválido: ' + nome);
    return String(v);
  });
}

function checarArgv(argv) {
  const [bin, sub] = argv;
  const ok = PERMITIDOS[bin];
  if (ok && bin !== 'grubby' && !ok.has(sub)) throw erro(`${bin} ${sub}: subcomando não permitido`);
  if (bin === 'grubby' && !ok.has(argv[1].split('=')[0]) && argv[1] !== '--update-kernel=ALL') throw erro('grubby: operação não permitida');
  for (const a of argv) if (!ARG_OK.test(a)) throw erro('Argumento fora do padrão seguro: ' + JSON.stringify(a));
  return argv;
}

function checarCaminho(p) {
  if (!PREFIXOS_ESCRITA.some(pre => p.startsWith(pre)) || p.includes('..') || /[\s;|&`$<>]/.test(p)) {
    throw erro('Caminho não permitido: ' + p);
  }
}

// Resolve um passo declarativo em uma ação executável.
// Retorna { tipo:'argv', argv, como:'root'|'usuario' } | { tipo:'escrever'|'remover', ... }
function resolverPasso(passo, ctx) {
  const params = (ctx && ctx.params) || {};
  switch (passo.t) {
    case 'flatpak': {
      // Escopo explícito: --user roda SEM privilégio (padrão do Flathub); --system exige root.
      // '{escopo}': onde o Flathub já está (ctx.flathub). Sem Flathub ainda, o item flatpak-flathub o cria no SISTEMA.
      if (passo.args.includes('{escopo}')) passo = { ...passo, args: passo.args.map(a => a === '{escopo}' ? (ctx && ctx.flathub === 'usuario' ? '--user' : '--system') : a) };
      const user = passo.args.includes('--user'), sys = passo.args.includes('--system');
      if (user === sys) throw erro('flatpak: declare --user ou --system');
      const argv = ['flatpak', ...passo.args.map(a => subst(a, params))];
      return { tipo: 'argv', argv: checarArgv(argv), como: user ? 'usuario' : 'root' };
    }
    case 'dnf': case 'systemctl': case 'timedatectl': case 'localectl': {
      const argv = [passo.t, ...passo.args.map(a => subst(a, params))];
      return { tipo: 'argv', argv: checarArgv(argv), como: 'root' };
    }
    case 'grubby': {
      const argv = ['grubby', '--update-kernel=ALL', ...passo.args.map(a => subst(a, params))];
      return { tipo: 'argv', argv: checarArgv(argv), como: 'root' };
    }
    case 'eac-entrada': {
      // Entrada de boot separada (a Epic sugere). Valores vêm do SISTEMA (ctx.eac), nunca do navegador.
      const e = ctx && ctx.eac;
      if (e && e.entradaExiste) { const x = erro('Já existe uma entrada Fedora-EAC'); x.motivo = 'entrada-existe'; throw x; }
      if (!e || !/^[0-9][0-9A-Za-z._+-]{2,60}$/.test(e.kernel || '') || !/^[a-z0-9_,]+$/.test(e.lsm || '') || !['intel', 'amd'].includes(e.cpu)) { const x = erro('Dados do sistema para o EAC indisponíveis'); x.motivo = 'dados-sistema'; throw x; }
      // Mesmos parâmetros do guia oficial do Fedora no easy.ac (lockdown, IOMMU sem passthrough, kexec desabilitado no boot),
      // só que numa entrada separada. 'lsm=' só entra se o BPF LSM não estiver ativo (no Fedora costuma estar). IOMMU: 'intel_iommu=on' só existe na Intel;
      // na AMD o IOMMU liga sozinho quando a BIOS o ativa, então não se passa parâmetro de ligar.
      const args = argsEac(e);
      const fixos = ['grubby', '--add-kernel=/boot/vmlinuz-' + e.kernel, '--copy-default', '--title=Fedora-EAC', '--initrd=/boot/initramfs-' + e.kernel + '.img'];
      checarArgv(fixos); args.forEach(a => checarArgv([a]));
      return { tipo: 'argv', como: 'root', argv: [...fixos, '--args=' + args.join(' ')] };
    }
    case 'eac-padrao':
      if (passo.modo !== 'definir' && passo.modo !== 'restaurar') throw erro('Modo inválido para a entrada padrão do EAC');
      return { tipo: 'eac-padrao', modo: passo.modo, como: 'root' };
    case 'grubby-remover-entrada':
      return { tipo: 'argv', como: 'root', argv: checarArgv(['grubby', '--remove-kernel=TITLE=' + passo.titulo]), tolerante: true };
    case 'zram-conf': case 'zram-sysctl': {
      // Perfil por RAM física (guia "ZRAM com zstd"). A RAM vem do sistema (ctx.ram), nunca do navegador.
      const perfil = perfilZram(ctx && ctx.ram);
      if (!perfil) { const x = erro('RAM do sistema indisponível'); x.motivo = 'dados-sistema'; throw x; }
      if (passo.t === 'zram-conf') {
        // Drop-in do zram-generator: não toca no arquivo do usuário nem no padrão do Fedora.
        return { tipo: 'escrever', como: 'root', caminho: '/etc/systemd/zram-generator.conf.d/99-fap-zram.conf',
          conteudo: `[zram0]\nzram-size = ${perfil.tamanho}\ncompression-algorithm = zstd\n` };
      }
      return { tipo: 'escrever', como: 'root', caminho: '/etc/sysctl.d/99-fap-zram.conf',
        conteudo: `vm.swappiness = ${perfil.swappiness}\nvm.page-cluster = 0\nvm.watermark_boost_factor = 0\nvm.watermark_scale_factor = 125\n` };
    }
    case 'kmodgenca':   // cria a chave de assinatura de módulos (só se não existir)
      return { tipo: 'argv', argv: ['kmodgenca', '-a'], como: 'root' };
    case 'sysctl-recarregar':
      return { tipo: 'argv', argv: ['sysctl', '--system'], como: 'root' };
    case 'rpmfusion': {
      const v = (ctx && ctx.fedora) || versaoFedora();
      const base = 'https://mirrors.rpmfusion.org';
      return { tipo: 'argv', como: 'root', argv: checarArgv(['dnf', 'install', '-y',
        `${base}/free/fedora/rpmfusion-free-release-${v}.noarch.rpm`,
        `${base}/nonfree/fedora/rpmfusion-nonfree-release-${v}.noarch.rpm`]) };
    }
    case 'escrever':
      checarCaminho(passo.caminho);
      return { tipo: 'escrever', caminho: passo.caminho, conteudo: passo.conteudo, como: 'root' };
    case 'remover':
      checarCaminho(passo.caminho);
      return { tipo: 'remover', caminho: passo.caminho, como: 'root' };
    case 'grupo': {
      const usuario = ctx && ctx.usuario;
      if (!usuario || !/^[a-z_][a-z0-9_-]{0,31}$/.test(usuario)) throw erro('Usuário inválido');
      if (!/^[a-z_][a-z0-9_-]{0,31}$/.test(passo.grupo)) throw erro('Grupo inválido');
      const argv = passo.op === 'add' ? ['usermod', '-aG', passo.grupo, usuario]
                                      : ['gpasswd', '-d', usuario, passo.grupo];
      return { tipo: 'argv', argv, como: 'root', tolerante: passo.op !== 'add' };
    }
    case 'usuario-escrever':      // arquivo dentro do HOME, executado SEM privilégio
      if (!/^\.(config|local)\/[\w./-]+$/.test(passo.caminho) || passo.caminho.includes('..')) throw erro('Caminho de usuário inválido');
      return { tipo: 'escrever-usuario', caminho: passo.caminho, conteudo: passo.conteudo, como: 'usuario' };
    case 'usuario-remover':
      if (!/^\.(config|local)\/[\w./-]+$/.test(passo.caminho) || passo.caminho.includes('..')) throw erro('Caminho de usuário inválido');
      return { tipo: 'remover-usuario', caminho: passo.caminho, como: 'usuario' };
    case 'sh': {
      // Válvula de escape: texto FIXO do manifesto (nunca do navegador).
      if (typeof passo.script !== 'string' || !passo.script) throw erro('script vazio');
      return { tipo: 'argv', argv: ['bash', '-euo', 'pipefail', '-c', subst(passo.script, params)], como: 'root', escape: true };
    }
    case 'sh-usuario': {
      // Como 'sh', mas recebe o nome do usuário (vindo do sistema, validado) em $1.
      if (typeof passo.script !== 'string' || !passo.script) throw erro('script vazio');
      const u = ctx && ctx.usuario;
      if (!u || !/^[a-z_][a-z0-9_-]{0,31}$/.test(u)) throw erro('Usuário inválido');
      return { tipo: 'argv', argv: ['bash', '-euo', 'pipefail', '-c', subst(passo.script, params), 'fap', u], como: 'root', escape: true };
    }
    default:
      throw erro('Passo desconhecido: ' + passo.t);
  }
}

// Passo com `seFalta: '<pacote>'` só existe se o pacote ainda não estiver instalado (ctx.rpms vem do sistema,
// nunca do navegador). Assim, quem já tem o Flatpak não vê passo de root nem pedido de senha à toa.
function resolverReceita(passos, ctx) {
  // Trava do driver NVIDIA: com Secure Boot ligado (ou sem poder confirmar), a chave precisa estar cadastrada ANTES.
  if (passos.some(p => p.exigeChaveSb) && ctx.secureBoot !== false && ctx.chaveCadastrada !== true) {
    const x = erro('Secure Boot: a chave de assinatura ainda não está cadastrada');
    x.motivo = ctx.secureBoot === true && ctx.chaveCadastrada === false ? 'secureboot-chave' : 'secureboot-nao-verificado';
    throw x;
  }
  return passos
    .filter(p => !(p.seFalta && Array.isArray(ctx.rpms) && ctx.rpms.includes(p.seFalta)))
    .filter(p => !p.seSemFlathub || !ctx.flathub)              // só adiciona o remoto se não existir em lugar nenhum
    .filter(p => !p.seSecureBoot || ctx.secureBoot === true)   // passo só para quem tem Secure Boot ligado
    .map(p => resolverPasso(p, ctx));
}

function texto(acao) {
  if (acao.tipo === 'argv') return (acao.como === 'root' ? '# root\n' : '') + acao.argv.join(' ');
  if (acao.tipo === 'escrever' || acao.tipo === 'escrever-usuario') return `escrever ${acao.caminho}\n` + acao.conteudo.trimEnd().split('\n').map(l => '    ' + l).join('\n');
  return `remover ${acao.caminho}`;
}

module.exports = { resolverPasso, resolverReceita, texto, versaoFedora, PARAMETROS, PERMITIDOS, ARG_OK, PREFIXOS_ESCRITA };

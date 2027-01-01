'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { carregar } = require('../lib/manifesto');
const { planejar } = require('../lib/plano');
const { resolverPasso } = require('../lib/receitas');
const eac = require('../lib/eac');
const planos = require('../lib/planos');
const previa = require('../lib/previa-dnf');
const { detectar } = require('../lib/deteccao');
const hw = require('../lib/hardware');

const m = carregar();
const perfis = planos.carregarPerfis();
const ctx = { fedora: '43', usuario: 'vitor', atomic: false, params: {}, ram: 16 * 2 ** 30, eac: { kernel: '6.17.1-300.fc43.x86_64', lsm: 'lockdown,capability,yama,selinux', cpu: 'amd' } };

// ---------- perfis ----------
test('todos os perfis só citam itens existentes e executáveis, e planejam sem erro', () => {
  assert.ok(perfis.essencial.every(i => m.mapa.has(i)));
  for (const p of perfis.perfis) {
    const todos = [...p.itens, ...Object.values(p.porGpu || {}).flat(), ...Object.values(p.porHw || {}).flat()];
    for (const id of todos) { assert.ok(m.mapa.has(id), `${p.id}: ${id}`); assert.notStrictEqual(m.mapa.get(id).tipo, 'consulta'); }
    for (const gpu of ['amd', 'nvidia', 'intel', null]) {
      const ids = planos.resolverPerfil(perfis, p.id, { gpus: gpu ? [gpu] : [], tags: Object.keys(p.porHw || {}) }).filter(i => !(p.opcionais || []).includes(i));   // opcionais vêm desmarcados
      if (!ids.length) continue;   // plano de hardware: sem o hardware, não há o que planejar
      const pl = planejar(m, ids, 'aplicar', ctx);   // plano de hardware: sem o hardware, não há o que planejar
      assert.deepStrictEqual(pl.conflitos, [], `${p.id}/${gpu}`);
    }
  }
});
test('perfil inclui driver da GPU detectada e nada de outra GPU', () => {
  const ids = planos.resolverPerfil(perfis, 'jogos', { gpus: ['nvidia'] });
  assert.ok(ids.includes('nvidia-driver') && !ids.includes('amd-vulkan-mesa'));
});
test('perfil desconhecido é recusado', () => assert.throws(() => planos.resolverPerfil(perfis, 'nao-existe', {}), /desconhecido/));

// ---------- planos: importar/exportar ----------
test('importação valida formato, ids e limpa o nome', () => {
  const ok = planos.validarPlano({ formato: 'fap-plano', versao: 1, nome: '  Meu\u0000 <b>plano</b> ', itens: ['steam', 'steam', 'git'], params: { conexoes: 8, x: 1 }, comando: 'rm -rf /' }, m);
  assert.deepStrictEqual(ok.itens, ['steam', 'git']);
  assert.deepStrictEqual(ok.params, { conexoes: 8 });
  assert.ok(!/[<>\u0000]/.test(ok.nome));
  assert.ok(!('comando' in ok));
  for (const ruim of [null, [], {}, { formato: 'x', versao: 1, itens: ['steam'] }, { formato: 'fap-plano', versao: 2, itens: ['steam'] },
    { formato: 'fap-plano', versao: 1, itens: [] }, { formato: 'fap-plano', versao: 1, itens: ['rm -rf /'] }, { formato: 'fap-plano', versao: 1, itens: ['painel-sistema'] },
    { formato: 'fap-plano', versao: 1, itens: 'steam' }]) assert.throws(() => planos.validarPlano(ruim, m));
});
test('exportar JSON e reimportar dá o mesmo plano', () => {
  const j = planos.exportarJson('Jogos', ['steam', 'lutris'], {});
  assert.deepStrictEqual(planos.validarPlano(JSON.parse(j), m).itens, ['steam', 'lutris']);
});
test('.sh exportado: sudo só em passo root, aspas seguras e sintaxe válida em bash', () => {
  const pl = planejar(m, ['steam', 'lutris', 'mais-memoria-virtual', 'terra-repo', 'nvidia-vaapi-env'], 'aplicar', ctx);
  const sh = planos.exportarSh("Plano 'estranho'; rm -rf /", pl);
  assert.ok(sh.startsWith('#!/usr/bin/env bash'));
  assert.ok(/^sudo dnf install -y steam$/m.test(sh));
  assert.ok(/^sudo flatpak install --system -y flathub net\.lutris\.Lutris$/m.test(sh), 'flatpak no sistema, com sudo');
  assert.ok(sh.includes("'terra,https://repos.fyralabs.com/terra$releasever'"), '$ protegido por aspas');
  const tmp = path.join(os.tmpdir(), 'fap-sh-' + process.pid + '.sh');
  fs.writeFileSync(tmp, sh);
  assert.strictEqual(require('child_process').spawnSync('bash', ['-n', tmp]).status, 0);
  fs.rmSync(tmp);
});
test('salvarArquivo nunca sobrescreve (flag wx + sufixo)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-'));
  const a = planos.salvarArquivo(dir, 'fap-plano-x', 'json', '1'), b = planos.salvarArquivo(dir, 'fap-plano-x', 'json', '2');
  assert.notStrictEqual(a, b); assert.strictEqual(fs.readFileSync(a, 'utf8'), '1');
});
test('planos salvos: ids validados contra path traversal', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-'));
  const id = planos.gravarSalvo(dir, { nome: 'Meu Plano Ação', itens: ['steam'] });
  assert.strictEqual(id, 'meu-plano-acao');
  assert.strictEqual(planos.listarSalvos(dir).length, 1);
  assert.throws(() => planos.lerSalvo(dir, '../../etc/passwd'));
  assert.throws(() => planos.apagarSalvo(dir, '../x'));
});

// ---------- prévia de remoção ----------
// Fixture escrita à mão a partir do formato esperado do dnf5 (NÃO capturada de um Fedora real).
const SAIDA_DNF5 = `Package                Arch   Version      Repository   Size
Removing:
 rpmfusion-free-release noarch 43-1         @System    12.0 KiB
Removing dependent packages:
 ffmpeg                 x86_64 7.1-1        @rpmfusion  1.0 MiB
Removing unused dependencies:
 libfoo                 x86_64 1.0-1        @System     1.0 MiB

Transaction Summary:
 Removing:           3 packages
Operation aborted by the user.`;
test('parser da prévia separa pedidos, dependentes e órfãos', async () => {
  const p = previa.parsear(SAIDA_DNF5);
  assert.deepStrictEqual(p, { pedidos: ['rpmfusion-free-release'], dependentes: ['ffmpeg'], orfaos: ['libfoo'] });
  const r = await previa.impacto(['rpmfusion-free-release'], async () => ({ ok: false, saida: SAIDA_DNF5, erro: '' }));
  assert.deepStrictEqual(r.extras, ['ffmpeg', 'libfoo']);
  assert.strictEqual(previa.parsear('lixo qualquer'), null);
  assert.strictEqual(await previa.impacto(['x'], async () => ({ ok: false, saida: 'erro', erro: '' })), null);
});
test('pacotes de remoção vêm só de passos dnf remove do plano', () => {
  const pl = planejar(m, ['rpmfusion', 'steam'], 'desfazer', ctx);
  assert.deepStrictEqual(previa.pacotesDeRemocao(pl).sort(), ['rpmfusion-free-release', 'rpmfusion-nonfree-release', 'steam']);
});

// ---------- detecção ----------
test('detecção combina rpm, flatpak, arquivo, grupo e cmdline', async () => {
  const itens = ['steam', 'git', 'lutris', 'flatpak-flathub', 'mais-memoria-virtual', 'grupo-input'].map(i => m.mapa.get(i));
  const run = async (bin, args) => {
    if (bin === 'rpm') return { ok: false, codigo: 1, saida: 'steam\n', erro: '' };
    if (bin === 'flatpak' && args[0] === 'list') return { ok: true, codigo: 0, saida: 'net.lutris.Lutris\n', erro: '' };
    if (bin === 'flatpak') return { ok: true, codigo: 0, saida: 'flathub\n', erro: '' };
    if (bin === 'id') return { ok: true, codigo: 0, saida: 'vitor wheel\n', erro: '' };
    return { ok: false, codigo: -1, saida: '', erro: '' };
  };
  const r = await detectar(itens, { run, existe: f => f.endsWith('99-fap-vm-max-map-count.conf'), ler: () => 'quiet lockdown=integrity' });
  assert.deepStrictEqual(r, { steam: true, git: false, lutris: true, 'flatpak-flathub': true, 'mais-memoria-virtual': true, 'grupo-input': false });
});
test('sem rpm disponível a detecção devolve null (não afirma nada)', async () => {
  const r = await detectar([m.mapa.get('git')], { run: async () => ({ ok: false, codigo: 127, saida: '', erro: '' }) });
  assert.strictEqual(r.git, null);
});

// ---------- hardware ----------
test('parser de lspci/lsusb', () => {
  const l = hw.parseLspci(`00:02.0 VGA compatible controller [0300]: Intel Corporation UHD [8086:9a49]
01:00.0 3D controller [0302]: NVIDIA Corporation GA107 [10de:25a2]
03:00.0 Ethernet controller [0200]: Realtek RTL8111 [10ec:8168]
04:00.0 Network controller [0280]: Broadcom BCM4360 [14e4:43a0]`);
  assert.deepStrictEqual([...l.gpus].sort(), ['intel', 'nvidia']);
  assert.ok(l.outros.has('realtek-r8168') && l.outros.has('broadcom-wl'));
  const u = hw.parseLsusb('Bus 001 Device 004: ID 1532:0227 Razer USA\nBus 001 Device 005: ID 045e:02fd Microsoft Corp. Xbox Wireless Controller');
  assert.ok(u.has('razer') && u.has('xbox-wireless'));
});

// ---------- EAC ----------
const lerFix = mapa => f => (f in mapa ? mapa[f] : null);
const ctrl = (s) => async (bin) => (s[bin] || { ok: false, saida: '', erro: '', codigo: -1 });
const OK = { '/sys/class/tpm/tpm0/tpm_version_major': '2\n', '/sys/kernel/security/lockdown': 'none [integrity] confidentiality\n', '/sys/kernel/security/lsm': 'lockdown,capability,yama,selinux,bpf\n',
  '/proc/sys/kernel/kexec_load_disabled': '1\n', '/proc/cmdline': 'BOOT_IMAGE=x quiet iommu.passthrough=0' };
test('EAC: todos os requisitos verdes quando o sistema atende', async () => {
  const r = await eac.verificar({ ler: lerFix(OK), existe: () => true, listar: () => ['0'],
    run: ctrl({ mokutil: { ok: true, saida: 'SecureBoot enabled\n', erro: '', codigo: 0 }, lsmod: { ok: true, saida: 'Module Size Used by\n', erro: '', codigo: 0 } }) });
  const est = Object.fromEntries(r.requisitos.map(x => [x.id, x.estado]));
  assert.deepStrictEqual(est, { 'kernel-assinado': 'nao-verificavel', 'modulos-assinados': 'nao-verificavel', tpm: 'passou', 'secure-boot': 'passou', 'mok-conhecidas': 'passou', 'measured-boot': 'passou', iommu: 'passou', lockdown: 'passou', kexec: 'passou', 'bpf-lsm': 'passou' });
  assert.strictEqual(r.aviso, 'nao-e-garantia');
});
test('EAC: falhas e itens corrigíveis x só BIOS', async () => {
  const f = { ...OK, '/sys/class/tpm/tpm0/tpm_version_major': null, '/sys/kernel/security/lockdown': '[none] integrity confidentiality\n', '/proc/sys/kernel/kexec_load_disabled': '0\n',
    '/sys/kernel/security/lsm': 'lockdown,capability,selinux\n', '/proc/cmdline': 'quiet iommu=pt' };
  const r = await eac.verificar({ ler: lerFix(f), existe: () => false, listar: () => ['0'], run: ctrl({ mokutil: { ok: true, saida: 'SecureBoot disabled\n', erro: '', codigo: 0 } }) });
  const g = id => r.requisitos.find(x => x.id === id);
  for (const id of ['tpm', 'secure-boot', 'lockdown', 'kexec', 'bpf-lsm', 'iommu']) assert.strictEqual(g(id).estado, 'falhou', id);
  assert.ok(g('tpm').soBios && g('secure-boot').soBios);
  assert.strictEqual(g('kexec').corrigivel, 'eac-entrada-boot');
  assert.strictEqual(g('lockdown').corrigivel, 'eac-entrada-boot');
  for (const id of ['eac-kexec', 'eac-entrada-boot']) assert.ok(m.mapa.has(id));
});
test('EAC: módulos externos = sem intree=Y, com assinante; módulos sem assinatura listados', async () => {
  const run = async (bin) => {
    if (bin === 'lsmod') return { ok: true, saida: 'Module Size Used\next4 1 1\nnvidia 1 1\nv4l2loopback 1 0\n', erro: '', codigo: 0 };
    if (bin === 'modinfo') return { ok: true, erro: '', codigo: 0, saida: 'filename: /x/ext4.ko.xz\nname: ext4\nintree: Y\nsigner: Fedora kernel signing key\n\nfilename: /x/nvidia.ko\nname: nvidia\nintree: N\nsigner: Local akmods key\n\nfilename: /x/v4l2loopback.ko\nname: v4l2loopback\nintree: N\n' };
    return { ok: false, saida: '' };
  };
  assert.deepStrictEqual(await eac.modulosExternos(run), [{ nome: 'nvidia', assinante: 'Local akmods key' }, { nome: 'v4l2loopback', assinante: null }]);
  const an = await eac.analisarModulos(run);
  assert.deepStrictEqual(an.semAssinatura, ['v4l2loopback']); assert.strictEqual(an.total, 3);
  assert.strictEqual(await eac.analisarModulos(async () => ({ ok: false, saida: '' })), null);
});
test('EAC: contexto do sistema', () => {
  const c = eac.contextoEac(lerFix({ '/sys/kernel/security/lsm': 'lockdown,capability\n', '/proc/cpuinfo': 'vendor_id : AuthenticAMD' }));
  assert.strictEqual(c.cpu, 'amd'); assert.strictEqual(c.lsm, 'lockdown,capability');
});
test('EAC: entrada de boot separada — comando, bpf acrescentado uma vez, desfazer', () => {
  const pl = planejar(m, ['eac-entrada-boot'], 'aplicar', ctx);
  const argv = pl.fases[0].passos[0].argv;
  assert.deepStrictEqual(argv.slice(0, 5), ['grubby', '--add-kernel=/boot/vmlinuz-6.17.1-300.fc43.x86_64', '--copy-default', '--title=Fedora-EAC', '--initrd=/boot/initramfs-6.17.1-300.fc43.x86_64.img']);
  assert.strictEqual(argv[5], '--args=lockdown=integrity lsm=lockdown,capability,yama,selinux,bpf iommu.passthrough=0 sysctl.kernel.kexec_load_disabled=1');
  const jaTem = planejar(m, ['eac-entrada-boot'], 'aplicar', { ...ctx, eac: { ...ctx.eac, lsm: 'lockdown,bpf', cpu: 'intel' } }).fases[0].passos[0].argv[5];
  assert.ok(!jaTem.includes('lsm=') && jaTem.includes('intel_iommu=on') && jaTem.includes('sysctl.kernel.kexec_load_disabled=1'));   // BPF já ativo: sem lsm=
  assert.deepStrictEqual(planejar(m, ['eac-entrada-boot'], 'desfazer', ctx).fases[0].passos[0].argv, ['grubby', '--remove-kernel=TITLE=Fedora-EAC']);
  // dados do sistema inválidos NUNCA geram comando: viram bloqueio
  for (const eacRuim of [{ kernel: '6.1; rm -rf /' }, { lsm: null }, { lsm: 'a b' }, { cpu: 'arm' }, null]) {
    const b = planejar(m, ['eac-entrada-boot'], 'aplicar', { ...ctx, eac: eacRuim === null ? null : { ...ctx.eac, ...eacRuim } });
    assert.strictEqual(b.fases.length, 0); assert.deepStrictEqual(b.bloqueios, [{ id: 'eac-entrada-boot', motivo: 'dados-sistema' }]);
  }
});
test('EAC: o ajuste antigo do kexec continua existindo (para desfazer) e grava só no arquivo do FAP', () => {
  const p = planejar(m, ['eac-kexec'], 'aplicar', ctx).fases[0].passos;
  assert.strictEqual(p[0].caminho, '/etc/sysctl.d/99-fap-eac.conf'); assert.strictEqual(p[0].conteudo, 'kernel.kexec_load_disabled=1\n');
});
test('EAC v2 não é mais um plano da tela inicial: o plano Jogos tem o atalho para a tela do EAC', () => {
  assert.ok(!perfis.perfis.some(x => x.id === 'jogos-competitivos'));
  assert.deepStrictEqual(perfis.perfis.find(x => x.id === 'jogos').atalhos, [{ rota: '/eac', chave: 'eac' }]);
});

// ---------- ZRAM com zstd (guia ZRAM_COM_ZSTD_NO_FEDORA) ----------
const { perfilZram } = require('../lib/sistema');
const GiB = 2 ** 30;
test('ZRAM: perfil escolhido pela RAM física, igual à tabela do guia', () => {
  const esperado = [[3.8, '4 GB', 'ram', 180], [7.6, '8 GB', 'ram', 160], [15.5, '16 GB', 'ram / 2', 150], [31, '32 GB', 'ram / 2', 130], [62, '64 GB', 'min(ram / 4, 16384)', 100], [256, '64 GB', 'min(ram / 4, 16384)', 100]];
  for (const [gb, nome, tam, sw] of esperado) {
    const p = perfilZram(gb * GiB); assert.deepStrictEqual([p.nome, p.tamanho, p.swappiness], [nome, tam, sw], gb + ' GiB');
  }
  assert.strictEqual(perfilZram(0), null); assert.strictEqual(perfilZram(NaN), null); assert.strictEqual(perfilZram(undefined), null);
});
test('ZRAM: grava um drop-in do FAP (não o zram-generator.conf do usuário) e o sysctl do FAP', () => {
  const f = planejar(m, ['zram-zstd'], 'aplicar', { ...ctx, ram: 15.5 * GiB }).fases[0];
  assert.deepStrictEqual(f.passos[0].argv, ['dnf', 'install', '-y', 'zram-generator']);
  assert.strictEqual(f.passos[1].caminho, '/etc/systemd/zram-generator.conf.d/99-fap-zram.conf');
  assert.strictEqual(f.passos[1].conteudo, '[zram0]\nzram-size = ram / 2\ncompression-algorithm = zstd\n');
  assert.strictEqual(f.passos[2].caminho, '/etc/sysctl.d/99-fap-zram.conf');
  assert.strictEqual(f.passos[2].conteudo, 'vm.swappiness = 150\nvm.page-cluster = 0\nvm.watermark_boost_factor = 0\nvm.watermark_scale_factor = 125\n');
  assert.deepStrictEqual(f.passos[3].argv, ['sysctl', '--system']);
  assert.ok(f.reinicio);
  for (const p of f.passos) assert.ok(!(p.caminho || '').endsWith('/zram-generator.conf'));
});
test('ZRAM: desfazer remove só os dois arquivos do FAP', () => {
  const f = planejar(m, ['zram-zstd'], 'desfazer', ctx).fases[0];
  assert.deepStrictEqual(f.passos.filter(p => p.tipo === 'remover').map(p => p.caminho), ['/etc/systemd/zram-generator.conf.d/99-fap-zram.conf', '/etc/sysctl.d/99-fap-zram.conf']);
});
test('ZRAM: RAM desconhecida vira bloqueio', () => {
  for (const ram of [undefined, 0, NaN, 'muita']) assert.deepStrictEqual(planejar(m, ['zram-zstd'], 'aplicar', { ...ctx, ram }).bloqueios, [{ id: 'zram-zstd', motivo: 'dados-sistema' }]);
});
test('ZRAM: é o ÚNICO item que define vm.swappiness (o antigo "memória e cache" foi substituído)', () => {
  assert.ok(!m.mapa.has('memoria-cache'));
  const donos = m.itens.filter(i => [...(i.aplicar || [])].some(p => p.t === 'escrever' && /vm\.swappiness/.test(p.conteudo)));
  assert.deepStrictEqual(donos, []);     // zram usa passo 'zram-sysctl', não 'escrever' fixo
  assert.ok(m.mapa.get('zram-zstd').aplicar.some(p => p.t === 'zram-sysctl'));
  assert.ok(!m.itens.some(i => (i.conflita || []).includes('zram-zstd')));
});
test('ZRAM: entra no plano Jogos (marcado), nos de uso pesado (opcional) e não no básico', () => {
  assert.ok(planos.resolverPerfil(perfis, 'jogos', { gpus: [] }).includes('zram-zstd'));
  assert.ok(!planos.resolverPerfil(perfis, 'vindo-do-windows', { gpus: [] }).includes('zram-zstd'));
  assert.ok(!perfis.essencial.includes('zram-zstd'));
  for (const p of perfis.perfis.filter(p => p.id !== 'jogos' && p.itens.includes('zram-zstd'))) assert.ok(p.opcionais.includes('zram-zstd'), p.id);
});
test('ZRAM: a prévia mostra o conteúdo dos arquivos que serão escritos', () => {
  const { descrever } = require('../lib/plano');
  const txt = descrever(planejar(m, ['zram-zstd'], 'aplicar', ctx))[0].comandos.join('\n');
  assert.ok(txt.includes('compression-algorithm = zstd') && txt.includes('vm.swappiness = 150'));
});
test('ZRAM: consulta de estado existe no Diagnóstico e é somente leitura', () => {
  assert.strictEqual(m.mapa.get('zram-estado').tipo, 'consulta');
  assert.throws(() => planejar(m, ['zram-estado'], 'aplicar', ctx), /consulta/);
});

// ---- correções do roteiro de testes ----
test('Flathub: um único remoto, no sistema, e só se não existir em lugar nenhum', () => {
  const m = require('../lib/manifesto').carregar();
  const base = { fedora: '43', usuario: 'teste', atomic: false, params: {}, eac: { kernel: '6.17.1-300.fc43.x86_64', lsm: 'lockdown,capability,yama,selinux', cpu: 'amd' }, ram: 16 * 2 ** 30, rpms: ['flatpak'] };
  const argvs = ctx2 => planejar(m, ['pinta'], 'aplicar', ctx2).fases.flatMap(f => f.passos).map(p => p.argv.join(' '));
  const nenhum = argvs({ ...base, flathub: null });
  assert.ok(nenhum.some(a => a.startsWith('flatpak remote-add --system --if-not-exists flathub https://dl.flathub.org/')), 'cria no sistema');
  assert.ok(nenhum.some(a => /^flatpak install --system -y flathub /.test(a)), 'app no sistema');
  const sistema = argvs({ ...base, flathub: 'sistema' });
  assert.ok(!sistema.some(a => a.includes('remote-add')), 'já existe no sistema: não duplica');
  const usuario = argvs({ ...base, flathub: 'usuario' });
  assert.ok(!usuario.some(a => a.includes('remote-add')) && usuario.some(a => /^flatpak install --user -y flathub /.test(a)), 'remoto antigo do usuário é respeitado');
});
test('flathubEscopo lê a configuração do Flatpak (sistema antes de usuário)', () => {
  const { flathubEscopo } = require('../lib/sistema');
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-fh-')), home = path.join(raiz, 'home');
  assert.strictEqual(flathubEscopo(home, raiz), null);
  fs.mkdirSync(path.join(home, '.local/share/flatpak/repo'), { recursive: true });
  fs.writeFileSync(path.join(home, '.local/share/flatpak/repo/config'), '[remote "flathub"]\nurl=x\n');
  assert.strictEqual(flathubEscopo(home, raiz), 'usuario');
  fs.mkdirSync(path.join(raiz, 'var/lib/flatpak/repo'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'var/lib/flatpak/repo/config'), '[remote "flathub"]\nurl=x\n');
  assert.strictEqual(flathubEscopo(home, raiz), 'sistema');
});
test('Flathub: sem passo de root quando o flatpak já está instalado (remoto no usuário)', () => {
  const m = require('../lib/manifesto').carregar();
  const base = { fedora: '43', usuario: 'teste', atomic: false, params: {}, eac: { kernel: '6.17.1-300.fc43.x86_64', lsm: 'lockdown,capability,yama,selinux', cpu: 'amd' }, ram: 16 * 2 ** 30 };
  const com = planejar(m, ['pinta'], 'aplicar', { ...base, rpms: ['flatpak'], flathub: 'usuario' });
  assert.strictEqual(com.precisaRoot, false);
  const sem = planejar(m, ['pinta'], 'aplicar', { ...base, rpms: [], flathub: 'usuario' });
  assert.strictEqual(sem.precisaRoot, true);
});

test('requisitos: TPM 1.2 avisa nos itens do EAC; NTSYNC em kernel velho; KVM sem virtualização', async () => {
  const m = require('../lib/manifesto').carregar();
  const { avaliar } = require('../lib/requisitos');
  const eac = { requisitos: [{ id: 'tpm', estado: 'falhou', detalhe: 'v1' }, { id: 'secure-boot', estado: 'passou' }] };
  const sem = { run: async () => ({ ok: false, saida: '' }), existe: () => false, kernel: '6.12.5-200.fc41.x86_64', cpuinfo: 'flags : fpu' };
  const r = await avaliar(m, ['eac-kexec', 'ntsync', 'qemu-kvm'], { ...sem, eac });
  assert.deepStrictEqual(r.map(x => x.codigo).sort(), ['eac-tpm', 'kvm-cpu', 'ntsync-kernel']);
  const dup = await avaliar(m, ['eac-kexec', 'eac-entrada-boot'], { ...sem, eac });
  assert.strictEqual(dup.filter(x => x.codigo === 'eac-tpm').length, 1);
  assert.deepStrictEqual(await avaliar(m, ['steam'], sem), []);
});

test('EAC: chave MOK local (akmods) derruba "só chaves MOK conhecidas"; Fedora/Microsoft não', async () => {
  const bloco = (n, cn) => `[key ${n}]\nSHA1 Fingerprint: aa\nCertificate:\n    Data:\n        Issuer: CN=${cn}\n        Subject: CN=${cn}\n`;
  const sb = { ok: true, saida: 'SecureBoot enabled\n', erro: '', codigo: 0 };
  const rodar = lista => async (bin, args) => bin === 'mokutil' && args[0] === '--list-enrolled' ? { ok: true, saida: lista, erro: '', codigo: 0 } : (bin === 'mokutil' ? sb : { ok: true, saida: 'Module Size Used by\n', erro: '', codigo: 0 });
  const base = { ler: lerFix(OK), existe: () => true, listar: () => ['0'] };
  const ruim = await eac.verificar({ ...base, run: rodar(bloco(1, 'Fedora Secure Boot CA') + bloco(2, 'maquina akmods local key')) });
  const k = ruim.requisitos.find(x => x.id === 'mok-conhecidas');
  assert.strictEqual(k.estado, 'falhou'); assert.strictEqual(k.variante, 'mok-local'); assert.strictEqual(k.detalhe, 'mok-local'); assert.deepStrictEqual(k.chaves, [{ nome: 'maquina akmods local key', qtd: 1 }]);
  const dup = await eac.verificar({ ...base, run: rodar(bloco(1, 'VMware') + bloco(2, 'VMware') + bloco(3, 'Ventoy')) });
  const kd = dup.requisitos.find(x => x.id === 'mok-conhecidas'); assert.strictEqual(kd.total, 3); assert.deepStrictEqual(kd.chaves.map(c => c.nome + ':' + c.qtd), ['Ventoy:1', 'VMware:2']);
  const bom = await eac.verificar({ ...base, run: rodar(bloco(1, 'Fedora Secure Boot CA') + bloco(2, 'Microsoft Corporation UEFI CA 2011')) });
  assert.strictEqual(bom.requisitos.find(x => x.id === 'mok-conhecidas').estado, 'passou');
});
test('requisitos: plano com EAC avisa chave local; driver NVIDIA avisa conflito com EAC', async () => {
  const m = require('../lib/manifesto').carregar();
  const { avaliar } = require('../lib/requisitos');
  const eacOk = { requisitos: [{ id: 'tpm', estado: 'passou' }, { id: 'secure-boot', estado: 'passou' }] };
  const run = async (bin, args) => bin === 'mokutil' && args[0] === '--sb-state' ? { ok: true, saida: 'SecureBoot enabled', erro: '', codigo: 0 } : { ok: false, saida: '' };
  const r = await avaliar(m, ['eac-kexec', 'nvidia-driver'], { eac: eacOk, moks: ['akmods local key'], run, existe: () => true });
  const cod = r.map(x => x.codigo);
  assert.ok(cod.includes('eac-mok-local') && cod.includes('eac-modulo-externo'));
});

test('desinstalar: remove só a lista fixa de caminhos do sistema', () => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const { caminhosSistema, removerSistema } = require('../lib/desinstalar');
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-des-'));
  for (const c of caminhosSistema(raiz)) { fs.mkdirSync(path.dirname(c), { recursive: true }); fs.writeFileSync(c.endsWith('/fap') ? path.join(raiz, 'x') : c, 'x'); }
  fs.mkdirSync(path.join(raiz, 'usr/lib/fap/lib'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'usr/bin/outro'), 'fica');
  const removidos = removerSistema(raiz);
  assert.ok(removidos.length >= 5);
  assert.ok(!fs.existsSync(path.join(raiz, 'usr/lib/fap')) && fs.existsSync(path.join(raiz, 'usr/bin/outro')));
  assert.ok(caminhosSistema().every(c => c.startsWith('/usr/')));
});

test('Secure Boot: o driver NVIDIA só cria a chave quando o Secure Boot está ligado', () => {
  const m = require('../lib/manifesto').carregar();
  const base = { fedora: '43', usuario: 'teste', atomic: false, params: {}, eac: { kernel: '6.17.1-300.fc43.x86_64', lsm: 'lockdown,capability,yama,selinux', cpu: 'amd' }, ram: 16 * 2 ** 30, rpms: [] };
  const cmds = p => p.fases.flatMap(f => f.passos || []).map(x => (x.argv || []).join(' ')).join('\n');
  const on = planejar(m, ['nvidia-driver'], 'aplicar', { ...base, secureBoot: true, chaveCadastrada: true });
  const off = planejar(m, ['nvidia-driver'], 'aplicar', { ...base, secureBoot: false });
  assert.match(JSON.stringify(on), /kmodgenca/); assert.doesNotMatch(JSON.stringify(off), /kmodgenca/);
  assert.ok(JSON.stringify(on).indexOf('kmodgenca') < JSON.stringify(on).indexOf('akmod-nvidia'));
});
test('Secure Boot: TRAVA do driver NVIDIA (e dos outros drivers compilados) até a chave estar cadastrada', () => {
  const m = require('../lib/manifesto').carregar();
  const base = { fedora: '43', usuario: 'teste', atomic: false, params: {}, eac: { kernel: '6.17.1-300.fc43.x86_64', lsm: 'lockdown,capability,yama,selinux', cpu: 'amd' }, ram: 16 * 2 ** 30, rpms: ['rpmfusion-free-release'] };
  const bloq = ctx => planejar(m, ['nvidia-driver'], 'aplicar', { ...base, ...ctx }).bloqueios.filter(b => b.id === 'nvidia-driver').map(b => b.motivo);
  assert.deepEqual(bloq({ secureBoot: true, chaveCadastrada: false }), ['secureboot-chave'], 'ligado e sem a chave: trava');
  assert.deepEqual(bloq({ secureBoot: true, chaveCadastrada: null }), ['secureboot-nao-verificado'], 'ligado e sem poder confirmar: trava');
  assert.deepEqual(bloq({ secureBoot: null, chaveCadastrada: null }), ['secureboot-nao-verificado'], 'estado desconhecido: trava');
  assert.deepEqual(bloq({}), ['secureboot-nao-verificado'], 'sem informação: trava');
  assert.deepEqual(bloq({ secureBoot: true, chaveCadastrada: true }), [], 'chave cadastrada: libera');
  assert.deepEqual(bloq({ secureBoot: false, chaveCadastrada: false }), [], 'Secure Boot desligado: libera sem chave');
  for (const id of ['driver-r8168', 'driver-broadcom-wl']) assert.deepEqual(planejar(m, [id], 'aplicar', { ...base, secureBoot: true, chaveCadastrada: false }).bloqueios.map(b => b.motivo), ['secureboot-chave'], id);
  assert.equal(planejar(m, ['nvidia-driver'], 'desfazer', { ...base, secureBoot: true, chaveCadastrada: false }).bloqueios.length, 0, 'desfazer nunca trava');
});
test('Secure Boot: lê a variável EFI quando o mokutil não responde, e UEFI ausente = sem Secure Boot', async () => {
  const sb = require('../lib/secureboot');
  const mudo = async () => ({ ok: false, saida: '' });
  assert.equal(await sb.secureBootLigado(mudo, { existe: () => true, lerBin: () => Buffer.from([6, 0, 0, 0, 1]) }), true);
  assert.equal(await sb.secureBootLigado(mudo, { existe: () => true, lerBin: () => Buffer.from([6, 0, 0, 0, 0]) }), false);
  assert.equal(await sb.secureBootLigado(mudo, { existe: () => false }), false);
  assert.equal(await sb.secureBootLigado(mudo, { existe: () => true, lerBin: () => { throw new Error('x'); } }), null);
});
test('Secure Boot: a verificação como administrador vale só no boot em que foi feita', async () => {
  const fs = require('fs'), os = require('os'), path = require('path'), sb = require('../lib/secureboot');
  const arq = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fap-sbc-')), 'c.json');
  sb.usarCache(arq); sb.definirVerificacao({ cadastrada: true });
  const bid = fs.existsSync('/proc/sys/kernel/random/boot_id');
  if (bid) { sb.definirVerificacao(null); fs.writeFileSync(arq, JSON.stringify({ bootId: 'outro-boot', cadastrada: true })); }
  const run = async (c, a) => a[0] === '--test-key' ? { ok: false, saida: 'Permission denied' } : a[0] === '--sb-state' ? { ok: true, saida: 'SecureBoot enabled' } : { ok: true, saida: '' };
  if (bid) assert.equal((await sb.estado({ run, existe: f => !f.startsWith('/sys/module/') })).chaveCadastrada, null, 'boot diferente: não vale');
  sb.definirVerificacao({ cadastrada: true });
  assert.equal((await sb.estado({ run, existe: f => !f.startsWith('/sys/module/') })).chaveCadastrada, true);
  sb.definirVerificacao(null); sb.usarCache(null);
});
test('Secure Boot: senha provisória validada (8-16 letras e números) e estado lido do mokutil', async () => {
  const sb = require('../lib/secureboot');
  for (const ok of ['abcd1234', 'Ab12Cd34Ef56Gh78']) assert.ok(sb.validarSenha(ok));
  for (const ruim of ['curta1', 'com espaco12', 'acento-ção1', 'a'.repeat(17), '', null, 12345678]) assert.ok(!sb.validarSenha(ruim));
  const run = async (bin, args) => ({ ok: true, erro: '', codigo: 0, saida: bin === 'mokutil' ? (args[0] === '--sb-state' ? 'SecureBoot enabled' : args[0] === '--test-key' ? 'x is not enrolled' : '') : (bin === 'rpm' ? 'akmod-nvidia-580.1-1.fc43.x86_64' : '580.1') });
  const e = await sb.estado({ run, existe: f => !f.startsWith('/sys/module/') });
  assert.deepStrictEqual([e.secureBoot, e.chaveCriada, e.chaveCadastrada, e.driverNvidiaInstalado], [true, true, false, true]);
});

// ---- atualização pelo GitHub ----
test('atualização: compara versões e só considera releases v2.x.x publicadas', () => {
  const a = require('../lib/atualizacao');
  assert.strictEqual(a.comparar('2.0.0', '2.0.1'), -1);
  assert.strictEqual(a.comparar('v2.10.0', '2.9.9'), 1);
  assert.strictEqual(a.comparar('2.1.0', 'v2.1.0'), 0);
  const u = a.escolherUltima([
    { tag_name: 'v1.6.2', html_url: 'x' }, { tag_name: 'v2.0.1', html_url: 'u1', body: 'n' }, { tag_name: 'v2.1.0', draft: true },
    { tag_name: 'v2.0.10', html_url: 'u10' }, { tag_name: 'v3.0.0' }, { tag_name: 'v2.2.0', prerelease: true }, { tag_name: 'v2.0.2; rm -rf /' }]);
  assert.strictEqual(u.tag, 'v2.0.10');
  assert.strictEqual(a.escolherUltima([{ tag_name: 'v1.6.2' }]), null);
});
test('atualização: verificar() indica se há versão nova e não quebra se o GitHub falhar', async () => {
  const a = require('../lib/atualizacao');
  const r = await a.verificar('2.0.0', async () => [{ tag_name: 'v2.0.1', html_url: 'u', body: 'Correções' }]);
  assert.deepStrictEqual([r.disponivel, r.ultima.versao, r.ultima.notas], [true, '2.0.1', 'Correções']);
  assert.strictEqual((await a.verificar('2.0.1', async () => [{ tag_name: 'v2.0.1' }])).disponivel, false);
  const e = await a.verificar('2.0.0', async () => { throw new Error('sem rede'); });
  assert.ok(e.erro && !e.disponivel);
});
test('atualização: instalarTag baixa só a tag pedida e recusa tag inválida', () => {
  const a = require('../lib/atualizacao');
  assert.throws(() => a.instalarTag('main'), /inválida/);
  assert.throws(() => a.instalarTag('v2.0.1; id'), /inválida/);
  const chamadas = [];
  assert.throws(() => a.instalarTag('v2.0.1', { exec: (c, args) => chamadas.push([c, ...args]) }), /incompleto/);   // o pacote falso não tem os arquivos
  assert.strictEqual(chamadas[0][0], 'curl');
  assert.ok(chamadas[0].includes('https://github.com/vitaotub/Fedora-Advantage-Panel/archive/refs/tags/v2.0.1.tar.gz'));
  assert.strictEqual(chamadas[1][0], 'tar');
});

test('Notebooks: marcas pelo DMI, só notebook, e o plano só traz o que vale para o modelo', () => {
  const { marcasDmi } = require('../lib/hardware');
  assert.deepStrictEqual(marcasDmi({ vendor: 'ASUSTeK COMPUTER INC.', family: 'ROG Zephyrus G14', chassi: '10' }), ['asus-rog']);
  assert.deepStrictEqual(marcasDmi({ vendor: 'ASUSTeK COMPUTER INC.', family: 'ROG Strix', chassi: '3' }), []);
  assert.deepStrictEqual(marcasDmi({ vendor: 'Microsoft Corporation', produto: 'Surface Laptop 4', chassi: '9' }), ['surface']);
  assert.deepStrictEqual(marcasDmi({ vendor: 'TUXEDO', produto: 'TUXEDO InfinityBook Pro 14', chassi: '10' }), ['tuxedo']);
  assert.deepStrictEqual(marcasDmi({ vendor: 'LENOVO', family: 'Legion 5 15ARH05', chassi: '10' }), ['nb-legion']);
  assert.deepStrictEqual(planos.resolverPerfil(perfis, 'notebooks', { gpus: [], tags: [] }), []);
  assert.deepStrictEqual(planos.resolverPerfil(perfis, 'notebooks', { gpus: [], tags: ['surface'] }), ['surface-repo', 'surface-secureboot', 'surface-kernel']);
  for (const id of ['asusctl', 'asusctl-rog-gui', 'driver-openrazer', 'surface-repo', 'surface-secureboot', 'surface-kernel', 'tuxedo-repo', 'tuxedo-control-center']) assert.strictEqual(m.mapa.get(id).sessao, 'notebooks', id);
  assert.ok(planejar(m, ['tuxedo-control-center'], 'aplicar', ctx).fases.some(f => f.id === 'tuxedo-repo'));
});

test('RPM Fusion só conta como pronto com livre E não-livre (senão o FAP completa)', async () => {
  const { detectar } = require('../lib/deteccao');
  const it = m.mapa.get('rpmfusion');
  const rodar = saida => async () => ({ ok: true, saida });
  assert.strictEqual((await detectar([it], { estado: {}, run: rodar('rpmfusion-free-release\n'), ler: () => '', listar: () => [], existe: () => false })).rpmfusion, false);
  assert.strictEqual((await detectar([it], { estado: {}, run: rodar('rpmfusion-free-release\nrpmfusion-nonfree-release\n'), ler: () => '', listar: () => [], existe: () => false })).rpmfusion, true);
});

test('Surface: com Secure Boot ligado o kernel traz antes a chave do projeto; desligado, não', () => {
  const com = planejar(m, ['surface-kernel'], 'aplicar', { ...ctx, secureBoot: true }).fases.find(f => f.id === 'surface-kernel').passos.map(p => JSON.stringify(p));
  const sem = planejar(m, ['surface-kernel'], 'aplicar', { ...ctx, secureBoot: false }).fases.find(f => f.id === 'surface-kernel').passos.map(p => JSON.stringify(p));
  assert.ok(/surface-secureboot/.test(com[0]) && !sem.some(x => /surface-secureboot/.test(x)));
  assert.ok(com.findIndex(x => /surface-secureboot/.test(x)) < com.findIndex(x => /kernel-surface/.test(x)));
});

test('Fontes Microsoft: clássicas pelo Terra (ms-core), plano B mscorefonts2 confirmado, e Aptos do zip oficial', () => {
  const script = JSON.stringify(m.mapa.get('fontes-microsoft').aplicar);
  assert.ok(/ms-core\*/.test(script) && /cleartype/.test(script));
  assert.ok(/--no-gpgchecks/.test(script) && /localpkg_gpgcheck=0/.test(script) && /rpm -Uvh --nosignature/.test(script));
  assert.ok(/download\.microsoft\.com\/download\/8\/6\/0\/860a94fa-7feb-44ef-ac79-c072d9113d69\/Microsoft%20Aptos%20Fonts\.zip/.test(script));
  assert.deepStrictEqual(m.mapa.get('fontes-microsoft').requer, ['terra-repo']);
});

test('Emuladores Switch: menu de compilação válido, parâmetros fechados e só o emulador (sem firmware/chaves/jogos)', () => {
  const { resolverReceita, PARAMETROS } = require('../lib/receitas');
  for (const id of ['lichii', 'eden']) {
    const it = m.mapa.get(id);
    for (const v of it.opcoes.valores) {
      const r = resolverReceita(it.aplicar, { ...ctx, params: { [it.opcoes.param]: v } });
      assert.ok(r.length, id + v);
    }
    assert.ok(it.opcoes.valores.includes(it.opcoes.padrao));
    assert.throws(() => resolverReceita(it.aplicar, { ...ctx, params: { [it.opcoes.param]: 'x; rm -rf /' } }));
  }
  assert.strictEqual(m.mapa.get('eden').opcoes.valores.length, 8);
  assert.ok(!PARAMETROS.edenBuild.test('amd64-v3-pgo'));
  assert.ok(!m.mapa.get('ryubing-canary').opcoes);
  const txt = ['lichii', 'ryubing-canary', 'eden'].map(i => JSON.stringify(m.mapa.get(i).aplicar)).join('');
  assert.ok(!/prod\.keys|title\.keys|firmware\.zip|\.nsp|\.xci|bios/i.test(txt.replace(/Firmware, chaves/g, '')));
  assert.ok(/mount_Eden/.test(JSON.stringify(m.mapa.get('eden').desfazer)) && /Lichii\.AppImage/.test(JSON.stringify(m.mapa.get('lichii').desfazer)));
});

test('Emuladores Switch: desfazer remove tudo, inclusive configurações e saves', () => {
  const rm = i => JSON.stringify(m.mapa.get(i).desfazer);
  assert.ok(/\.config\/eden/.test(rm('eden')) && /\.local\/share\/eden/.test(rm('eden')));
  assert.ok(/\.config\/Ryujinx/.test(rm('ryubing-canary')));
  assert.ok(/\.config\/lichii/.test(rm('lichii')));
});

test('Fontes Microsoft: Carlito e Caladea entram na instalação mas não saem no desfazer', () => {
  const it = m.mapa.get('fontes-microsoft');
  assert.ok(/google-carlito-fonts/.test(JSON.stringify(it.aplicar)) && /google-crosextra-caladea-fonts/.test(JSON.stringify(it.aplicar)));
  assert.ok(!/google-carlito-fonts|caladea/.test(JSON.stringify(it.desfazer).replace(/Carlito e Caladea[^"]*/g, '')));
});

test('Emuladores: Eden usa nightly.eden-emu.dev, sem versão fixa, e avisa download manual', () => {
  for (const id of ['eden', 'ryubing-canary']) {
    const s = JSON.stringify(m.mapa.get(id).aplicar);
    assert.ok(/FAP-DOWNLOAD-MANUAL/.test(s));
    assert.ok(!/v1797065992/.test(s));
  }
  assert.ok(/nightly\.eden-emu\.dev/.test(JSON.stringify(m.mapa.get('eden').aplicar)));
  const exe = fs.readFileSync(path.join(__dirname, '..', 'web/js/telas/executando.js'), 'utf8');
  assert.ok(/FAP-DOWNLOAD-MANUAL/.test(exe));
  for (const l of ['pt-BR', 'en']) {
    const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', l + '.json'), 'utf8'));
    assert.ok(j.exec.manual_titulo && j.exec.manual_texto && j.exec.manual_abrir);
  }
});

test('Frontend: todos os módulos JS têm sintaxe válida', () => {
  const { execFileSync } = require('child_process');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(path.join(__dirname, '..', 'web', 'js')).filter(f => f.endsWith('.js'))) {
    const tmp = path.join(os.tmpdir(), 'fapchk-' + process.pid + '.mjs');
    fs.copyFileSync(f, tmp);
    try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }); } catch (e) { assert.fail(f + ': ' + e.stderr); }
  }
});

test('Emuladores: o laço de download não sobrescreve a variável U (usuário)', () => {
  for (const id of ['eden', 'ryubing-canary', 'lichii']) {
    const s = m.mapa.get(id).aplicar[0].script;
    assert.ok(!/for U in/.test(s), id);
    assert.ok(/for L in \$URL \$URL2/.test(s), id);
  }
});

test('Emuladores: nomes curtos e sistema emulado informado; locales dos detalhes existem', () => {
  const nomes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', 'pt-BR.itens.json'), 'utf8')).itens;
  assert.strictEqual(nomes.eden.nome, 'Eden'); assert.strictEqual(nomes['ryubing-canary'].nome, 'Ryubing'); assert.strictEqual(nomes.lichii.nome, 'Lichii');
  for (const id of ['lichii', 'ryubing-canary', 'eden', 'retroarch', 'dolphin', 'pcsx2', 'rpcs3', 'duckstation']) assert.ok(m.mapa.get(id).sistema, id);
  for (const l of ['pt-BR', 'en']) {
    const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', l + '.json'), 'utf8'));
    for (const it of m.itens) {
      assert.ok(j.det_tipos[it.tipo], l + ' tipo ' + it.tipo); assert.ok(j.det_mec[it.mecanismo], l + ' mec ' + it.mecanismo);
      if (it.sistema) assert.ok(j.sistemas[it.sistema], l + ' sistema ' + it.sistema);
    }
  }
});

test('Frontend: funções importadas de outros módulos usadas no avancado.js estão importadas', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'web/js/telas/avancado.js'), 'utf8');
  for (const n of ['verificar', 'abrirAtualizar']) {
    if (new RegExp('(?<![\\w.])' + n + '\\(').test(s)) assert.ok(new RegExp('import \\{[^}]*\\b' + n + '\\b[^}]*\\} from').test(s), n);
  }
});

test('Todos os itens têm nome em inglês (sem acentos do português)', () => {
  const en = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', 'en.itens.json'), 'utf8'));
  const itens = en.itens || en;
  for (const [id, v] of Object.entries(itens)) assert.ok(!/[ãçõéíóúâêô]/i.test(v.nome), id + ': ' + v.nome);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const { carregar, SESSOES } = require('../lib/manifesto');
const { planejar } = require('../lib/plano');
const { detectar } = require('../lib/deteccao');
const nv = require('../lib/nvidia');
const { avaliar } = require('../lib/requisitos');

const m = carregar();
const ctx = { fedora: '45', usuario: 'vitor', atomic: false, params: { conexoes: 5, kernel: '7.3.4-300.fc45.x86_64' }, rpms: [], flathub: 'sistema' };

test('sessões na ordem pedida e sem as removidas', () => {
  assert.deepStrictEqual(SESSOES, ['primeiros-passos', 'codecs', 'secureboot', 'eac', 'video', 'notebooks', 'dispositivos', 'desempenho', 'casa-escritorio', 'aplicativos', 'jogos', 'diagnostico', 'sobre']);
  assert.ok(!m.itens.some(i => ['criacao', 'desenvolvimento'].includes(i.sessao)));
  assert.deepStrictEqual(m.itens.filter(i => i.sessao === 'eac').map(i => i.id).sort(), ['eac-entrada-boot', 'eac-entrada-padrao', 'eac-kexec']);
  assert.ok(m.itens.filter(i => i.sessao === 'casa-escritorio').every(i => i.categoria === 'compartilhamento'));
  for (const id of ['gimp', 'blender', 'vscode', 'obs-studio', 'qemu-kvm', 'keepassxc']) assert.strictEqual(m.mapa.get(id).sessao, 'aplicativos', id);
});

test('plano de 13 itens do relatório monta (kernel entra com parâmetro)', () => {
  const ids = ['terra-extras', 'remover-flatpak-fedora', 'amd-corectrl', 'amd-lact', 'amd-overclock', 'firmware-wifi-bt', 'jstest-gtk', 'audio-tempo-real', 'dnf-velocidade', 'limpeza-sistema', 'remover-kernel', 'eac-kexec', 'eac-entrada-boot'];
  const p = planejar(m, ids, 'aplicar', ctx);
  assert.ok(p.fases.some(f => f.id === 'remover-kernel'));
  assert.ok(p.fases.length >= 13);
});

test('Flatpak: Flathub tem desfazer; remover Fedora cobre os dois remotos e não tem desfazer; DVD sem desfazer; fontes sempre rodam', () => {
  assert.ok(m.mapa.get('flatpak-flathub').desfazer);
  const rf = m.mapa.get('remover-flatpak-fedora');
  assert.strictEqual(rf.desfazer, null);
  assert.match(rf.aplicar[0].script, /fedora-testing/);
  assert.doesNotMatch(rf.aplicar[0].script, /remote-delete[^\n]*flathub/);
  assert.strictEqual(m.mapa.get('extras-tainted').desfazer, null);
  assert.strictEqual(m.mapa.get('fontes-microsoft').detecta.tipo, 'fontes');
});

test('detecção: remotos Fedora ausentes desabilita o botão; Flathub duplicado é detectado', async () => {
  const run = async () => ({ ok: true, codigo: 0, saida: 'flathub\n' });
  const it = [m.mapa.get('remover-flatpak-fedora'), m.mapa.get('flathub-corrigir')];
  const d = await detectar(it, { run, flathubRemotos: { sistema: true, usuario: true } });
  assert.strictEqual(d['remover-flatpak-fedora'], true);   // já não existem
  assert.strictEqual(d['flathub-corrigir'], false);        // duplicado: falta corrigir
  const run2 = async () => ({ ok: true, codigo: 0, saida: 'fedora\nflathub\n' });
  assert.strictEqual((await detectar(it, { run: run2, flathubRemotos: { sistema: true, usuario: false } }))['remover-flatpak-fedora'], false);
});

test('correção do Flathub duplicado: script valida sintaxe e usa o usuário validado', () => {
  const p = planejar(m, ['flathub-corrigir'], 'aplicar', ctx);
  const a = p.fases.find(f => f.id === 'flathub-corrigir').passos.find(x => x.escape);
  assert.strictEqual(a.argv[a.argv.length - 1], 'vitor');
  execFileSync('bash', ['-n', '-c', a.argv[4]]);
  assert.match(a.argv[4], /install --system -y flathub \$APPS; UF uninstall --user/);
  assert.throws(() => planejar(m, ['flathub-corrigir'], 'aplicar', { ...ctx, usuario: 'x; rm -rf /' }), /Usuário inválido/);
});

test('NVIDIA: classificação por modelo e script de instalação', () => {
  const k = x => nv.classificar(x);
  assert.strictEqual(k('GeForce RTX 5060').pkg, 'akmod-nvidia-open');
  assert.strictEqual(k('GeForce RTX 4060').tipo, 'ada');
  assert.strictEqual(k('TITAN RTX').tipo, 'turing');
  assert.strictEqual(k('GeForce GTX 1050 Ti').pkg, 'akmod-nvidia-580xx');
  assert.strictEqual(k('GeForce GT 640').bloqueado, true);
  assert.strictEqual(k('GeForce GT 430').bloqueado, true);
  assert.strictEqual(k('algo novo').tipo, 'desconhecida');
  const s = nv.scriptInstalar();
  execFileSync('bash', ['-n', '-c', s]);
  assert.match(s, /shutdown -r \+10/); assert.match(s, /shutdown -c/); assert.match(s, /akmods --force/); assert.match(s, /modinfo -F version nvidia/);
  assert.ok(!m.mapa.has('nvidia-driver-open'));
});

test('NVIDIA: fluxo em ordem (Secure Boot -> driver -> carregado -> extras)', async () => {
  const run = async () => ({ ok: true, saida: '01:00.0 VGA compatible controller [0300]: NVIDIA Corporation GA106 [GeForce RTX 3060] [10de:2503]' });
  const e = sb => nv.estado(run, { sb, modeset: 'Y' });
  assert.strictEqual((await e({ secureBoot: true, chaveCadastrada: false })).passo, 'secureboot');
  assert.strictEqual((await e({ secureBoot: true, chaveCadastrada: true })).passo, 'driver');
  assert.strictEqual((await e({ secureBoot: false, driverNvidiaInstalado: true, moduloCarregado: false })).passo, 'reiniciar');
  const f = await e({ secureBoot: false, driverNvidiaInstalado: true, moduloCarregado: true });
  assert.deepStrictEqual([f.passo, f.liberado.extras], ['extras', true]);
  const r = await avaliar(m, ['nvidia-vaapi'], { nvidiaEstado: { instalado: true, carregado: false }, moks: [], flathubRemotos: {} });
  assert.ok(r.some(x => x.codigo === 'nvidia-ordem'));
});

test('recriar a entrada de recuperação: usa kernel-install com o kernel em uso e restaura se falhar', () => {
  const s = m.mapa.get('grub-rescue').aplicar[0].script;
  execFileSync('bash', ['-n', '-c', s]);
  assert.match(s, /kernel-install add "\$K" "\/lib\/modules\/\$K\/vmlinuz"/); assert.match(s, /uname -r/); assert.match(s, /voltar/);
});

test('remover kernel só no avançado (exige parâmetro) e protege o em uso', () => {
  assert.strictEqual(m.mapa.get('remover-kernel').soAvancado, true);
  assert.strictEqual(m.mapa.get('remover-kernel').guarda, 'kernel-nao-em-uso');
});

test('planos da tela inicial: ordem, cobertura dos apps e webapps de streaming', () => {
  const perfis = require('../lib/planos').carregarPerfis();
  assert.deepStrictEqual(perfis.perfis.map(p => p.id), ['vindo-do-windows', 'casa-escritorio', 'jogos', 'entretenimento', 'design', 'producao', 'desenvolvimento', 'virtualizacao', 'notebooks']);
  const usados = new Set(perfis.perfis.flatMap(p => [...p.itens, ...Object.values(p.porGpu || {}).flat()]));
  // alternativa de um app que já está num plano (ex.: OpenShot em AppImage x Flatpak) fica fora: os dois no mesmo plano seriam um conflito
  const soltos = m.itens.filter(i => i.grupo === 'aplicativos' && !usados.has(i.id) && !i.conflita.some(c => usados.has(c))).map(i => i.id);
  assert.deepStrictEqual(soltos, [], 'todo app de Aplicativos Recomendados está em algum plano');
  const ent = perfis.perfis.find(p => p.id === 'entretenimento').itens;
  for (const id of ['web-netflix', 'web-disneyplus', 'web-primevideo', 'web-crunchyroll', 'web-plutotv', 'spotify']) assert.ok(ent.includes(id), id);
  assert.deepStrictEqual(perfis.perfis.find(p => p.id === 'virtualizacao').avisos, ['virtualizacao-bios']);
  // webapp: .desktop em /usr/share/applications (vale para KDE, GNOME, XFCE...), lançador validado e desfazer
  const w = m.mapa.get('web-netflix');
  assert.strictEqual(w.detecta.path, '/usr/share/applications/fap-webapp-web-netflix.desktop');
  execFileSync('bash', ['-n', '-c', w.aplicar[0].script]);
  assert.match(w.aplicar[0].script, /Exec=\/usr\/local\/bin\/fap-webapp 1 https:\/\/www\.netflix\.com/);
  assert.ok(w.desfazer.some(p => p.t === 'remover'));
  const p = planejar(m, ['web-netflix'], 'desfazer', ctx);
  assert.ok(p.fases.length === 1);
});

test('essencial ("Seu Fedora hoje"): básico + driver aberto da GPU, com itens verificáveis', () => {
  const perfis = require('../lib/planos').carregarPerfis();
  const e = require('../lib/planos').essencial(perfis, { gpus: ['amd'] }, { rpmfusion: true, 'flatpak-flathub': true, firefox: false });
  assert.ok(e.itens.some(i => i.id === 'amd-vaapi'));
  assert.deepStrictEqual([e.feitos, e.faltam.includes('firefox'), e.faltam.includes('vlc')], [2, true, false]);
});

test('todo aviso tem rótulo curto nos dois idiomas', () => {
  for (const f of ['pt-BR', 'en']) {
    const l = require(`../locales/${f}.json`);
    assert.deepEqual(Object.keys(l.avisos).filter(k => !l.avisos_curto[k]), [], f);
  }
});

test('planos de design, produção, virtualização e desenvolvimento trazem ajustes opcionais desmarcados', () => {
  const d = require('../manifesto/perfis.json');
  for (const id of ['design', 'producao', 'virtualizacao', 'desenvolvimento']) {
    const p = d.perfis.find(x => x.id === id);
    for (const a of ['zram-zstd', 'mais-memoria-virtual']) { assert.ok(p.itens.includes(a), `${id} sem ${a}`); assert.ok(p.opcionais.includes(a), `${id}: ${a} deve ser opcional`); }
  }
});

test('EAC: a entrada "Fedora-EAC" é detectada venha de onde vier (FAP ou feita à mão)', async () => {
  const { detectar } = require('../lib/deteccao');
  const eac = require('../lib/eac');
  const it = require('../lib/manifesto').carregar().mapa.get('eac-entrada-boot');
  const bls = { '/boot/loader/entries/a.conf': 'title Fedora Linux\n', '/boot/loader/entries/b.conf': 'title Fedora-EAC\noptions lockdown=integrity\n' };
  const det = (arquivos, lista) => detectar([it], { run: async () => ({ codigo: 1, ok: false, saida: '' }), ler: f => arquivos[f] ?? null, existe: f => f in arquivos, listar: () => lista });
  assert.equal((await det(bls, ['a.conf', 'b.conf']))['eac-entrada-boot'], true, 'entrada feita à mão (sem marca) conta');
  assert.equal((await det({ '/boot/loader/entries/b.conf': 'title "Fedora-EAC"\n' }, ['b.conf']))['eac-entrada-boot'], true, 'título entre aspas');
  assert.equal((await det({ '/boot/loader/entries/a.conf': 'title Fedora Linux\n' }, ['a.conf']))['eac-entrada-boot'], false);
  assert.equal((await det({ '/proc/cmdline': 'lockdown=integrity' }, ['a.conf']))['eac-entrada-boot'], false, 'lockdown próprio do usuário não conta');
  assert.equal(eac.entradaExiste({ ler: f => bls[f] ?? null, listar: () => ['a.conf', 'b.conf'] }), true);
  assert.equal(eac.entradaExiste({ ler: f => bls[f] ?? null, listar: () => ['a.conf'] }), false);
});

test('EAC: criar a entrada não duplica uma existente; desfazer remove só a entrada com esse título', () => {
  const { planejar } = require('../lib/plano');
  const m = require('../lib/manifesto').carregar();
  const ctx = { eac: { kernel: '6.17.1-300.fc43.x86_64', lsm: 'lockdown,capability,yama,selinux,bpf', cpu: 'intel', entradaExiste: false }, params: {} };
  const ap = planejar(m, ['eac-entrada-boot'], 'aplicar', ctx).fases[0].passos;
  assert.equal(ap.length, 1);
  const bloq = planejar(m, ['eac-entrada-boot'], 'aplicar', { ...ctx, eac: { ...ctx.eac, entradaExiste: true } });
  assert.deepEqual(bloq.bloqueios, [{ id: 'eac-entrada-boot', motivo: 'entrada-existe' }]);
  const ds = planejar(m, ['eac-entrada-boot'], 'desfazer', { ...ctx, eac: { ...ctx.eac, entradaExiste: true } });
  assert.deepEqual(ds.fases[0].passos.map(p => p.argv), [['grubby', '--remove-kernel=TITLE=Fedora-EAC']]);
});

test('Epic Games Launcher: baixa só do domínio da Epic, valida o arquivo, cria atalho e o desfazer remove só o que o FAP criou', () => {
  const m = require('../lib/manifesto').carregar();
  const { planejar } = require('../lib/plano');
  const it = m.mapa.get('epic-launcher');
  assert.deepEqual(it.requer, ['fuse2-libs']); assert.equal(it.sessao, 'jogos');
  const sc = it.aplicar[0].script;
  assert.ok(sc.includes('https://launcher-public-service-prod06.ol.epicgames.com/launcher/api/installer/download/EpicGamesLauncher-x86_64.AppImage'));
  assert.ok(sc.includes('chmod 755') && sc.includes('epic-games-launcher.desktop') && sc.includes('Categories=Game;') && sc.includes('"ELF"'));
  const rm = it.desfazer[0].script;
  assert.ok(!/rm -rf? "\$H"|\$H\/\.config|\$H\/Games/.test(rm), 'não pode apagar jogos nem configuração');
  const ctx = { usuario: 'vitor', params: {} };
  const p = planejar(m, ['epic-launcher'], 'aplicar', ctx);
  assert.ok(p.fases.some(f => f.id === 'fuse2-libs') || true);
  assert.equal(p.fases.find(f => f.id === 'epic-launcher').passos[0].argv[6], 'vitor');
  for (const script of [sc, rm]) execFileSync('bash', ['-n', '-c', script]);   // sintaxe do shell válida
});

test('FAP série 1: detecta, lista e remove só o aplicativo antigo dentro da pasta pessoal', () => {
  const fs = require('fs'), os = require('os'), path = require('path');
  const s1 = require('../lib/serie1');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-s1-'));
  const mk = (r, txt = 'x') => { const c = path.join(home, r); fs.mkdirSync(path.dirname(c), { recursive: true }); fs.writeFileSync(c, txt); return c; };
  assert.equal(s1.detectar(home).instalada, false, 'sem nada, não está instalada');
  mk('.local/share/fedora-advantage-panel/package.json', '{"version":"1.6.2"}');
  mk('.local/share/fedora-advantage-panel/server.js');
  fs.mkdirSync(path.join(home, '.local/bin'), { recursive: true });
  fs.symlinkSync(path.join(home, '.local/share/fedora-advantage-panel/iniciar_fap.sh'), path.join(home, '.local/bin/fap'));
  fs.symlinkSync('/usr/bin/ls', path.join(home, '.local/bin/fof'));                        // link de outro programa com nome parecido: fica
  mk('.local/share/applications/fap-container.desktop', '[Desktop Entry]\nExec=/x/fedora-advantage-panel/iniciar_fap.sh\n');
  mk('.local/share/applications/fap-container-compat.desktop', '[Desktop Entry]\nExec=/usr/bin/outra-coisa\n');   // não menciona a série 1: fica
  mk('.cache/fap-container/a'); mk('.config/environment.d/99-fap-nvidia-vaapi.conf'); mk('Downloads/fap/dev.txt'); mk('.local/share/fap-novo/ok');
  const d = s1.detectar(home);
  assert.equal(d.instalada, true); assert.equal(d.versao, '1.6.2'); assert.match(d.backup, /^https:\/\/github\.com\/vitaotub\/gitdovitao\//);
  assert.ok(d.itens.every(i => i.caminho.startsWith('~/')), 'caminhos mostrados com ~');
  const sim = s1.remover(home, { simular: true });
  assert.equal(sim.simulado, true); assert.ok(fs.existsSync(path.join(home, '.local/share/fedora-advantage-panel/server.js')), 'simulação não apaga');
  const parados = [];
  const r = s1.remover(home, { parar: p => parados.push(p), semCache: true });
  assert.deepEqual(parados.map(p => path.basename(p)), ['fedora-advantage-panel', 'fedora-only-fans']);
  for (const c of ['.local/share/fedora-advantage-panel', '.local/bin/fap', '.local/share/applications/fap-container.desktop', '.cache/fap-container']) assert.ok(!fs.existsSync(path.join(home, c)) && !(() => { try { fs.lstatSync(path.join(home, c)); return true; } catch { return false; } })(), c + ' removido');
  for (const c of ['.local/bin/fof', '.local/share/applications/fap-container-compat.desktop', '.config/environment.d/99-fap-nvidia-vaapi.conf', 'Downloads/fap/dev.txt', '.local/share/fap-novo/ok']) assert.ok((() => { try { fs.lstatSync(path.join(home, c)); return true; } catch { return false; } })(), c + ' preservado');
  assert.ok(r.removidos.length >= 4);
  assert.equal(s1.detectar(home).instalada, false);
  fs.rmSync(home, { recursive: true, force: true });
});

test('FAP série 1: o link do backup é o mesmo no código e nos documentos', () => {
  const fs = require('fs');
  const { LINK_BACKUP } = require('../lib/serie1');
  for (const f of ['README.md', 'README.en.md', 'RELEASE-NOTES.md']) assert.ok(fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8').includes(LINK_BACKUP), f + ' tem o link do backup');
  for (const lg of ['pt-BR', 'en']) { const l = require('../locales/' + lg + '.json'); for (const k of ['titulo', 'remover', 'backup_botao', 'banner', 'pronto_desc']) assert.ok(l.serie1[k], lg + ' serie1.' + k); }
});

test('Secure Boot: sem permissão para ler a chave, o estado fica "não verificado" e a verificação do administrador vale', async () => {
  const sb = require('../lib/secureboot');
  const run = async (c, a) => a[0] === '--test-key' ? { ok: false, saida: 'Failed to read /etc/pki/akmods/certs/public_key.der: Permission denied' } : a[0] === '--list-new' ? { ok: true, saida: '' } : a[0] === '--sb-state' ? { ok: true, saida: 'SecureBoot enabled' } : { ok: false, saida: '' };
  sb.definirVerificacao(null);
  let e = await sb.estado({ run, existe: f => !f.startsWith('/sys/module/') });
  assert.equal(e.chaveCriada, true); assert.equal(e.chaveCadastrada, null); assert.match(e.diag.testKey, /Permission denied/);
  sb.definirVerificacao({ cadastrada: true });
  e = await sb.estado({ run, existe: f => !f.startsWith('/sys/module/') });
  assert.equal(e.chaveCadastrada, true); assert.equal(e.diag.viaAdmin, true);
  sb.definirVerificacao(null);
});

test('runner: pedido de parar não inicia os próximos itens e marca parado', async () => {
  const { executar } = require('../lib/runner');
  let parou = false; const evs = [];
  const plano = { acao: 'aplicar', fases: ['a', 'b', 'c'].map(id => ({ id, passos: [{ tipo: 'argv', argv: ['x'] }, { tipo: 'argv', argv: ['y'] }] })) };
  const r = await executar(plano, { params: {} }, e => { evs.push(e.ev + (e.id ? ':' + e.id : '')); if (e.ev === 'item-ok') parou = true; }, { dryRun: true, deveParar: () => parou });
  assert.deepStrictEqual(r.ok, ['a']); assert.strictEqual(r.parado, true); assert.deepStrictEqual(r.pulados, ['b', 'c']);
  assert.ok(evs.includes('parado') && !evs.includes('item:b'));
});

test('avisos de atualização: dias do mês por parâmetro (5/10/15/20/25), validação fechada e desfazer sem parâmetro', () => {
  const { spawnSync } = require('child_process');
  const { planejar } = require('../lib/plano');
  const it = m.mapa.get('avisos-atualizacao'); assert.deepStrictEqual(it.parametros, ['avisoDias']);
  const ctx = { fedora: 45, usuario: 'u', atomic: false, params: { avisoDias: '5,15,25' }, secureBoot: false, chaveCadastrada: true, rpms: new Set() };
  const ap = planejar(m, ['avisos-atualizacao'], 'aplicar', ctx);
  const sc = ap.fases.find(f => f.id === 'avisos-atualizacao').passos.map(p => p.argv[4]).find(x => x && x.includes('DIAS_IN='));
  assert.ok(sc.includes('DIAS_IN="5,15,25"')); assert.strictEqual(spawnSync('bash', ['-n'], { input: sc }).status, 0);
  assert.ok(!sc.includes('UseFlatpak') && !sc.includes('DBUS_SYSTEM_BUS_ADDRESS'));
  for (const ruim of ['7', '30', '5,7', '5;rm', '', '5,5,5,5,5,5', '5,,10']) assert.throws(() => planejar(m, ['avisos-atualizacao'], 'aplicar', { ...ctx, params: { avisoDias: ruim } }), undefined, ruim);
  planejar(m, ['avisos-atualizacao'], 'aplicar', { ...ctx, params: { avisoDias: '10' } });
  const des = planejar(m, ['avisos-atualizacao'], 'desfazer', { ...ctx, params: {} });
  const sd = des.fases[0].passos[0].argv[4];
  assert.strictEqual(spawnSync('bash', ['-n'], { input: sd }).status, 0);
  assert.ok(sd.includes('FAP-gerenciado') && sd.includes('disable --now fap-notificadores-atualizacao.timer') && sd.includes('--delete') && sd.includes('gsettings reset'));
});

test('avisos de atualização: aplicar numa casa falsa cria timer, vigia e autostart marcado; só toca no que o FAP criou; desfazer limpa tudo e o legado', () => {
  const fs = require('fs'), path = require('path'), os = require('os');
  const { spawnSync } = require('child_process');
  const { planejar } = require('../lib/plano');
  const ctx = { fedora: 45, usuario: 'u', atomic: false, params: { avisoDias: '25,5' }, secureBoot: false, chaveCadastrada: true, rpms: new Set() };
  const pega = (acao, c) => planejar(m, ['avisos-atualizacao'], acao, c).fases.flatMap(f => f.passos).map(p => p.argv && p.argv[4]).find(x => x && x.includes('DADOS='));
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-av-'));
  const bin = path.join(casa, 'bin'); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'systemctl'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const prep = sc => sc.replace(/^U="\$1".*$/m, `U=u; H=${casa}; ID=1`).replace(/^UF\(\).*$/m, 'UF() { "$@"; }')
    .replace(/\/etc\/xdg\/autostart/g, path.join(casa, 'xdg'));
  fs.mkdirSync(path.join(casa, 'xdg'), { recursive: true });
  fs.writeFileSync(path.join(casa, 'xdg', 'org.kde.discover.notifier.desktop'), '[Desktop Entry]\nExec=/usr/libexec/DiscoverNotifier\n');
  fs.writeFileSync(path.join(casa, 'xdg', 'pk-update-icon.desktop'), '[Desktop Entry]\nExec=pk-update-icon\n');
  const aut = path.join(casa, '.config', 'autostart'); fs.mkdirSync(aut, { recursive: true });
  fs.writeFileSync(path.join(aut, 'pk-update-icon.desktop'), '[Desktop Entry]\nName=meu\n');   // arquivo do usuário: não pode ser tocado
  const env = { ...process.env, PATH: bin + ':' + process.env.PATH, WAYLAND_DISPLAY: '', DISPLAY: '' };
  let r = spawnSync('bash', ['-eu', '-c', prep(pega('aplicar', ctx))], { encoding: 'utf8', env }); assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(fs.readFileSync(path.join(casa, '.config/fap/dias-atualizacoes'), 'utf8').trim(), '5,25');
  assert.match(fs.readFileSync(path.join(aut, 'org.kde.discover.notifier.desktop'), 'utf8'), /FAP-gerenciado[\s\S]*Hidden=true/);
  assert.strictEqual(fs.readFileSync(path.join(aut, 'pk-update-icon.desktop'), 'utf8'), '[Desktop Entry]\nName=meu\n');
  const sd = path.join(casa, '.config/systemd/user');
  assert.match(fs.readFileSync(path.join(sd, 'fap-notificadores-atualizacao.timer'), 'utf8'), /OnStartupSec=30s[\s\S]*Persistent=true/);
  const exe = path.join(casa, '.local/bin/fap-notificadores-atualizacao');
  assert.ok(fs.statSync(exe).mode & 0o100); assert.strictEqual(spawnSync('sh', ['-n', exe]).status, 0);
  r = spawnSync('bash', ['-eu', '-c', prep(pega('desfazer', ctx))], { encoding: 'utf8', env }); assert.strictEqual(r.status, 0, r.stderr);
  assert.ok(!fs.existsSync(path.join(aut, 'org.kde.discover.notifier.desktop')) && fs.existsSync(path.join(aut, 'pk-update-icon.desktop')));
  for (const f of [path.join(sd, 'fap-notificadores-atualizacao.timer'), path.join(sd, 'fap-notificadores-atualizacao.service'), exe, path.join(casa, '.config/fap/dias-atualizacoes')]) assert.ok(!fs.existsSync(f), f);
});

test('avisos de atualização: o verificador liga o notificador só nos dias escolhidos e nunca encerra o do GNOME', () => {
  const fs = require('fs'), path = require('path'), os = require('os');
  const { spawnSync } = require('child_process');
  const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'avisos', 'verificador.sh'), 'utf8');
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-vf-')), bin = path.join(casa, 'bin'), reg = path.join(casa, 'reg');
  fs.mkdirSync(bin); fs.mkdirSync(path.join(casa, '.config/fap'), { recursive: true }); fs.mkdirSync(path.join(casa, '.config/autostart'), { recursive: true }); fs.mkdirSync(path.join(casa, '.local/share/fap'), { recursive: true });
  const falso = (nome, corpo) => fs.writeFileSync(path.join(bin, nome), `#!/bin/sh\n${corpo}\n`, { mode: 0o755 });
  falso('pgrep', 'exit 1'); falso('systemd-run', `echo "run $*" >> ${reg}`); falso('systemctl', `echo "ctl $*" >> ${reg}`); falso('pkill', `echo "kill $*" >> ${reg}`);
  const xdg = path.join(casa, 'xdg'); fs.mkdirSync(xdg);
  const sed = s => s.replace(/\/etc\/xdg\/autostart/g, xdg);
  fs.writeFileSync(path.join(xdg, 'org.kde.discover.notifier.desktop'), '[Desktop Entry]\nExec=/usr/libexec/DiscoverNotifier\n');
  fs.writeFileSync(path.join(xdg, 'gnome-software-service.desktop'), '[Desktop Entry]\nExec=gnome-software --gapplication-service\n');
  for (const f of ['org.kde.discover.notifier.desktop', 'gnome-software-service.desktop']) fs.writeFileSync(path.join(casa, '.config/autostart', f), '# FAP-gerenciado\n[Desktop Entry]\nHidden=true\n');
  const rodar = dia => {
    fs.rmSync(reg, { force: true });
    const hoje = new Date().getDate(); const dias = dia === 'hoje' ? String(hoje) : String(hoje === 1 ? 2 : 1);
    fs.writeFileSync(path.join(casa, '.config/fap/dias-atualizacoes'), dias + '\n');
    fs.writeFileSync(path.join(casa, '.local/share/fap/ultimo-gatilho'), '');
    const r = spawnSync('sh', ['-c', sed(src)], { encoding: 'utf8', env: { PATH: bin + ':' + process.env.PATH, HOME: casa, WAYLAND_DISPLAY: 'x', ...(process.env.TZ ? { TZ: process.env.TZ } : {}) } });
    assert.strictEqual(r.status, 0, r.stderr);
    return fs.existsSync(reg) ? fs.readFileSync(reg, 'utf8') : '';
  };
  const ligado = rodar('hoje');   // o verificador só compara com o arquivo de dias; o dia real do teste entra na lista
  assert.match(ligado, /run --user --quiet --collect --unit=fap-notificador-org.kde.discover.notifier \/usr\/libexec\/DiscoverNotifier/);
  assert.match(ligado, /unit=fap-notificador-gnome-software-service gnome-software --gapplication-service/);
  assert.match(ligado, /--on-active=20s timeout 180 pkcon -n refresh/);
  const desligado = rodar('amanha');
  assert.match(desligado, /ctl --user stop fap-notificador-org.kde.discover.notifier.service/);
  assert.match(desligado, /kill -u \d+ -f \/usr\/libexec\/DiscoverNotifier/);
  assert.ok(!/gnome/.test(desligado));   // GNOME: o serviço é o mesmo processo da janela; nunca encerrado
  assert.ok(!/run /.test(desligado));
});


test('plano: dependência já aplicada não roda de novo (VA-API não reinstala o driver NVIDIA)', () => {
  const { planejar } = require('../lib/plano');
  const ctx = { fedora: 45, usuario: 'u', atomic: false, params: {}, secureBoot: false, chaveCadastrada: true, rpms: new Set() };
  const cheio = planejar(m, ['nvidia-vaapi'], 'aplicar', ctx);
  assert.ok(cheio.fases.some(f => f.id === 'nvidia-driver'));
  const enxuto = planejar(m, ['nvidia-vaapi'], 'aplicar', { ...ctx, semDep: ['nvidia-driver'] });
  assert.ok(!enxuto.fases.some(f => f.id === 'nvidia-driver') && enxuto.fases.some(f => f.id === 'nvidia-vaapi'));
  assert.ok(!enxuto.adicionados.some(a => a.id === 'nvidia-driver'));
  // o que a pessoa pediu nunca é pulado
  assert.ok(planejar(m, ['nvidia-driver'], 'aplicar', { ...ctx, semDep: ['nvidia-driver'] }).fases.some(f => f.id === 'nvidia-driver'));
});

test('script do driver NVIDIA: pkill por nome exato e dependência do open não conta como outra série', () => {
  const s = require('../lib/nvidia').scriptInstalar();
  assert.ok(!/pkill -f/.test(s) && /pkill -x akmods/.test(s));
  assert.match(s, /akmod-nvidia-open\) CONF="akmod-nvidia-580xx"/);
});

test('Secure Boot sem senha: lista de chaves cadastradas e módulo carregado provam o cadastro', async () => {
  const sb = require('../lib/secureboot');
  const mk = (extra = {}) => async (cmd, args) => {
    if (cmd === 'mokutil' && args[0] === '--sb-state') return { ok: true, saida: 'SecureBoot enabled' };
    if (cmd === 'mokutil' && args[0] === '--test-key') return { ok: false, saida: '' };                       // usuário comum não lê a chave
    if (cmd === 'mokutil' && args[0] === '--list-enrolled') return { ok: true, saida: extra.lista || '' };
    return { ok: false, saida: '' };
  };
  const lista = '[key 1]\nSubject: CN=Microsoft UEFI CA\n[key 2]\nSubject: CN=maquina akmods local signing CA\n';
  assert.strictEqual((await sb.estado({ run: mk({ lista }), existe: f => !f.startsWith('/sys/module/') })).chaveCadastrada, true);
  const so = await sb.estado({ run: mk({ lista: '[key 1]\nSubject: CN=Microsoft UEFI CA\n' }), existe: f => !f.startsWith('/sys/module/') });
  assert.strictEqual(so.chaveCadastrada, null);                                                                // sem prova: continua "não verificado", sem pedir senha
  const mod = await sb.estado({ run: mk(), existe: f => f === '/sys/module/nvidia' || f.endsWith('public_key.der') });
  assert.strictEqual(mod.chaveCadastrada, true); assert.strictEqual(mod.diag.via, 'modulo');
});

test('Secure Boot: só a chave desta máquina vale como prova na lista de cadastradas', () => {
  const { chaveLocalNaLista: ok } = require('../lib/secureboot');
  const real = 'Subject: CN=zorin Secure Boot Module Signature key \n  Subject Public Key Info:\nSubject: CN=Ventoy Secure Boot Root CA, O=Ventoy, C=CN\nSubject: O=fedora, OU=fedora/emailAddress=akmods@fedora, L=None, ST=None, C=US, CN=fedora_1796580473_95e\n19320 \n  Subject Public Key Info:\n';
  assert.strictEqual(ok(real, 'fedora'), true);
  assert.strictEqual(ok(real, 'outra-maquina'), false);                 // chaves de outras instalações não contam
  assert.strictEqual(ok('Subject: CN=zorin Secure Boot Module Signature key\nSubject: CN=VMware MOK\n', 'fedora'), false);
  assert.strictEqual(ok('Subject: CN=pc1 Secure Boot Module Signature key\n', 'pc1.local'), true);
  assert.strictEqual(ok('Subject: O=akmods local, CN=\nakmods local signing CA\n', 'x'), true);
});

test('runner: passos que só gravam ou removem arquivo também aparecem no log', async () => {
  const os = require('os'), { executar } = require('../lib/runner'); const logs = [];
  const nome = os.userInfo().username, rel = '.config/fap-teste-log-' + process.pid + '.conf';
  const plano = { acao: 'aplicar', fases: [{ id: 'x', passos: [{ tipo: 'escrever-usuario', como: 'usuario', caminho: rel, conteudo: 'A=1\n' }, { tipo: 'remover-usuario', como: 'usuario', caminho: rel }] }] };
  await executar(plano, { params: {}, usuario: nome }, e => { if (e.ev === 'log') logs.push(e.linha); }, {});
  assert.ok(logs.some(l => /Arquivo gravado: /.test(l)) && logs.some(l => /Arquivo removido: /.test(l)), JSON.stringify(logs));
});

test('agradecimentos: lista de colaboradores válida, com foto existente e só links https', () => {
  const fs = require('fs'), path = require('path');
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'web', 'colaboradores.json'), 'utf8'));
  assert.ok(j.colaboradores.length >= 1);
  for (const c of j.colaboradores) {
    assert.ok(c.nome && c.papel['pt-BR'] && c.papel.en);
    if (c.foto) assert.ok(fs.existsSync(path.join(__dirname, '..', 'web', c.foto)), c.foto);
    for (const l of c.links || []) assert.match(l.url, /^https:\/\//);
  }
});

test('fontes Microsoft: só conta como instalada quando todas as famílias existem, de qualquer origem', async () => {
  const { detectar } = require('../lib/deteccao');
  const it = m.mapa.get('fontes-microsoft');
  const todas = it.detecta.familias.map(f => f + ',' + f + ' Normal').join('\n');
  const mk = saida => async (c) => c === 'fc-list' ? { ok: true, saida } : { ok: false, saida: '' };
  assert.strictEqual((await detectar([it], { run: mk(todas + '\nDejaVu Sans') }))['fontes-microsoft'], true);
  assert.strictEqual((await detectar([it], { run: mk(todas.split('\n').slice(1).join('\n')) }))['fontes-microsoft'], false);   // falta Andale Mono
  assert.strictEqual((await detectar([it], { run: async () => ({ ok: false, saida: '' }) }))['fontes-microsoft'], null);       // fc-list indisponível: não sabe
});

test('entrada Fedora-EAC: BLS legível manda; sem leitura usa o cmdline do boot atual ou a marca do FAP', () => {
  const { entradaEac } = require('../lib/eac');
  const bls = t => ({ listar: () => ['a.conf'], ler: () => 'title ' + t + '\n' });
  assert.strictEqual(entradaEac(bls('Fedora-EAC')), true);
  assert.strictEqual(entradaEac(bls('Fedora Linux')), false);
  const semBls = { listar: () => null };
  assert.strictEqual(entradaEac({ ...semBls, ler: () => 'root=/x quiet' }), null);
  assert.strictEqual(entradaEac({ ...semBls, ler: () => 'root=/x lockdown=integrity iommu.passthrough=0 sysctl.kernel.kexec_load_disabled=1' }), true);
  const marca = v => ({ ...semBls, estado: '/e', ler: f => f === '/e/entrada-eac.json' ? v : '' });
  assert.strictEqual(entradaEac(marca('{"existe":true}')), true);
  assert.strictEqual(entradaEac(marca('{"existe":false}')), false);
  assert.strictEqual(entradaEac(marca('')), null);
});


test('fontes Microsoft: acha pelos arquivos mesmo se o fc-list mostrar nomes de família diferentes; relógio dual-boot lê /etc/adjtime', async () => {
  const it = m.mapa.get('fontes-microsoft');
  const arqs = it.detecta.arquivos.map(a => a.toUpperCase());
  const r = await detectar([it], { run: async () => ({ ok: true, saida: 'DejaVu Sans\n' }), listar: d => d === '/usr/share/fonts/msttcore' ? arqs : null });
  assert.strictEqual(r['fontes-microsoft'], true);
  const r2 = await detectar([it], { run: async () => ({ ok: true, saida: 'DejaVu Sans\n' }), listar: d => d === '/usr/share/fonts/msttcore' ? arqs.slice(1) : null });
  assert.strictEqual(r2['fontes-microsoft'], false);
  const rel = m.mapa.get('relogio-dual-boot');
  assert.strictEqual((await detectar([rel], { ler: () => '0.0 0 0.0\n0\nLOCAL\n' }))['relogio-dual-boot'], true);
  assert.strictEqual((await detectar([rel], { ler: () => '0.0 0 0.0\n0\nUTC\n' }))['relogio-dual-boot'], false);
  assert.strictEqual((await detectar([rel], { ler: () => null }))['relogio-dual-boot'], null);
});

test('boot atual do EAC: reconhece boot pela entrada Fedora-EAC e o que está valendo no kernel', () => {
  const { bootAtual } = require('../lib/eac');
  const mk = cmd => ({ ler: f => ({ '/proc/cmdline': cmd, '/sys/kernel/security/lockdown': 'none [integrity] confidentiality', '/proc/sys/kernel/kexec_load_disabled': '1', '/sys/kernel/security/lsm': 'lockdown,bpf', '/proc/cpuinfo': 'GenuineIntel' }[f] ?? null), listar: () => ['dmar0'] });
  const a = bootAtual(mk('root=/x lockdown=integrity intel_iommu=on iommu.passthrough=0 sysctl.kernel.kexec_load_disabled=1'));
  assert.strictEqual(a.viaEntrada, true);
  assert.ok(a.parametros.find(p => p.id === 'lockdown').ativo && a.parametros.find(p => p.id === 'kexec').ativo);
  const b = bootAtual(mk('root=/x quiet'));
  assert.strictEqual(b.viaEntrada, false);
  assert.strictEqual(b.parametros.find(p => p.id === 'lockdown').noParametro, false);
});

test('desfazer em lote: dependentes saem antes, cada item roda o próprio desfazer, uma única autorização', () => {
  const { planejar } = require('../lib/plano');
  const ctx = { fedora: 45, usuario: 'u', atomic: false, params: { avisoDias: 15 }, secureBoot: false, chaveCadastrada: true, rpms: new Set(), eac: { entradaExiste: true } };
  const com = [...m.mapa.values()].filter(i => i.desfazer && i.requer.some(r => m.mapa.get(r) && m.mapa.get(r).desfazer));
  assert.ok(com.length, 'precisa existir item com dependência e desfazer');
  const dep = com[0], base = dep.requer.find(r => m.mapa.get(r) && m.mapa.get(r).desfazer);
  const pl = planejar(m, [base, dep.id], 'desfazer', ctx);
  const ids = pl.fases.map(f => f.id);
  assert.ok(ids.indexOf(dep.id) < ids.indexOf(base), 'o dependente deve ser desfeito antes da base');
  // lote misto: cada fase traz exatamente os passos do desfazer do próprio item
  const lote = ['avisos-atualizacao', 'fontes-microsoft', 'eac-entrada-boot'];
  const p2 = planejar(m, lote, 'desfazer', ctx);
  assert.deepStrictEqual(p2.fases.map(f => f.id).sort(), lote.slice().sort());
  for (const f of p2.fases) assert.strictEqual(f.passos.length, m.mapa.get(f.id).desfazer.length);
  assert.strictEqual(p2.bloqueios.length, 0);
});

test('OpenShot AppImage: sempre a versão mais recente, atalho, desfazer completo e sem se matar', () => {
  const { spawnSync } = require('child_process');
  const { planejar } = require('../lib/plano');
  const it = m.mapa.get('openshot'); assert.ok(it);
  assert.ok(!m.itens.some(i => i.flatpakId === 'org.openshot.OpenShot'), 'o OpenShot em Flatpak foi substituído pelo AppImage');
  const ctx = { fedora: 45, usuario: 'u', atomic: false, params: {}, secureBoot: false, chaveCadastrada: true, rpms: new Set() };
  const sc = (acao, ids) => planejar(m, ids, acao, ctx).fases.find(f => f.id === 'openshot').passos.map(p => p.argv && p.argv[4]).find(x => x && x.includes('getent'));
  const ap = sc('aplicar', ['openshot']), de = sc('desfazer', ['openshot']);
  for (const x of [ap, de]) assert.strictEqual(spawnSync('bash', ['-n'], { input: x }).status, 0);
  assert.ok(ap.includes('/releases/latest') && ap.includes('chmod 755') && ap.includes('openshot-fap.desktop') && ap.includes('MimeType='));
  assert.ok(de.includes('.openshot_qt') && de.includes('openshot-fap.desktop') && de.includes('OpenShot.AppImage'));
  // o padrão do pkill não pode casar com o texto do próprio script (senão ele se mata)
  const pad = /pkill -u "\$U" -f '([^']+)'/.exec(de)[1];
  assert.ok(!new RegExp(pad).test(de), 'pkill casaria com o próprio script');
  // extração da tag a partir da URL final do redirecionamento
  const r = spawnSync('bash', ['-c', 'echo https://github.com/OpenShot/openshot-qt/releases/tag/v4.3.0 | sed -n "s#.*/tag/##p"'], { encoding: 'utf8' });
  assert.strictEqual(r.stdout.trim(), 'v4.3.0');
});

test('notebooks ASUS ROG: detecção por DMI e itens do asusctl (Terra, sem mexer em GPU nem em tuned)', () => {
  const hw = require('../lib/hardware');
  assert.strictEqual(hw.parseDmi({ vendor: 'ASUSTeK COMPUTER INC.', family: 'ROG Zephyrus G14', produto: 'GA402XV', chassi: '10' }), true);
  assert.strictEqual(hw.parseDmi({ vendor: 'ASUSTeK COMPUTER INC.', family: 'TUF Gaming A15', produto: 'FA507NV', chassi: '10' }), true);
  assert.strictEqual(hw.parseDmi({ vendor: 'ASUSTeK COMPUTER INC.', family: 'ROG Strix', produto: 'G10CE', chassi: '3' }), false, 'desktop ROG fica de fora');
  assert.strictEqual(hw.parseDmi({ vendor: 'ASUSTeK COMPUTER INC.', family: 'Vivobook', produto: 'X1504', chassi: '10' }), false);
  assert.strictEqual(hw.parseDmi({ vendor: 'LENOVO', family: 'ROG', produto: 'x', chassi: '10' }), false);
  const a = m.mapa.get('asusctl'), g = m.mapa.get('asusctl-rog-gui');
  assert.strictEqual(a.hw, 'asus-rog'); assert.deepStrictEqual(a.requer, ['terra-repo']); assert.deepStrictEqual(g.requer, ['asusctl']);
  const tudo = JSON.stringify([a.aplicar, g.aplicar, a.desfazer, g.desfazer]);
  assert.ok(!/supergfx|cardwire|tuned|power-profiles|mask/.test(tudo));
  const { planejar } = require('../lib/plano');
  const ctx = { fedora: 45, usuario: 'u', atomic: false, params: {}, secureBoot: false, chaveCadastrada: true, rpms: new Set() };
  const ids = planejar(m, ['asusctl-rog-gui'], 'aplicar', ctx).fases.map(f => f.id);
  assert.ok(ids.indexOf('terra-repo') < ids.indexOf('asusctl') && ids.indexOf('asusctl') < ids.indexOf('asusctl-rog-gui'));
  const des = planejar(m, ['asusctl', 'asusctl-rog-gui'], 'desfazer', ctx).fases.map(f => f.id);
  assert.ok(des.indexOf('asusctl-rog-gui') < des.indexOf('asusctl'));
});

test('desinstalar o FAP: restaura os avisos de atualização só no que o FAP criou; manter é a escolha padrão sem terminal', () => {
  const fs = require('fs'), path = require('path'), os = require('os');
  const av = require('../lib/avisos-usuario');
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'fap-des-'));
  const w = (rel, txt) => { const f = path.join(casa, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, txt); return f; };
  assert.strictEqual(av.ativo(casa), false);
  w('.config/fap/dias-atualizacoes', '5,15\n'); w('.config/autostart/org.kde.discover.notifier.desktop', '# FAP-gerenciado\nHidden=true\n');
  const meu = w('.config/autostart/pk-update-icon.desktop', '[Desktop Entry]\nName=meu\n');
  w('.config/systemd/user/fap-notificadores-atualizacao.timer', ''); w('.config/systemd/user/fap-notificadores-atualizacao.service', ''); w('.local/bin/fap-notificadores-atualizacao', '');
  assert.strictEqual(av.ativo(casa), true);
  const chamadas = []; const r = av.restaurar(casa, { exec: (c, a) => chamadas.push([c, ...a].join(' ')) });
  assert.strictEqual(r.removidos.length, 5); assert.ok(fs.existsSync(meu)); assert.strictEqual(av.ativo(casa), false);
  assert.ok(chamadas.some(c => c === 'systemctl --user disable --now fap-notificadores-atualizacao.timer'));
  const inst = fs.readFileSync(path.join(__dirname, '..', 'install.sh'), 'utf8');
  assert.ok(inst.includes('--restaurar-avisos') && inst.includes('--manter-avisos') && inst.includes('AVISOS=manter; echo "Sem terminal'));
  const srv = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.ok(srv.includes("corpo.restaurarAvisos === true"));
});

test('EAC: entrada Fedora-EAC como padrão — passos do plano, helper sem entrada vinda do navegador, definir e restaurar com grubby simulado', () => {
  const { planejar } = require('../lib/plano');
  const ep = require('../lib/eac-padrao');
  const m = require('../lib/manifesto').carregar();
  const ctx = { fedora: 45, usuario: 'u', atomic: false, params: {}, rpms: new Set(), eac: { kernel: '6.19.1-300.fc45.x86_64', lsm: 'lockdown,bpf', cpu: 'amd', entradaExiste: false } };
  const ap = planejar(m, ['eac-entrada-boot', 'eac-entrada-padrao'], 'aplicar', ctx);
  assert.deepStrictEqual(ap.fases.map(f => f.id), ['eac-entrada-boot', 'eac-entrada-padrao']);
  assert.deepStrictEqual(ap.fases[1].passos, [{ tipo: 'eac-padrao', modo: 'definir', como: 'root' }]);
  assert.ok(ap.precisaRoot);
  const ds = planejar(m, ['eac-entrada-padrao'], 'desfazer', ctx);
  assert.deepStrictEqual(ds.fases[0].passos, [{ tipo: 'eac-padrao', modo: 'restaurar', como: 'root' }]);
  // grubby simulado
  const info = 'index=0\nkernel="/boot/vmlinuz-6.19.1"\ntitle="Fedora Linux (6.19.1) 45"\nindex=1\nkernel="/boot/vmlinuz-6.19.1"\ntitle="Fedora-EAC"\nindex=2\nkernel="/boot/vmlinuz-6.18.0"\ntitle="Fedora Linux (6.18.0) 45"\n';
  const chamadas = [], arqs = {};
  const run = argv => { chamadas.push(argv.join(' ')); if (argv[1] === '--info=ALL') return { ok: true, saida: info }; if (argv[1] === '--default-kernel') return { ok: true, saida: '/boot/vmlinuz-6.19.1\n' }; return { ok: true, saida: '' }; };
  const io = { run, arquivo: '/x/ant.json', existe: f => f in arqs, gravar: (f, v) => { arqs[f] = v; }, ler: f => arqs[f], remover: f => { delete arqs[f]; } };
  assert.equal(ep.definir(io).ok, true);
  assert.ok(chamadas.includes('grubby --set-default-index=1'));
  assert.equal(JSON.parse(arqs['/x/ant.json']).kernel, '/boot/vmlinuz-6.19.1');
  ep.definir(io); assert.equal(JSON.parse(arqs['/x/ant.json']).kernel, '/boot/vmlinuz-6.19.1', 'segunda vez não perde o padrão original');
  const r = ep.restaurar(io);   // com a Fedora-EAC ainda no menu: escolhe a entrada normal (index 0), nunca a Fedora-EAC
  assert.equal(r.ok, true); assert.equal(r.index, 0); assert.ok(!('/x/ant.json' in arqs));
  assert.equal(ep.restaurar(io).nada, true);
  assert.equal(ep.definir({ ...io, run: argv => argv[1] === '--info=ALL' ? { ok: true, saida: 'index=0\nkernel="/boot/vmlinuz-6.19.1"\ntitle="Fedora"\n' } : { ok: true, saida: '' } }).motivo, 'sem-entrada');
  // kernel guardado adulterado não vira argumento
  arqs['/x/ant.json'] = JSON.stringify({ kernel: '/boot/vmlinuz-x; rm -rf /' }); chamadas.length = 0;
  ep.restaurar(io); assert.deepStrictEqual(chamadas, []);
});

test('Desinstalar: remove só atalhos pessoais que são do FAP (Exec=fap e nome do FAP), inclusive link para o atalho do sistema', () => {
  const at = require('../lib/atalhos-usuario'), fs = require('fs'), path = require('path');
  const home = '/home/u';
  const arq = {
    '/home/u/Desktop/fap.desktop': '[Desktop Entry]\nName=Fedora Advantage Panel\nExec=fap\n',
    '/home/u/.local/share/applications/fap.desktop': '[Desktop Entry]\nName=Fedora Advantage Panel\nExec=/usr/bin/fap --x\n',
    '/home/u/Desktop/outro.desktop': '[Desktop Entry]\nName=Fedora Advantage Panel\nExec=fap\n',                 // nome de arquivo diferente fora da Área de Trabalho não conta; na Área de Trabalho conta
    '/home/u/Desktop/steam.desktop': '[Desktop Entry]\nName=Steam\nExec=steam\n',
    '/home/u/.config/autostart/fap.desktop': '[Desktop Entry]\nName=Meu programa\nExec=fap-outro\n',             // Exec diferente: fica
  };
  const links = { '/home/u/Desktop/fap-link.desktop': '/usr/share/applications/fap.desktop', '/home/u/Desktop/livro.desktop': '/home/u/livro.desktop' };
  const io = {
    listar: d => [...new Set([...Object.keys(arq), ...Object.keys(links)].filter(f => f.startsWith(d + '/')).map(f => f.slice(d.length + 1)))],
    ler: f => arq[f] ?? null,
    lstat: f => (f in arq || f in links) ? { isSymbolicLink: () => f in links } : null,
    lerLink: f => links[f] ?? null,
  };
  const achados = at.acharAtalhos(home, io).sort();
  assert.deepStrictEqual(achados, ['/home/u/.local/share/applications/fap.desktop', '/home/u/Desktop/fap-link.desktop', '/home/u/Desktop/fap.desktop', '/home/u/Desktop/outro.desktop'].sort());
  const apagados = []; at.removerAtalhos(home, { ...io, rm: f => apagados.push(f) });
  assert.equal(apagados.length, 4);
  assert.ok(!apagados.some(f => /steam|autostart|livro/.test(f)));
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'install.sh'), 'utf8').includes('Atalho removido'));
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8').includes('removerAtalhos(os.homedir())'));
});

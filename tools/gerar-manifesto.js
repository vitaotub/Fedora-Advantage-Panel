'use strict';
// Gera manifesto/itens.json e os nomes em locales/*.json.
// Esta é a ÚNICA fonte de verdade do que o FAP sabe fazer. Nada de comando
// fora daqui. Rodar: node tools/gerar-manifesto.js
const fs = require('fs');
const path = require('path');

const itens = [];
const nomes = { 'pt-BR': {}, en: {} };

// ---- construtores de passos ----
const dnf = (...a) => ({ t: 'dnf', args: a });
const dnfI = (...p) => dnf('install', '-y', ...p);
const dnfR = (...p) => dnf('remove', '-y', ...p);
const fpI = id => ({ t: 'flatpak', args: ['install', '{escopo}', '-y', 'flathub', id] });
const fpR = id => ({ t: 'flatpak', args: ['uninstall', '{escopo}', '-y', id] });
const escrever = (caminho, conteudo) => ({ t: 'escrever', caminho, conteudo });
const remover = caminho => ({ t: 'remover', caminho });
const sysctl = { t: 'sysctl-recarregar' };
const grubbyAdd = a => ({ t: 'grubby', args: ['--args=' + a] });
const grubbyDel = a => ({ t: 'grubby', args: ['--remove-args=' + a] });
const grupo = (op, g) => ({ t: 'grupo', op, grupo: g });
const sh = script => ({ t: 'sh', script });
// Remove os remotos Flatpak do Fedora (mesmos comandos do FAP 1.6.2). Não toca no Flathub.
const FEDORA_FLATPAK = [
  'APPS=$(flatpak list --system --app --columns=application,origin | awk \'$2=="fedora" || $2=="fedora-testing" {print $1}\') || true',
  '[ -z "$APPS" ] || flatpak uninstall --system -y --delete-data $APPS',
  'for R in fedora fedora-testing; do if flatpak remotes --system --columns=name | grep -qx "$R"; then flatpak remote-delete --system --force "$R"; fi; done',
  'flatpak uninstall --system --unused -y || true'].join('\n');
// Deixa só o Flathub do SISTEMA: instala no sistema os apps do Flathub de usuário e só então remove os de usuário.
// Recebe o usuário como $1 (validado pelo FAP). Se a instalação no sistema falhar, nada é removido (set -e).
const FLATHUB_UNICO = [
  'U="$1"; H=$(getent passwd "$U" | cut -d: -f6)',
  '[ -n "$H" ] && [ -d "$H" ] || { echo "Pasta do usuário não encontrada" >&2; exit 1; }',
  'UF() { runuser -u "$U" -- env HOME="$H" XDG_DATA_HOME="$H/.local/share" XDG_CONFIG_HOME="$H/.config" flatpak "$@"; }',
  'flatpak remote-add --system --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo',
  'APPS=$(UF list --user --app --columns=application,origin 2>/dev/null | awk \'$2=="flathub" {print $1}\') || true',
  'if [ -n "$APPS" ]; then flatpak install --system -y flathub $APPS; UF uninstall --user -y $APPS; fi',
  'if UF remotes --user --columns=name 2>/dev/null | grep -qx flathub; then UF remote-delete --user --force flathub; fi',
  'UF uninstall --user --unused -y || true'].join('\n');

// ---- registro ----
function item(o) {
  const base = {
    risco: 'baixo', reinicio: false, requer: [], conflita: [], hw: null,
    detecta: null, aplicar: [], desfazer: null, perigoso: false, avisos: [],
    atomic: 'bloqueia', // em Fedora Atomic o dnf não funciona
  };
  const it = Object.assign(base, o);
  if (itens.some(x => x.id === it.id)) throw new Error('id duplicado: ' + it.id);
  nomes['pt-BR'][it.id] = { nome: o.pt, desc: o.ptd || '' };
  nomes.en[it.id] = { nome: o.en || o.pt, desc: o.end || o.ptd || '' };
  delete it.pt; delete it.en; delete it.ptd; delete it.end;
  itens.push(it);
}
// App de nome próprio: o mesmo texto nos dois idiomas.
function app(id, grupoApp, nome, cat, mec, extra) {
  item(Object.assign({ id, grupo: 'aplicativos', categoria: cat, tipo: 'app', mecanismo: mec, pt: nome }, extra));
}
const fp = (id, nome, cat, appId, o = {}) => app(id, 'aplicativos', nome, cat, 'flatpak', Object.assign({
  requer: ['flatpak-flathub'], flatpakId: appId, detecta: { tipo: 'flatpak', id: appId },
  aplicar: [fpI(appId)], desfazer: [fpR(appId)], atomic: 'permite',
}, o));
const rpm = (id, nome, cat, pacotes, o = {}) => app(id, 'aplicativos', nome, cat, 'dnf', Object.assign({
  pacotes, detecta: { tipo: 'rpm', pkg: pacotes[0] }, aplicar: [dnfI(...pacotes)], desfazer: [dnfR(...pacotes)],
}, o));
const rpmRepo = (id, nome, cat, pacote, repoArq, addStep, o = {}) => app(id, 'aplicativos', nome, cat, 'dnf', Object.assign({
  pacotes: [pacote], origem: 'repo-fabricante', detecta: { tipo: 'rpm', pkg: pacote },
  aplicar: [addStep, dnfI(pacote)], desfazer: [dnfR(pacote), remover('/etc/yum.repos.d/' + repoArq)],
}, o));

// =====================================================================
// 1) BASE E REPOSITÓRIOS
// =====================================================================
const G = 'base';
item({ id: 'rpmfusion', grupo: G, tipo: 'repo', mecanismo: 'dnf', pt: 'RPM Fusion (livre e não-livre)', en: 'RPM Fusion (free and nonfree)',
  ptd: 'Repositório com codecs, drivers e apps que o Fedora não inclui.', end: 'Repository with codecs, drivers and apps Fedora does not ship.',
  detecta: { tipo: 'rpm-todos', pkgs: ['rpmfusion-free-release', 'rpmfusion-nonfree-release'] },   // só vale como "pronto" com os DOIS (livre e não-livre): com um só, o FAP completa
  aplicar: [{ t: 'rpmfusion' }, dnfI('rpmfusion-*-appstream-data'), dnf('makecache')],
  desfazer: [dnfR('rpmfusion-free-release', 'rpmfusion-nonfree-release')], risco: 'medio',
  avisos: ['remover-arrasta-pacotes'] });
item({ id: 'flatpak-flathub', grupo: G, tipo: 'repo', mecanismo: 'flatpak', pt: 'Flatpak e Flathub', en: 'Flatpak and Flathub',
  ptd: 'Habilita a loja de apps Flathub.', end: 'Enables the Flathub app store.', atomic: 'permite',
  detecta: { tipo: 'flatpak-remote', id: 'flathub' },
  aplicar: [{ ...dnfI('flatpak'), seFalta: 'flatpak' }, { t: 'flatpak', seSemFlathub: true, args: ['remote-add', '--system', '--if-not-exists', 'flathub', 'https://dl.flathub.org/repo/flathub.flatpakrepo'] }],
  desfazer: [{ t: 'flatpak', args: ['remote-delete', '{escopo}', '--force', 'flathub'] }], avisos: ['flathub-desfazer'] });
item({ id: 'flathub-corrigir', grupo: G, tipo: 'ajuste', mecanismo: 'flatpak', pt: 'Corrigir Flathub duplicado', en: 'Fix duplicate Flathub',
  ptd: 'Mantém só o Flathub do sistema (o que o Fedora cria ao ativar os repositórios extras) e move para ele os apps do Flathub de usuário.',
  end: 'Keeps only the system-wide Flathub (the one Fedora creates when you enable third-party repositories) and moves the apps from the per-user Flathub to it.',
  requer: ['flatpak-flathub'], atomic: 'permite', avisos: ['flathub-corrigir'], detecta: { tipo: 'flathub-unico' },
  aplicar: [{ t: 'sh-usuario', script: FLATHUB_UNICO }], desfazer: null });
item({ id: 'terra-repo', grupo: G, tipo: 'repo', mecanismo: 'dnf', pt: 'Terra Repository', ptd: 'Repositório comunitário com apps extras, com prioridade abaixo do Fedora e do RPM Fusion: só vem do Terra o que não existe nos outros repositórios.',
  end: 'Community repository with extra apps (lower priority than Fedora and RPM Fusion).',
  detecta: { tipo: 'rpm', pkg: 'terra-release' }, risco: 'medio',
  aplicar: [dnf('install', '-y', '--nogpgcheck', '--repofrompath', 'terra,https://repos.fyralabs.com/terra$releasever', 'terra-release'),
            dnf('config-manager', 'setopt', 'terra.priority=150')],
  desfazer: [dnfR('terra-release'), remover('/etc/yum.repos.d/terra.repo')] });
// Subrepositórios do Terra: só depois do Terra principal, e SEMPRE com prioridade abaixo do Fedora e do RPM Fusion
// (priority maior = menos prioritário no DNF). Assim um pacote que existe em outro repositório vem de lá, e do Terra só vem o que não existe nos demais.
const TERRA_SUB = ['terra-extras', 'terra-mesa', 'terra-nvidia', 'terra-multimedia'];
item({ id: 'terra-extras', grupo: G, tipo: 'repo', mecanismo: 'dnf', pt: 'Terra Extras', ptd: 'Subrepositórios do Terra (extras, mesa, nvidia, multimedia), com prioridade abaixo do Fedora e do RPM Fusion. Exige o Terra já ativado.',
  end: 'Terra sub-repositories (extras, mesa, nvidia, multimedia), with lower priority than Fedora and RPM Fusion. Requires Terra to be enabled first.', risco: 'medio', requer: ['terra-repo'], avisos: ['terra-prioridade'],
  detecta: { tipo: 'rpm', pkg: 'terra-release-extras' },
  aplicar: [dnfI('terra-release-extras', 'terra-release-mesa', 'terra-release-nvidia', 'terra-release-multimedia'),
            sh(TERRA_SUB.map(r => `dnf config-manager setopt ${r}.priority=150`).join('\n'))],
  desfazer: [dnfR('terra-release-extras', 'terra-release-mesa', 'terra-release-nvidia', 'terra-release-multimedia'),
             remover('/etc/yum.repos.d/terra-extras.repo'), remover('/etc/yum.repos.d/terra-mesa.repo'),
             remover('/etc/yum.repos.d/terra-nvidia.repo'), remover('/etc/yum.repos.d/terra-multimedia.repo')] });
item({ id: 'remover-flatpak-fedora', grupo: G, tipo: 'ajuste', mecanismo: 'flatpak', pt: 'Remover o repositório Flatpak do Fedora', en: 'Remove the Fedora Flatpak remotes',
  ptd: 'Remove os repositórios "fedora" e "fedora-testing" e os apps Flatpak instalados por eles. O Flathub não é tocado.',
  end: 'Removes the "fedora" and "fedora-testing" remotes and the Flatpak apps installed from them. Flathub is not touched.',
  requer: ['flatpak-flathub'], atomic: 'permite', risco: 'medio', avisos: ['remover-flatpak-fedora'],
  detecta: { tipo: 'flatpak-remote-ausente', ids: ['fedora', 'fedora-testing'] },
  aplicar: [sh(FEDORA_FLATPAK)], desfazer: null });
item({ id: 'codecs-essenciais', grupo: G, tipo: 'config', mecanismo: 'dnf', pt: 'Codecs multimídia completos', en: 'Full multimedia codecs',
  ptd: 'Troca o ffmpeg-free pelo completo e instala GStreamer e OpenH264.', end: 'Swaps ffmpeg-free for the full build and installs GStreamer and OpenH264.',
  requer: ['rpmfusion'], risco: 'medio', detecta: { tipo: 'rpm', pkg: 'ffmpeg' },
  aplicar: [dnf('swap', 'ffmpeg-free', 'ffmpeg', '--allowerasing', '-y'),
            dnf('group', 'install', 'multimedia', '--allowerasing', '--setopt=install_weak_deps=False', '--exclude=PackageKit-gstreamer-plugin', '-y'),
            dnf('config-manager', 'setopt', 'fedora-cisco-openh264.enabled=1'),
            dnfI('gstreamer1-plugin-openh264', 'mozilla-openh264', 'ffmpegthumbnailer')],
  desfazer: null });
item({ id: 'extras-tainted', grupo: G, tipo: 'config', mecanismo: 'dnf', pt: 'Reprodução de DVD e pacotes tainted', en: 'DVD playback and tainted packages',
  ptd: 'libdvdcss e repositórios tainted do RPM Fusion.', end: 'libdvdcss and the RPM Fusion tainted repositories.', requer: ['rpmfusion'],
  detecta: { tipo: 'rpm', pkg: 'libdvdcss' },
  aplicar: [dnfI('rpmfusion-free-release-tainted', 'rpmfusion-nonfree-release-tainted'), dnfI('libdvdcss')],
  desfazer: null });
// Fontes Microsoft = clássicas (Arial, Times New Roman, Verdana…, pacotes ms-core do repositório Terra) + Aptos (zip oficial da Microsoft).
// Plano B das clássicas, se o Terra não tiver os pacotes: instalador mscorefonts2 (rpm sem assinatura, confirmado explicitamente).
const FONTES_CLASSICAS = [
  'PKGS=$(dnf repoquery --quiet --available --queryformat "%{name}\\n" "ms-core*" cleartype 2>/dev/null | sort -u | tr "\\n" " ")',
  'if [ -n "${PKGS// /}" ]; then echo "Fontes clássicas pelo repositório Terra: $PKGS"; dnf install -y $PKGS',
  'else echo "O repositório Terra não tem os pacotes ms-core; usando o instalador mscorefonts2 (o rpm dele não é assinado e o FAP confirma a instalação explicitamente, só para este arquivo)."',
  '  T=$(mktemp -d); trap \'rm -rf "$T"\' EXIT',
  '  curl -fL https://downloads.sourceforge.net/project/mscorefonts2/rpms/msttcore-fonts-installer-2.6-1.noarch.rpm -o "$T/f.rpm"',
  '  dnf install -y --no-gpgchecks --setopt=localpkg_gpgcheck=0 "$T/f.rpm" || rpm -Uvh --nosignature --define "_pkgverify_level digest" "$T/f.rpm"',
  '  fc-cache -f; for f in arial.ttf times.ttf verdana.ttf cour.ttf; do ls /usr/share/fonts/msttcore/ 2>/dev/null | grep -qix "$f" || { echo "As fontes não foram baixadas pelo instalador (sem internet ou SourceForge fora do ar): falta $f" >&2; exit 1; }; done',
  'fi'].join('\n');
const FONTES_APTOS = [
  'D=/usr/share/fonts/microsoft-aptos; DOC=/usr/share/doc/microsoft-aptos-fonts; Z=$(mktemp -d); trap \'rm -rf "$Z"\' EXIT',
  'curl -fL --retry 3 --connect-timeout 20 -o "$Z/aptos.zip" "APTOS_URL" || { echo "Não consegui baixar as fontes Aptos do site da Microsoft." >&2; exit 1; }',
  'unzip -tq "$Z/aptos.zip" >/dev/null || { echo "O zip das fontes Aptos veio corrompido." >&2; exit 1; }',
  'mkdir -p "$D" "$DOC"; unzip -oqj "$Z/aptos.zip" "*.ttf" "*.otf" -d "$D" 2>/dev/null || true; unzip -oqj "$Z/aptos.zip" "*.txt" "*.pdf" "*.rtf" "*.md" -d "$DOC" 2>/dev/null || true',
  'chmod 755 "$D" "$DOC"; chmod 644 "$D"/* "$DOC"/* 2>/dev/null || true; restorecon -R "$D" "$DOC" 2>/dev/null || true',
  'ls "$D" | grep -qiE "\\.(ttf|otf)$" || { echo "O zip das fontes Aptos não trouxe arquivos de fonte." >&2; exit 1; }',
  'echo "Aptos instalada em $D ($(ls "$D" | wc -l) arquivos)"'].join('\n').replace('APTOS_URL', 'https://download.microsoft.com/download/8/6/0/860a94fa-7feb-44ef-ac79-c072d9113d69/Microsoft%20Aptos%20Fonts.zip');
item({ id: 'fontes-microsoft', grupo: G, tipo: 'config', mecanismo: 'dnf', pt: 'Fontes Microsoft (clássicas e Aptos)', en: 'Microsoft fonts (classic and Aptos)',
  ptd: 'Clássicas (Arial, Times New Roman, Verdana, Courier New…) pelo repositório Terra, a Aptos (fonte atual do Microsoft 365) do site oficial da Microsoft e Carlito/Caladea, substitutas compatíveis de Calibri e Cambria.',
  end: 'Classic fonts (Arial, Times New Roman, Verdana, Courier New…) from the Terra repository, Aptos (the current Microsoft 365 font) from Microsoft\'s official site, and Carlito/Caladea, compatible substitutes for Calibri and Cambria.',
  avisos: ['download-externo', 'fontes-microsoft'], requer: ['terra-repo'],
  // As 11 famílias clássicas e a Aptos precisam existir (de qualquer origem: FAP ou instaladas por você).
  detecta: { tipo: 'fontes', familias: ['Andale Mono', 'Arial', 'Arial Black', 'Comic Sans MS', 'Courier New', 'Georgia', 'Impact', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Webdings', 'Aptos'],
    arquivos: ['andalemo.ttf', 'arial.ttf', 'ariblk.ttf', 'comic.ttf', 'cour.ttf', 'georgia.ttf', 'impact.ttf', 'times.ttf', 'trebuc.ttf', 'verdana.ttf', 'webdings.ttf', 'aptos.ttf'] },
  aplicar: [dnfI('curl', 'cabextract', 'fontconfig', 'unzip'), dnfI('google-carlito-fonts', 'google-crosextra-caladea-fonts'), sh('set -e\n' + FONTES_CLASSICAS + '\n' + FONTES_APTOS + '\nfc-cache -f; echo "Fontes Microsoft instaladas."')],
  desfazer: [sh('PKGS=$(rpm -qa --qf "%{NAME}\\n" | grep -E "^(ms-core|cleartype$)" | tr "\\n" " "); [ -z "${PKGS// /}" ] || dnf remove -y $PKGS || true; dnf remove -y msttcore-fonts-installer || true; rm -rf /usr/share/fonts/msttcore /usr/share/fonts/microsoft /usr/share/fonts/microsoft-aptos /usr/share/doc/microsoft-aptos-fonts; fc-cache -f; echo "Removidas as fontes Microsoft (clássicas e Aptos) instaladas pelo FAP. Carlito e Caladea (substitutas de Calibri e Cambria) ficam, porque o LibreOffice pode depender delas. Fontes que você instalou em outra pasta não são apagadas."')] });

// =====================================================================
// 2) HARDWARE E DRIVERS
// =====================================================================
const H = 'hardware';
item({ id: 'amd-vulkan-mesa', grupo: H, hw: 'amd', tipo: 'driver', mecanismo: 'dnf', pt: 'Vulkan e Mesa 3D (AMD)', en: 'Vulkan and Mesa 3D (AMD)',
  ptd: 'Drivers gráficos abertos, incluindo 32 bits para jogos.', end: 'Open graphics drivers, including 32-bit for games.',
  detecta: { tipo: 'rpm', pkg: 'mesa-vulkan-drivers' },
  aplicar: [dnfI('mesa-vulkan-drivers', 'mesa-vulkan-drivers.i686', 'vulkan-tools', 'vulkan-loader', 'mesa-dri-drivers', 'mesa-dri-drivers.i686')], desfazer: null });
item({ id: 'amd-vaapi', grupo: H, hw: 'amd', tipo: 'driver', mecanismo: 'dnf', pt: 'Aceleração de vídeo (AMD)', en: 'Video acceleration (AMD)',
  ptd: 'VA-API com codecs completos.', end: 'VA-API with full codecs.', requer: ['rpmfusion'],
  detecta: { tipo: 'rpm', pkg: 'mesa-va-drivers-freeworld' },
  aplicar: [dnfI('mesa-va-drivers-freeworld', 'libva-utils')], desfazer: null });
item({ id: 'amd-corectrl', grupo: H, hw: 'amd', tipo: 'app', mecanismo: 'dnf', pt: 'CoreCtrl', ptd: 'Controle de clocks, ventoinhas e energia da GPU.', end: 'GPU clocks, fans and power control.',
  detecta: { tipo: 'rpm', pkg: 'corectrl' }, aplicar: [dnfI('corectrl')], desfazer: [dnfR('corectrl')] });
item({ id: 'amd-lact', grupo: H, hw: 'amd', tipo: 'app', mecanismo: 'dnf', pt: 'LACT', ptd: 'Controle de GPU AMD (COPR ilyaz/LACT).', end: 'AMD GPU control (COPR ilyaz/LACT).', origem: 'copr',
  detecta: { tipo: 'rpm', pkg: 'lact' },
  aplicar: [dnf('copr', 'enable', '-y', 'ilyaz/LACT'), dnfI('lact'), { t: 'systemctl', args: ['enable', '--now', 'lactd'] }],
  desfazer: [{ t: 'systemctl', args: ['disable', '--now', 'lactd'] }, dnfR('lact'), dnf('copr', 'disable', '-y', 'ilyaz/LACT')] });
item({ id: 'amd-overclock', grupo: H, hw: 'amd', tipo: 'ajuste', mecanismo: 'grubby', pt: 'Liberar overclock da GPU AMD', en: 'Unlock AMD GPU overclock',
  ptd: 'Parâmetro de kernel amdgpu.ppfeaturemask.', end: 'Kernel parameter amdgpu.ppfeaturemask.', risco: 'medio', reinicio: true, atomic: 'permite',
  detecta: { tipo: 'cmdline', arg: 'amdgpu.ppfeaturemask=0xffffffff' },
  aplicar: [grubbyAdd('amdgpu.ppfeaturemask=0xffffffff')], desfazer: [grubbyDel('amdgpu.ppfeaturemask=0xffffffff')] });
item({ id: 'intel-media-driver', grupo: H, hw: 'intel', tipo: 'driver', mecanismo: 'dnf', pt: 'Driver de mídia Intel (moderno)', en: 'Intel media driver (modern)',
  ptd: 'Broadwell em diante e Arc.', end: 'Broadwell and newer, and Arc.', conflita: ['intel-media-legado'],
  detecta: { tipo: 'rpm', pkg: 'intel-media-driver' }, aplicar: [dnfI('intel-media-driver')], desfazer: null });
item({ id: 'intel-media-legado', grupo: H, hw: 'intel', tipo: 'driver', mecanismo: 'dnf', pt: 'Driver de mídia Intel (legado)', en: 'Intel media driver (legacy)',
  ptd: 'Para GPUs de 7ª geração ou anteriores.', end: 'For 7th-generation GPUs or older.', conflita: ['intel-media-driver'],
  detecta: { tipo: 'rpm', pkg: 'libva-intel-driver' }, aplicar: [dnfI('libva-intel-driver')], desfazer: null });
item({ id: 'intel-utilitarios', grupo: H, hw: 'intel', tipo: 'driver', mecanismo: 'dnf', pt: 'Utilitários de vídeo (Intel)', en: 'Video utilities (Intel)',
  detecta: { tipo: 'rpm', pkg: 'gstreamer1-vaapi' }, aplicar: [dnfI('libva-utils', 'gstreamer1-vaapi')], desfazer: null });
// Com Secure Boot ligado, o módulo precisa ser assinado: cria a chave do akmods ANTES de compilar o driver.
// (A chave ainda precisa ser cadastrada no firmware: Modo avançado → Secure Boot.)
const sbPre = [{ ...dnfI('akmods', 'kmodtool', 'mokutil', 'openssl'), seSecureBoot: true, exigeChaveSb: true }, { t: 'kmodgenca', seSecureBoot: true }];
const nvPre = [dnf('config-manager', 'setopt', 'rpmfusion-nonfree-nvidia-driver.enabled=1'),
  dnfI('kernel-devel-matched', 'kernel-headers', 'kmodtool', 'akmods')];
item({ id: 'nvidia-driver', grupo: H, hw: 'nvidia', tipo: 'driver', mecanismo: 'dnf', pt: 'Driver NVIDIA proprietário + CUDA', en: 'NVIDIA proprietary driver + CUDA',
  ptd: 'O FAP identifica a sua placa e instala o driver certo (RPM Fusion). Compila o módulo no seu computador; com Secure Boot ligado, a chave precisa estar cadastrada antes.',
  end: 'FAP identifies your card and installs the right driver (RPM Fusion). The module is built on your computer; with Secure Boot on, the key must be enrolled first.',
  requer: ['rpmfusion'], risco: 'alto', reinicio: true, reinicioAuto: 10, sequencial: 'nvidia',
  avisos: ['secureboot-akmods', 'compilacao-demorada', 'nvidia-reinicio-automatico'],
  detecta: { tipo: 'rpm-algum', pkgs: require('../lib/nvidia').PACOTES_AKMOD },
  aplicar: [...sbPre, sh(require('../lib/nvidia').scriptInstalar())],
  desfazer: [dnfR('akmod-nvidia*', 'xorg-x11-drv-nvidia*', 'libva-nvidia-driver')] });
item({ id: 'nvidia-vaapi', grupo: H, hw: 'nvidia', tipo: 'driver', mecanismo: 'dnf', pt: 'Tradutor VA-API (NVIDIA)', requer: ['nvidia-driver'], sequencial: 'nvidia',
  detecta: { tipo: 'rpm', pkg: 'libva-nvidia-driver' }, aplicar: [dnfI('libva-nvidia-driver', 'libva-utils', 'vdpauinfo', 'gstreamer1-vaapi')], desfazer: [dnfR('libva-nvidia-driver')] });
item({ id: 'nvidia-vaapi-env', grupo: H, hw: 'nvidia', tipo: 'ajuste', mecanismo: 'usuario', pt: 'Variáveis de ambiente de vídeo (NVIDIA)', en: 'Video environment variables (NVIDIA)',
  requer: ['nvidia-vaapi'], sequencial: 'nvidia', atomic: 'permite', detecta: { tipo: 'arquivo-usuario', path: '.config/environment.d/99-fap-nvidia-vaapi.conf' },
  aplicar: [{ t: 'usuario-escrever', caminho: '.config/environment.d/99-fap-nvidia-vaapi.conf', conteudo: 'NVD_BACKEND=direct\nLIBVA_DRIVER_NAME=nvidia\nMOZ_DISABLE_RDD_SANDBOX=1\n' }],
  desfazer: [{ t: 'usuario-remover', caminho: '.config/environment.d/99-fap-nvidia-vaapi.conf' }], reinicio: true });

// Secure Boot
item({ id: 'secureboot-chave', grupo: 'secureboot', tipo: 'ajuste', mecanismo: 'dnf', pt: 'Criar a chave de assinatura de módulos', en: 'Create the module signing key',
  ptd: 'Cria a chave local usada para assinar drivers compilados no seu computador (NVIDIA, r8168, wl). Depois ela precisa ser cadastrada no firmware.',
  end: 'Creates the local key used to sign drivers built on your computer (NVIDIA, r8168, wl). It must then be enrolled in the firmware.',
  detecta: { tipo: 'arquivo', path: '/etc/pki/akmods/certs/public_key.der' }, avisos: ['secureboot-akmods'],
  aplicar: [dnfI('akmods', 'kmodtool', 'mokutil', 'openssl'), { t: 'kmodgenca' }], desfazer: null });

// Dispositivos e periféricos
const D = 'hardware';
item({ id: 'firmware-wifi-bt', grupo: D, tipo: 'driver', mecanismo: 'dnf', pt: 'Firmwares de Wi-Fi, Bluetooth e placas', en: 'Wi-Fi, Bluetooth and card firmware',
  ptd: 'Subpacotes do linux-firmware. Não tem desfazer de propósito.', end: 'linux-firmware subpackages. No undo, on purpose.', reinicio: true,
  aplicar: [dnf('install', '-y', '--skip-unavailable', 'realtek-firmware', 'atheros-firmware', 'brcmfmac-firmware', 'mt7xxx-firmware', 'mediatek-firmware',
    'iwlwifi-mvm-firmware', 'iwlwifi-mld-firmware', 'iwlwifi-dvm-firmware', 'iwlbluetooth-firmware', 'nxpwireless-firmware', 'tiwilink-firmware', 'libertas-firmware')], desfazer: null });
item({ id: 'driver-r8168', grupo: D, hw: 'realtek-r8168', tipo: 'driver', mecanismo: 'dnf', pt: 'Driver Realtek r8168', requer: ['rpmfusion'], reinicio: true, avisos: ['modulo-externo'],
  detecta: { tipo: 'rpm', pkg: 'akmod-r8168' }, aplicar: [...sbPre, dnfI('akmod-r8168')], desfazer: [dnfR('akmod-r8168')] });
item({ id: 'driver-broadcom-wl', grupo: D, hw: 'broadcom-wl', tipo: 'driver', mecanismo: 'dnf', pt: 'Driver Broadcom Wi-Fi (wl)', requer: ['rpmfusion'], reinicio: true, avisos: ['modulo-externo'],
  detecta: { tipo: 'rpm', pkg: 'akmod-wl' }, aplicar: [...sbPre, dnfI('akmod-wl')], desfazer: [dnfR('akmod-wl')] });
item({ id: 'driver-openrazer', grupo: D, hw: 'razer', tipo: 'driver', mecanismo: 'dnf', pt: 'OpenRazer + Polychromatic', ptd: 'Periféricos Razer (repositório oficial do projeto).', end: 'Razer peripherals (official project repository).',
  origem: 'repo-fabricante', reinicio: true, avisos: ['modulo-externo'], detecta: { tipo: 'rpm', pkg: 'polychromatic' },
  aplicar: [dnf('config-manager', 'addrepo', '--from-repofile=https://openrazer.github.io/hardware:razer.repo'),
            dnfI('kernel-devel-matched', 'kernel-headers'), dnfI('polychromatic', 'akmod-openrazer'), grupo('add', 'plugdev')],
  desfazer: [grupo('del', 'plugdev'), dnfR('polychromatic', 'akmod-openrazer', 'openrazer-daemon'), remover('/etc/yum.repos.d/hardware:razer.repo')] });
// Notebooks ASUS ROG/TUF (projeto asus-linux.org). Pacotes do repositório Terra, que o FAP já oferece com prioridade abaixo do Fedora e do RPM Fusion.
// De propósito NÃO mexe na troca de GPU (supergfxd obsoleto, Cardwire experimental) nem em tuned/power-profiles-daemon: os guias divergem nisso.
item({ id: 'asusctl', grupo: D, hw: 'asus-rog', tipo: 'driver', mecanismo: 'dnf', pt: 'asusctl (controle do notebook ASUS ROG)', en: 'asusctl (ASUS ROG laptop control)',
  ptd: 'Perfis de energia e ventoinhas, teclado RGB e modos da GPU em notebooks ASUS ROG/TUF. Vem do repositório Terra e liga o serviço asusd.',
  end: 'Power and fan profiles, RGB keyboard and GPU modes on ASUS ROG/TUF laptops. Comes from the Terra repository and starts the asusd service.',
  origem: 'repo-fabricante', requer: ['terra-repo'], reinicio: true, avisos: ['asus-energia'], risco: 'medio',
  detecta: { tipo: 'rpm', pkg: 'asusctl' }, aplicar: [dnfI('asusctl')], desfazer: [dnfR('asusctl')] });
item({ id: 'asusctl-rog-gui', grupo: D, hw: 'asus-rog', tipo: 'app', mecanismo: 'dnf', pt: 'ROG Control Center', en: 'ROG Control Center',
  ptd: 'Interface gráfica do asusctl (perfis, ventoinhas, iluminação). Exige o asusctl.', end: 'Graphical interface for asusctl (profiles, fans, lighting). Requires asusctl.',
  origem: 'repo-fabricante', requer: ['asusctl'],
  detecta: { tipo: 'rpm', pkg: 'asusctl-rog-gui' }, aplicar: [dnfI('asusctl-rog-gui')], desfazer: [dnfR('asusctl-rog-gui')] });
// Microsoft Surface: repositório oficial do projeto linux-surface. kernel-surface TROCA o kernel padrão: só vale para Surface, pede reinício e,
// com Secure Boot ligado, o projeto exige cadastrar a chave deles (pacote surface-secureboot); o FAP não faz isso sozinho.
item({ id: 'surface-repo', grupo: D, hw: 'surface', tipo: 'repo', mecanismo: 'dnf', pt: 'Repositório linux-surface', en: 'linux-surface repository',
  ptd: 'Repositório oficial do projeto linux-surface (pkg.surfacelinux.com), com o kernel e o iptsd para Surface.', end: 'Official linux-surface project repository (pkg.surfacelinux.com), with the kernel and iptsd for Surface.',
  origem: 'repo-fabricante', risco: 'medio', detecta: { tipo: 'arquivo', path: '/etc/yum.repos.d/linux-surface.repo' },
  aplicar: [dnf('config-manager', 'addrepo', '--from-repofile=https://pkg.surfacelinux.com/fedora/linux-surface.repo')], desfazer: [remover('/etc/yum.repos.d/linux-surface.repo')] });
item({ id: 'surface-kernel', grupo: D, hw: 'surface', tipo: 'driver', mecanismo: 'dnf', pt: 'Kernel Surface + iptsd (toque e caneta)', en: 'Surface kernel + iptsd (touch and pen)',
  ptd: 'Instala o kernel-surface (drivers de energia e sensores da Microsoft) e o iptsd (tela de toque e caneta). O kernel padrão do Fedora continua instalado para você poder voltar a ele no menu de boot.',
  end: 'Installs kernel-surface (Microsoft power and sensor drivers) and iptsd (touch screen and pen). The stock Fedora kernel stays installed so you can go back to it in the boot menu.',
  origem: 'repo-fabricante', requer: ['surface-repo'], reinicio: true, risco: 'alto', avisos: ['surface-kernel'],
  detecta: { tipo: 'rpm', pkg: 'kernel-surface' }, aplicar: [{ ...dnfI('surface-secureboot'), seSecureBoot: true }, dnfI('kernel-surface', 'iptsd'), dnf('install', '-y', '--skip-unavailable', 'kernel-surface-default-watchdog')],
  desfazer: [dnfR('kernel-surface', 'iptsd', 'kernel-surface-default-watchdog')] });
// Chave do projeto linux-surface para Secure Boot (o pacote cadastra a chave no MOK; na reinicialização aparece a tela azul, senha "surface").
item({ id: 'surface-secureboot', grupo: D, hw: 'surface', tipo: 'ajuste', mecanismo: 'dnf', pt: 'Secure Boot do Surface (chave do linux-surface)', en: 'Surface Secure Boot (linux-surface key)',
  ptd: 'Instala o pacote surface-secureboot, que pede o cadastro da chave do projeto no firmware. Na reinicialização aparece a tela azul (MokManager): escolha Enroll MOK, continue e digite a senha "surface". Sem isso o kernel Surface não inicia com Secure Boot ligado. O kernel Surface já inclui este passo sozinho quando o Secure Boot está ligado.',
  end: 'Installs the surface-secureboot package, which requests enrolling the project key in firmware. On reboot the blue MokManager screen appears: choose Enroll MOK, continue and type the password "surface". Without it the Surface kernel will not boot with Secure Boot on. The Surface kernel item already includes this step by itself when Secure Boot is on.',
  origem: 'repo-fabricante', requer: ['surface-repo'], reinicio: true, risco: 'medio', avisos: ['surface-secureboot'],
  detecta: { tipo: 'rpm', pkg: 'surface-secureboot' }, aplicar: [dnfI('surface-secureboot')], desfazer: [dnfR('surface-secureboot')] });
// TUXEDO e barebones Clevo/Tongfang: repositório oficial da TUXEDO Computers. O arquivo é escrito com $releasever e skip_if_unavailable=1:
// se o repositório ainda não tiver a sua versão do Fedora, o DNF só ignora o repositório em vez de falhar nas outras operações.
item({ id: 'tuxedo-repo', grupo: D, hw: 'tuxedo', tipo: 'repo', mecanismo: 'dnf', pt: 'Repositório TUXEDO', en: 'TUXEDO repository',
  ptd: 'Repositório oficial da TUXEDO Computers (rpm.tuxedocomputers.com), com o Control Center e os drivers. Se não houver pacotes para a sua versão do Fedora, o DNF ignora o repositório.',
  end: 'Official TUXEDO Computers repository (rpm.tuxedocomputers.com) with the Control Center and drivers. If it has no packages for your Fedora version, DNF skips it.',
  origem: 'repo-fabricante', risco: 'medio', detecta: { tipo: 'arquivo', path: '/etc/yum.repos.d/tuxedo.repo' },
  aplicar: [{ t: 'escrever', caminho: '/etc/yum.repos.d/tuxedo.repo', conteudo: '[tuxedo]\nname=tuxedo\nbaseurl=https://rpm.tuxedocomputers.com/fedora/$releasever/x86_64/base\nenabled=1\ngpgcheck=1\ngpgkey=https://rpm.tuxedocomputers.com/fedora/$releasever/0x54840598.pub.asc\nskip_if_unavailable=1\n' }],
  desfazer: [remover('/etc/yum.repos.d/tuxedo.repo')] });
item({ id: 'tuxedo-control-center', grupo: D, hw: 'tuxedo', tipo: 'driver', mecanismo: 'dnf', pt: 'TUXEDO Control Center + drivers', en: 'TUXEDO Control Center + drivers',
  ptd: 'Painel para perfis de CPU, ventoinhas, brilho e limite de carga da bateria; os drivers tuxedo-drivers vêm junto.', end: 'Panel for CPU profiles, fans, brightness and battery charge limit; tuxedo-drivers comes along.',
  origem: 'repo-fabricante', requer: ['tuxedo-repo'], reinicio: true, risco: 'medio', avisos: ['modulo-externo'],
  detecta: { tipo: 'rpm', pkg: 'tuxedo-control-center' }, aplicar: [dnfI('tuxedo-control-center')], desfazer: [dnfR('tuxedo-control-center', 'tuxedo-drivers')] });
item({ id: 'driver-xpadneo', grupo: D, hw: 'xbox-wireless', tipo: 'driver', mecanismo: 'dnf', pt: 'Controle Xbox sem fio (xpadneo)', origem: 'copr', reinicio: true, avisos: ['modulo-externo'],
  detecta: { tipo: 'rpm', pkg: 'xpadneo' }, aplicar: [dnf('copr', 'enable', '-y', 'atim/xpadneo'), dnfI('xpadneo')], desfazer: [dnfR('xpadneo'), dnf('copr', 'disable', '-y', 'atim/xpadneo')] });
item({ id: 'grupo-input', grupo: D, tipo: 'ajuste', mecanismo: 'grupo', pt: 'Adicionar usuário ao grupo input', en: 'Add your user to the input group', ptd: 'Necessário para alguns controles. Vale a partir do próximo login.', end: 'Needed by some controllers. Takes effect on next login.',
  atomic: 'permite', detecta: { tipo: 'grupo', grupo: 'input' }, aplicar: [grupo('add', 'input')], desfazer: [grupo('del', 'input')] });
item({ id: 'regras-controles', grupo: D, tipo: 'ajuste', mecanismo: 'dnf', pt: 'Regras udev para controles (Steam Devices)', detecta: { tipo: 'rpm', pkg: 'steam-devices' },
  aplicar: [dnfI('steam-devices')], desfazer: [dnfR('steam-devices')] });

// =====================================================================
// 3) APLICATIVOS
// =====================================================================
const P = 'produtividade', E = 'entretenimento', GR = 'graficos', INT = 'internet', V = 'video-audio-3d', N = 'nuvem', R = 'acesso-remoto', U = 'utilitarios', C = 'compartilhamento', M = 'producao', VZ = 'virtualizacao';
fp('onlyoffice', 'OnlyOffice', P, 'org.onlyoffice.desktopeditors'); fp('obsidian', 'Obsidian', P, 'md.obsidian.Obsidian');
fp('joplin', 'Joplin', P, 'net.cozic.joplin_desktop'); fp('vscode', 'Visual Studio Code', 'desenvolvimento', 'com.visualstudio.code');
rpm('thunderbird', 'Thunderbird', P, ['thunderbird']); rpm('okular', 'Okular', P, ['okular']); rpm('kate', 'Kate', P, ['kate']); rpm('foliate', 'Foliate', P, ['foliate']);
fp('haruna', 'Haruna', E, 'org.kde.haruna'); fp('vlc', 'VLC', E, 'org.videolan.VLC'); fp('spotify', 'Spotify', E, 'com.spotify.Client');
fp('plex', 'Plex', E, 'tv.plex.PlexDesktop'); fp('stremio', 'Stremio', E, 'com.stremio.Stremio'); rpm('mpv', 'MPV', E, ['mpv']);
fp('kodi', 'Kodi', E, 'tv.kodi.Kodi');
// Serviços de streaming sem app oficial para Linux: atalho web ("webapp") no menu do desktop.
// O lançador usa um navegador baseado em Chromium em modo janela-de-aplicativo; sem ele, o Firefox. Serve KDE, GNOME, XFCE e os demais.
const LANCADOR = String.raw`#!/bin/bash
# Lançador de webapps do FAP: fap-webapp <drm:0|1> <url> <id>
DRM="$1"; URL="$2"; ID="$3"
D="$HOME/.local/share/fap-webapps/$ID"
LISTA="google-chrome-stable google-chrome microsoft-edge-stable microsoft-edge brave-browser brave vivaldi-stable vivaldi opera"
[ "$DRM" = 1 ] || LISTA="$LISTA chromium-browser chromium"
for b in $LISTA; do
  if command -v "$b" >/dev/null 2>&1; then exec "$b" --app="$URL" --user-data-dir="$D" --ozone-platform-hint=auto; fi
done
if command -v firefox >/dev/null 2>&1; then exec firefox --new-window "$URL"; fi
exec xdg-open "$URL"
`;
function webapp(id, nome, url, drm, cat = 'streaming', icone = 'applications-multimedia') {
  const arq = `/usr/share/applications/fap-webapp-${id}.desktop`, png = `/usr/share/pixmaps/fap-webapp-${id}.png`;
  if (!/^[a-z0-9-]+$/.test(id) || !/^https:\/\/[a-z0-9./?=_-]+$/i.test(url) || /[\n"\\$`]/.test(nome)) throw new Error('webapp inválido: ' + id);
  const host = url.replace(/^https:\/\//, '').split('/')[0];
  const script = [
    'install -d /usr/local/bin',
    `cat > /usr/local/bin/fap-webapp <<'FAP_LANCADOR'\n${LANCADOR}FAP_LANCADOR`,
    'chmod 755 /usr/local/bin/fap-webapp',
    // Logo oficial: o FAP não distribui logos; baixa o ícone do próprio site (apple-touch-icon) ou, se ele não existir, o favicon que o Google guarda desse mesmo site.
    `ICONE=${png}`,
    'baixar() { curl -fsSL --max-time 15 -o "$ICONE.tmp" "$1" 2>/dev/null && [ "$(head -c4 "$ICONE.tmp" | od -An -tx1 | tr -d \' \')" = 89504e47 ]; }',
    `if baixar "https://${host}/apple-touch-icon.png" || baixar "https://www.google.com/s2/favicons?domain=${host}&sz=128"; then install -D -m 644 "$ICONE.tmp" "$ICONE"; IC="$ICONE"; else IC=${icone}; fi`,
    'rm -f "$ICONE.tmp"',
    `cat > ${arq} <<FAP_ATALHO\n[Desktop Entry]\nType=Application\nName=${nome}\nComment=${nome} (atalho web criado pelo FAP)\nExec=/usr/local/bin/fap-webapp ${drm ? 1 : 0} ${url} ${id}\nIcon=$IC\nTerminal=false\nCategories=AudioVideo;Video;Network;\nFAP_ATALHO`,
    `chmod 644 ${arq}`,
    'command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database /usr/share/applications || true'].join('\n');
  item({ id, grupo: 'aplicativos', categoria: cat, tipo: 'app', mecanismo: 'webapp', pt: nome, en: nome,
    ptd: 'Atalho web no menu do desktop (' + host + '), com o logo do serviço. Não há app oficial para Linux.',
    end: 'Web shortcut in the desktop menu (' + host + '), with the service logo. There is no official Linux app.',
    detecta: { tipo: 'arquivo', path: arq }, avisos: drm ? ['webapp-drm'] : ['webapp'], atomic: 'permite',
    aplicar: [sh(script)], desfazer: [remover(arq), remover(png), sh('command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database /usr/share/applications || true')] });
}
for (const [id, nome, url, drm, ic] of [
  ['web-netflix', 'Netflix', 'https://www.netflix.com/browse', 1], ['web-disneyplus', 'Disney+', 'https://www.disneyplus.com/', 1],
  ['web-primevideo', 'Prime Video', 'https://www.primevideo.com/', 1], ['web-hbomax', 'HBO Max', 'https://www.hbomax.com/', 1],
  ['web-globoplay', 'Globoplay', 'https://globoplay.globo.com/', 1], ['web-appletv', 'Apple TV', 'https://tv.apple.com/br', 1],
  ['web-paramount', 'Paramount+', 'https://www.paramountplus.com/br/', 1], ['web-crunchyroll', 'Crunchyroll', 'https://www.crunchyroll.com/pt-br', 1],
  ['web-mubi', 'MUBI', 'https://mubi.com/pt', 1], ['web-plutotv', 'Pluto TV', 'https://pluto.tv/br', 0],
  ['web-youtube', 'YouTube', 'https://www.youtube.com/', 0], ['web-twitch', 'Twitch', 'https://www.twitch.tv/', 0],
  ['web-ytmusic', 'YouTube Music', 'https://music.youtube.com/', 0, 'multimedia-audio-player'], ['web-deezer', 'Deezer', 'https://www.deezer.com/br/', 0, 'multimedia-audio-player'],
  ['web-tidal', 'TIDAL', 'https://listen.tidal.com/', 1, 'multimedia-audio-player']]) webapp(id, nome, url, drm, 'streaming', ic || 'applications-multimedia');
fp('pinta', 'Pinta', GR, 'com.github.PintaProject.Pinta'); fp('cura', 'Cura', GR, 'com.ultimaker.cura'); fp('upscayl', 'Upscayl', GR, 'org.upscayl.Upscayl');
fp('xnviewmp', 'XnView MP', GR, 'com.xnview.XnViewMP'); fp('freecad', 'FreeCAD', GR, 'org.freecad.FreeCAD'); fp('drawy', 'Drawy', GR, 'org.kde.drawy');
rpm('krita', 'Krita', GR, ['krita']); rpm('inkscape', 'Inkscape', GR, ['inkscape']); rpm('gimp', 'GIMP', GR, ['gimp']);
rpm('darktable', 'Darktable', GR, ['darktable']); rpm('librecad', 'LibreCAD', GR, ['librecad']);
fp('zoom', 'Zoom', INT, 'us.zoom.Zoom'); fp('discord', 'Discord', INT, 'com.discordapp.Discord'); fp('telegram', 'Telegram', INT, 'org.telegram.desktop');
fp('packet', 'Packet', INT, 'io.github.nozwock.Packet'); rpm('chromium', 'Chromium', INT, ['chromium']); rpm('firefox', 'Firefox', INT, ['firefox']);
rpmRepo('opera', 'Opera', INT, 'opera-stable', 'opera.repo', sh("rpm --import https://rpm.opera.com/rpmrepo.key && printf '[opera]\\nname=Opera packages\\ntype=rpm-md\\nbaseurl=https://rpm.opera.com/rpm\\ngpgcheck=1\\ngpgkey=https://rpm.opera.com/rpmrepo.key\\nenabled=1\\n' > /etc/yum.repos.d/opera.repo"));
rpmRepo('brave', 'Brave', INT, 'brave-browser', 'brave-browser.repo', dnf('config-manager', 'addrepo', '--from-repofile=https://brave-browser-rpm-release.s3.brave.com/brave-browser.repo'));
rpmRepo('vivaldi', 'Vivaldi', INT, 'vivaldi-stable', 'vivaldi-fedora.repo', dnf('config-manager', 'addrepo', '--from-repofile=https://repo.vivaldi.com/archive/vivaldi-fedora.repo'));
rpmRepo('edge', 'Microsoft Edge', INT, 'microsoft-edge-stable', 'microsoft-edge.repo', dnf('config-manager', 'addrepo', '--from-repofile=https://packages.microsoft.com/yumrepos/edge/config.repo'));
fp('kdenlive', 'Kdenlive', V, 'org.kde.kdenlive'); fp('shotcut', 'Shotcut', V, 'org.shotcut.Shotcut');
fp('avidemux', 'Avidemux', V, 'org.avidemux.Avidemux'); fp('drift', 'Drift', V, 'org.cutwire.Drift'); fp('blender', 'Blender', V, 'org.blender.Blender');
fp('audacity', 'Audacity', V, 'org.audacityteam.Audacity'); rpm('pitivi', 'Pitivi', V, ['pitivi']); rpm('ardour', 'Ardour', V, ['ardour8']); rpm('lmms', 'LMMS', V, ['lmms']);
fp('gear-lever', 'Gear Lever', U, 'it.mijorus.gearlever');
fp('localsend', 'LocalSend', C, 'org.localsend.localsend_app'); fp('warpinator', 'Warpinator', C, 'org.x.Warpinator'); rpm('keepassxc', 'KeePassXC', U, ['keepassxc']);
item({ id: 'impressao', grupo: 'aplicativos', categoria: C, tipo: 'config', mecanismo: 'dnf', pt: 'Impressão (CUPS + Avahi)', en: 'Printing (CUPS + Avahi)', ptd: 'Impressoras locais e de rede.', end: 'Local and network printers.',
  detecta: { tipo: 'rpm', pkg: 'cups' }, aplicar: [dnfI('cups', 'avahi'), { t: 'systemctl', args: ['enable', '--now', 'cups'] }, { t: 'systemctl', args: ['enable', '--now', 'avahi-daemon'] }],
  desfazer: [{ t: 'systemctl', args: ['disable', '--now', 'cups'] }] });
item({ id: 'samba', grupo: 'aplicativos', categoria: C, tipo: 'config', mecanismo: 'dnf', pt: 'Compartilhamento de arquivos (Samba)', risco: 'medio', avisos: ['abre-rede'],
  detecta: { tipo: 'rpm', pkg: 'samba' }, aplicar: [dnfI('samba')], desfazer: [dnfR('samba')] });
fp('obs-studio', 'OBS Studio', M, 'com.obsproject.Studio'); fp('easyeffects', 'EasyEffects', M, 'com.github.wwmm.easyeffects');
item({ id: 'obs-camera-virtual', grupo: 'aplicativos', categoria: M, tipo: 'driver', mecanismo: 'dnf', pt: 'Câmera virtual do OBS', en: 'OBS virtual camera', requer: ['rpmfusion'], reinicio: true, avisos: ['modulo-externo'],
  detecta: { tipo: 'rpm', pkg: 'akmod-v4l2loopback' }, aplicar: [dnfI('akmod-v4l2loopback', 'v4l-utils')], desfazer: [dnfR('akmod-v4l2loopback')] });
item({ id: 'qemu-kvm', grupo: 'aplicativos', categoria: VZ, tipo: 'app', mecanismo: 'dnf', pt: 'QEMU/KVM + virt-manager', risco: 'medio', avisos: ['kvm-virtualbox'],
  detecta: { tipo: 'rpm', pkg: 'virt-manager' },
  aplicar: [dnfI('qemu-kvm', 'libvirt', 'virt-manager', 'virt-install', 'libvirt-daemon-config-network'), { t: 'systemctl', args: ['enable', '--now', 'libvirtd'] }, grupo('add', 'libvirt')],
  desfazer: [{ t: 'systemctl', args: ['disable', '--now', 'libvirtd'] }, dnfR('qemu-kvm', 'libvirt', 'virt-manager', 'virt-install'), grupo('del', 'libvirt')] });
item({ id: 'virtualbox', grupo: 'aplicativos', categoria: VZ, tipo: 'app', mecanismo: 'dnf', pt: 'VirtualBox', requer: ['rpmfusion'], risco: 'medio', reinicio: true, avisos: ['modulo-externo', 'kvm-virtualbox'],
  detecta: { tipo: 'rpm', pkg: 'VirtualBox' }, aplicar: [dnfI('akmod-VirtualBox', 'VirtualBox')], desfazer: [dnfR('akmod-VirtualBox', 'VirtualBox')] });

// =====================================================================
// 4) JOGOS
// =====================================================================
const J = 'jogos';
const jg = (id, nome, mec, extra) => item(Object.assign({ id, grupo: J, tipo: 'app', mecanismo: mec, pt: nome }, extra));
// Launcher oficial da Epic para Linux (Preview, AppImage). Tudo no HOME do usuário; o único passo de root é o FUSE 2 que o AppImage exige.
const EPIC_URL = 'https://launcher-public-service-prod06.ol.epicgames.com/launcher/api/installer/download/EpicGamesLauncher-x86_64.AppImage';
const EPIC_INSTALAR = [
  'U="$1"; H=$(getent passwd "$U" | cut -d: -f6)',
  '[ -n "$H" ] && [ -d "$H" ] || { echo "Pasta do usuário não encontrada" >&2; exit 1; }',
  'UF() { runuser -u "$U" -- env HOME="$H" "$@"; }',
  'D="$H/Applications"; A="$D/EpicGamesLauncher-x86_64.AppImage"; T="$A.parte"; AP="$H/.local/share/applications"; IC="$H/.local/share/icons/hicolor/256x256/apps"',
  'UF mkdir -p "$D" "$AP" "$IC"',
  'rm -f "$T"',
  'UF curl -fsSL --retry 3 --connect-timeout 20 -o "$T" "' + EPIC_URL + '"',
  // sem hash publicado pela Epic: confere ao menos tamanho e tipo de arquivo, e só então instala
  '[ "$(stat -c %s "$T")" -gt 52428800 ] || { rm -f "$T"; echo "Download incompleto (arquivo pequeno demais)" >&2; exit 1; }',
  '[ "$(head -c 4 "$T" | tail -c 3)" = "ELF" ] || { rm -f "$T"; echo "O arquivo baixado não é um AppImage" >&2; exit 1; }',
  'UF mv -f "$T" "$A"; UF chmod 755 "$A"',
  // ícone: tenta extrair do próprio AppImage (não precisa de FUSE); se falhar, usa um ícone genérico
  // (.DirIcon costuma ser um link para outro arquivo dentro do AppImage: lê o alvo e extrai esse)
  'ICON=applications-games; X=$(UF mktemp -d); R="$X/squashfs-root/.DirIcon"',
  '(cd "$X" && UF "$A" --appimage-extract .DirIcon >/dev/null 2>&1) || true',
  'if [ -L "$R" ]; then ALVO=$(readlink "$R"); case "$ALVO" in /*|*..*) ALVO="";; esac; if [ -n "$ALVO" ]; then (cd "$X" && UF "$A" --appimage-extract "$ALVO" >/dev/null 2>&1) || true; R="$X/squashfs-root/$ALVO"; fi; fi',
  'if [ -f "$R" ] && [ "$(head -c 4 "$R" 2>/dev/null | tail -c 3)" = "PNG" ]; then UF cp -L "$R" "$IC/epic-games-launcher.png" && ICON="$IC/epic-games-launcher.png"; fi',
  'rm -rf "$X"',
  'UF tee "$AP/epic-games-launcher.desktop" >/dev/null <<EOF',
  '[Desktop Entry]', 'Type=Application', 'Name=Epic Games Launcher', 'Comment=Launcher oficial da Epic Games (Preview)',
  'Exec=$A %U', 'Icon=$ICON', 'Terminal=false', 'Categories=Game;', 'EOF',
  'UF update-desktop-database "$AP" >/dev/null 2>&1 || true'].join('\n');
const EPIC_REMOVER = [
  'U="$1"; H=$(getent passwd "$U" | cut -d: -f6)',
  '[ -n "$H" ] && [ -d "$H" ] || { echo "Pasta do usuário não encontrada" >&2; exit 1; }',
  // só os 3 arquivos que o FAP criou; jogos, contas e configuração do launcher não são tocados
  'rm -f "$H/Applications/EpicGamesLauncher-x86_64.AppImage" "$H/Applications/EpicGamesLauncher-x86_64.AppImage.parte" "$H/.local/share/applications/epic-games-launcher.desktop" "$H/.local/share/icons/hicolor/256x256/apps/epic-games-launcher.png"',
  'rmdir "$H/Applications" 2>/dev/null || true',
  'runuser -u "$U" -- env HOME="$H" update-desktop-database "$H/.local/share/applications" >/dev/null 2>&1 || true'].join('\n');
jg('fuse2-libs', 'FUSE 2 (necessário para AppImages)', 'dnf', { en: 'FUSE 2 (needed for AppImages)', pacotes: ['fuse-libs'], detecta: { tipo: 'rpm', pkg: 'fuse-libs' }, aplicar: [dnfI('fuse-libs')], desfazer: null,
  ptd: 'Biblioteca que os AppImages precisam para abrir.', end: 'Library that AppImages need to start.' });
jg('epic-launcher', 'Epic Games Launcher', 'appimage', { en: 'Epic Games Launcher', requer: ['fuse2-libs'], risco: 'medio', atomic: 'permite', avisos: ['epic-launcher'],
  detecta: { tipo: 'arquivo-usuario', path: 'Applications/EpicGamesLauncher-x86_64.AppImage' },
  aplicar: [{ t: 'sh-usuario', script: EPIC_INSTALAR }], desfazer: [{ t: 'sh-usuario', script: EPIC_REMOVER }] });

// OpenShot pelo AppImage oficial (GitHub do projeto). Sempre a versão mais recente: o redirecionamento de /releases/latest revela a tag.
const OS_REPO = 'https://github.com/OpenShot/openshot-qt/releases';
const OS_INSTALAR = [
  'U="$1"; H=$(getent passwd "$U" | cut -d: -f6)',
  '[ -n "$H" ] && [ -d "$H" ] || { echo "Pasta do usuário não encontrada" >&2; exit 1; }',
  'UF() { runuser -u "$U" -- env HOME="$H" "$@"; }',
  'D="$H/Applications"; A="$D/OpenShot.AppImage"; T="$A.parte"; AP="$H/.local/share/applications"; IC="$H/.local/share/icons/hicolor/256x256/apps"',
  'UF mkdir -p "$D" "$AP" "$IC"',
  // descobre a versão atual seguindo o redirecionamento de /releases/latest (sem API, sem limite de consultas)
  'TAG=$(curl -fsSLI --retry 3 --connect-timeout 20 -o /dev/null -w "%{url_effective}" "' + OS_REPO + '/latest" | sed -n "s#.*/tag/##p")',
  'case "$TAG" in v[0-9]*) ;; *) echo "Não consegui descobrir a versão mais recente do OpenShot; usando a v4.3.0" >&2; TAG=v4.3.0;; esac',
  'URL="' + OS_REPO + '/download/$TAG/OpenShot-$TAG-x86_64.AppImage"',
  'echo "OpenShot $TAG: $URL"',
  'rm -f "$T"',
  'UF curl -fsSL --retry 3 --connect-timeout 20 -o "$T" "$URL"',
  '[ "$(stat -c %s "$T")" -gt 20971520 ] || { rm -f "$T"; echo "Download incompleto (arquivo pequeno demais)" >&2; exit 1; }',
  '[ "$(head -c 4 "$T" | tail -c 3)" = "ELF" ] || { rm -f "$T"; echo "O arquivo baixado não é um AppImage" >&2; exit 1; }',
  'UF mv -f "$T" "$A"; UF chmod 755 "$A"',
  'echo "${TAG#v}" | UF tee "$D/.OpenShot.versao" >/dev/null',
  'ICON=openshot-qt; X=$(UF mktemp -d); R="$X/squashfs-root/.DirIcon"',
  '(cd "$X" && UF "$A" --appimage-extract .DirIcon >/dev/null 2>&1) || true',
  'if [ -L "$R" ]; then ALVO=$(readlink "$R"); case "$ALVO" in /*|*..*) ALVO="";; esac; if [ -n "$ALVO" ]; then (cd "$X" && UF "$A" --appimage-extract "$ALVO" >/dev/null 2>&1) || true; R="$X/squashfs-root/$ALVO"; fi; fi',
  'if [ -f "$R" ] && [ "$(head -c 4 "$R" 2>/dev/null | tail -c 3)" = "PNG" ]; then UF cp -L "$R" "$IC/openshot-fap.png" && ICON="$IC/openshot-fap.png"; fi',
  'rm -rf "$X"',
  'UF tee "$AP/openshot-fap.desktop" >/dev/null <<EOF',
  '[Desktop Entry]', 'Type=Application', 'Name=OpenShot Video Editor', 'GenericName=Editor de vídeo', 'Comment=Editor de vídeo (AppImage oficial)',
  'Exec=$A %F', 'Icon=$ICON', 'Terminal=false', 'Categories=AudioVideo;Video;AudioVideoEditing;', 'MimeType=application/vnd.openshot-qt-project;', 'EOF',
  'UF update-desktop-database "$AP" >/dev/null 2>&1 || true',
  'UF gtk-update-icon-cache -q -t "$H/.local/share/icons/hicolor" >/dev/null 2>&1 || true'].join('\n');
const OS_REMOVER = [
  'U="$1"; H=$(getent passwd "$U" | cut -d: -f6)',
  '[ -n "$H" ] && [ -d "$H" ] || { echo "Pasta do usuário não encontrada" >&2; exit 1; }',
  // fecha o OpenShot se estiver aberto (o AppImage roda montado em /tmp/.mount_OpenSh...). Os colchetes impedem que o padrão case com o texto deste próprio script.
  `pkill -u "$U" -f '[/]tmp/[.]mount_OpenSh' 2>/dev/null || true`,
  // o AppImage, o atalho e o ícone do FAP, os atalhos que integradores de AppImage possam ter criado e os dados do próprio OpenShot (~/.openshot_qt: configuração, cache, miniaturas, logs, backups automáticos). Projetos e vídeos que você salvou em outras pastas NÃO são apagados.
  'rm -f "$H/Applications/OpenShot.AppImage" "$H/Applications/OpenShot.AppImage.parte" "$H/Applications/.OpenShot.versao" "$H/.local/share/applications/openshot-fap.desktop" "$H/.local/share/icons/hicolor/256x256/apps/openshot-fap.png"',
  'rm -f "$H"/.local/share/applications/appimagekit*[Oo]pen[Ss]hot*.desktop "$H"/.local/share/icons/hicolor/*/apps/appimagekit*[Oo]pen[Ss]hot*.png 2>/dev/null || true',
  'rm -rf "$H/.openshot_qt"',
  'rmdir "$H/Applications" 2>/dev/null || true',
  'runuser -u "$U" -- env HOME="$H" update-desktop-database "$H/.local/share/applications" >/dev/null 2>&1 || true',
  'echo "OpenShot removido (programa, atalho, ícone e ~/.openshot_qt). Seus projetos e vídeos em outras pastas não foram tocados."'].join('\n');
app('openshot', 'aplicativos', 'OpenShot (AppImage oficial)', V, 'appimage', { en: 'OpenShot (official AppImage)', requer: ['fuse2-libs'], risco: 'baixo', atomic: 'permite',
  detecta: { tipo: 'arquivo-usuario', path: 'Applications/OpenShot.AppImage' },
  aplicar: [{ t: 'sh-usuario', script: OS_INSTALAR }], desfazer: [{ t: 'sh-usuario', script: OS_REMOVER }] });

jg('steam', 'Steam', 'dnf', { requer: ['rpmfusion'], detecta: { tipo: 'rpm', pkg: 'steam' }, aplicar: [dnfI('steam')], desfazer: [dnfR('steam')] });
const SISTEMA_EMU = { retroarch: 'multi', dolphin: 'gcwii', pcsx2: 'ps2', rpcs3: 'ps3', duckstation: 'ps1' };
for (const [id, n, a] of [['heroic', 'Heroic Games Launcher', 'com.heroicgameslauncher.hgl'], ['lutris', 'Lutris', 'net.lutris.Lutris'],
  ['bottles', 'Bottles', 'com.usebottles.bottles'], ['protonup-qt', 'ProtonUp-Qt', 'net.davidotek.pupgui2'], ['retroarch', 'RetroArch', 'org.libretro.RetroArch'],
  ['dolphin', 'Dolphin', 'org.DolphinEmu.dolphin-emu'], ['pcsx2', 'PCSX2', 'net.pcsx2.PCSX2'], ['rpcs3', 'RPCS3', 'net.rpcs3.RPCS3'], ['duckstation', 'DuckStation', 'org.duckstation.DuckStation']])
  jg(id, n, 'flatpak', { sistema: SISTEMA_EMU[id], requer: ['flatpak-flathub'], flatpakId: a, atomic: 'permite', detecta: { tipo: 'flatpak', id: a, escopo: 'user' }, aplicar: [fpI(a)], desfazer: [fpR(a)] });
for (const [id, n, pk] of [['wine', 'Wine', ['wine']], ['winetricks', 'Winetricks', ['winetricks']], ['gamemode', 'GameMode', ['gamemode']], ['mangohud', 'MangoHud', ['mangohud']],
  ['goverlay', 'Goverlay', ['goverlay']], ['gamescope', 'Gamescope', ['gamescope']], ['vkbasalt', 'vkBasalt', ['vkBasalt']], ['jstest-gtk', 'Preferências de joysticks', ['jstest-gtk']]])
  jg(id, n, 'dnf', { ...(id === 'jstest-gtk' ? { en: 'Joystick settings' } : {}), pacotes: pk, detecta: { tipo: 'rpm', pkg: pk[0] }, aplicar: [dnfI(...pk)], desfazer: [dnfR(...pk)] });

// ---- Emuladores de Nintendo Switch em AppImage (só o emulador: o FAP não baixa chaves, firmware, BIOS nem jogos) ----
// Tudo no HOME do usuário (~/Applications), como o OpenShot. Desfazer remove TUDO: programa, atalho, ícone e as pastas de dados do emulador
// (configurações, saves, chaves, shaders, caches). Jogos e arquivos que você guardou em outras pastas não são tocados.
function emuInstalar({ nome, arq, mount, categoria, comentario, descobrir }) {
  return [
    'U="$1"; H=$(getent passwd "$U" | cut -d: -f6)',
    '[ -n "$H" ] && [ -d "$H" ] || { echo "Pasta do usuário não encontrada" >&2; exit 1; }',
    'UF() { runuser -u "$U" -- env HOME="$H" "$@"; }',
    'D="$H/Applications"; A="$D/' + arq + '.AppImage"; T="$A.parte"; AP="$H/.local/share/applications"; IC="$H/.local/share/icons/hicolor/256x256/apps"',
    'UF mkdir -p "$D" "$AP" "$IC"',
    'case "$(uname -m)" in x86_64) ARQ=x86_64;; aarch64) ARQ=aarch64;; *) echo "Arquitetura não suportada: $(uname -m)" >&2; exit 1;; esac',
    'URL2=""',
    ...descobrir,
    'echo "' + nome + ' ${VER:+($VER)}"',
    'URL2=${URL2:-}',
    'OK=0; for L in $URL $URL2; do rm -f "$T"; echo "Baixando: $L"; if UF curl -fsSL --retry 3 --connect-timeout 20 -o "$T" "$L" && [ "$(stat -c %s "$T")" -gt 5242880 ] && [ "$(head -c 4 "$T" | tail -c 3)" = "ELF" ]; then OK=1; break; fi; done',
    '[ "$OK" = 1 ] || { rm -f "$T"; echo "Não foi possível baixar a versão mais recente automaticamente. Baixe o AppImage à mão na página de releases: $PAGINA" >&2; echo "FAP-DOWNLOAD-MANUAL $PAGINA" >&2; exit 1; }',
    'UF mv -f "$T" "$A"; UF chmod 755 "$A"',
    'echo "${VER:-?}" | UF tee "$D/.' + arq + '.versao" >/dev/null',
    'ICON=applications-games; X=$(UF mktemp -d); R="$X/squashfs-root/.DirIcon"',
    '(cd "$X" && UF "$A" --appimage-extract .DirIcon >/dev/null 2>&1) || true',
    'if [ -L "$R" ]; then ALVO=$(readlink "$R"); case "$ALVO" in /*|*..*) ALVO="";; esac; if [ -n "$ALVO" ]; then (cd "$X" && UF "$A" --appimage-extract "$ALVO" >/dev/null 2>&1) || true; R="$X/squashfs-root/$ALVO"; fi; fi',
    'if [ -f "$R" ] && [ "$(head -c 4 "$R" 2>/dev/null | tail -c 3)" = "PNG" ]; then UF cp -L "$R" "$IC/' + arq + '-fap.png" && ICON="$IC/' + arq + '-fap.png"; fi',
    'rm -rf "$X"',
    'UF tee "$AP/' + arq + '-fap.desktop" >/dev/null <<EOF',
    '[Desktop Entry]', 'Type=Application', 'Name=' + nome, 'Comment=' + comentario, 'Exec=$A %f', 'Icon=$ICON', 'Terminal=false', 'Categories=' + categoria, 'EOF',
    'UF update-desktop-database "$AP" >/dev/null 2>&1 || true',
    'UF gtk-update-icon-cache -q -t "$H/.local/share/icons/hicolor" >/dev/null 2>&1 || true',
    'echo "Só o emulador foi instalado. Firmware, chaves e jogos você precisa ter por conta própria, de cópias que você mesmo fez."'].join('\n');
}
function emuRemover({ nome, arq, mount, dados }) {
  return [
    'U="$1"; H=$(getent passwd "$U" | cut -d: -f6)',
    '[ -n "$H" ] && [ -d "$H" ] || { echo "Pasta do usuário não encontrada" >&2; exit 1; }',
    `pkill -u "$U" -f '[/]tmp/[.]mount_${mount}' 2>/dev/null || true`,
    'rm -f "$H/Applications/' + arq + '.AppImage" "$H/Applications/' + arq + '.AppImage.parte" "$H/Applications/.' + arq + '.versao" "$H/.local/share/applications/' + arq + '-fap.desktop" "$H/.local/share/icons/hicolor/256x256/apps/' + arq + '-fap.png"',
    'rm -f "$H"/.local/share/applications/appimagekit*' + arq + '*.desktop 2>/dev/null || true',
    ...dados.map(d => 'rm -rf "$H/' + d + '"'),
    'rmdir "$H/Applications" 2>/dev/null || true',
    'runuser -u "$U" -- env HOME="$H" update-desktop-database "$H/.local/share/applications" >/dev/null 2>&1 || true',
    'echo "' + nome + ' removido por completo (programa, atalho, ícone, configurações, saves, chaves e caches). Jogos e arquivos em outras pastas não foram tocados."'].join('\n');
}
const SWITCH_CAT = 'Game;Emulator;';
const EMUS = {
  lichii: { nome: 'Lichii', arq: 'Lichii', mount: 'Lichii', dados: ['.config/lichii', '.config/Lichii', '.local/share/lichii', '.local/share/Lichii', '.cache/lichii', '.cache/Lichii'], comentario: 'Emulador de Nintendo Switch 2 (muito experimental)', categoria: SWITCH_CAT,
    descobrir: ['PAGINA=https://github.com/zortos293/Lichii/releases', 'case "{{lichiiBuild}}" in pgo) SUF=-pgo;; *) SUF="";; esac',
      'URL="$PAGINA/latest/download/lichii-linux-$ARQ$SUF.AppImage"; VER=$(curl -fsSLI --retry 3 --connect-timeout 20 -o /dev/null -w "%{url_effective}" "$PAGINA/latest" | sed -n "s#.*/tag/##p")'] },
  ryubing: { nome: 'Ryubing', arq: 'RyubingCanary', mount: 'Ryubin', dados: ['.config/Ryujinx', '.config/Ryubing', '.local/share/Ryujinx', '.local/share/Ryubing', '.cache/Ryujinx', '.cache/Ryubing'], comentario: 'Emulador de Nintendo Switch (Ryujinx, edição Canary)', categoria: SWITCH_CAT,
    descobrir: ['PAGINA=https://git.ryujinx.app/Ryubing/Canary/releases', 'case "$ARQ" in x86_64) AR=x64;; *) AR=arm64;; esac',
      // a versão mais nova vem da API do Forgejo; se ela falhar, da página de releases. Sem versão: aviso para baixar à mão (nada de versão antiga em silêncio)
      'JSON=$(curl -fsSL --retry 2 --connect-timeout 20 "https://git.ryujinx.app/api/v1/repos/Ryubing/Canary/releases?limit=1" 2>/dev/null || true)',
      'URL=$(printf "%s" "$JSON" | grep -o "https://[^\\"]*canary-[^\\"/]*-$AR\\.AppImage" | head -1); URL2=""; VER=""',
      'if [ -n "$URL" ]; then VER=$(printf "%s" "$URL" | sed -n "s#.*/download/\\([^/]*\\)/.*#\\1#p"); else',
      '  VER=$(printf "%s" "$JSON" | grep -oE "\\"tag_name\\" *: *\\"[^\\"]+\\"" | head -1 | cut -d\\" -f4)',
      '  [ -n "$VER" ] || VER=$(curl -fsSL --connect-timeout 20 "$PAGINA" 2>/dev/null | grep -o "/releases/tag/[0-9][0-9A-Za-z._-]*" | head -1 | sed "s#.*/tag/##")',
      '  [ -n "$VER" ] && URL="$PAGINA/download/$VER/ryujinx-canary-$VER-$AR.AppImage"',
      'fi',
      '[ -n "$URL" ] || { echo "Não consegui descobrir a versão mais recente do Ryubing." >&2; echo "FAP-DOWNLOAD-MANUAL $PAGINA" >&2; exit 1; }'] },
  eden: { nome: 'Eden', arq: 'Eden', mount: 'Eden', dados: ['.config/eden', '.local/share/eden', '.cache/eden'], comentario: 'Emulador de Nintendo Switch (Eden, compilação nightly)', categoria: SWITCH_CAT,
    descobrir: ['PAGINA=https://git.eden-emu.dev/eden-ci/nightly/releases', 'V={{edenBuild}}; CPU=${V%-*}; case "${V##*-}" in pgo) CC=clang-pgo;; *) CC=gcc-standard;; esac',
      'case "$ARQ" in aarch64) CPU=aarch64;; esac',
      // 1) a API do Forgejo dá a tag mais nova; 2) se falhar, a página de releases; os arquivos ficam em nightly.eden-emu.dev/<tag>/ (e, de reserva, no download do Forgejo)
      'JSON=$(curl -fsSL --retry 2 --connect-timeout 20 "https://git.eden-emu.dev/api/v1/repos/eden-ci/nightly/releases?limit=1" 2>/dev/null || true)',
      'VER=$(printf "%s" "$JSON" | grep -oE "\\"tag_name\\" *: *\\"[^\\"]+\\"" | head -1 | cut -d\\" -f4)',
      '[ -n "$VER" ] || VER=$(curl -fsSL --connect-timeout 20 "$PAGINA" 2>/dev/null | grep -oE "/releases/tag/v[0-9]+\\.[0-9a-f]+" | head -1 | sed "s#.*/tag/##")',
      '[ -n "$VER" ] || { echo "Não consegui descobrir o nightly mais recente do Eden." >&2; echo "FAP-DOWNLOAD-MANUAL $PAGINA" >&2; exit 1; }',
      'ARQUIVO="Eden-Linux-${VER#*.}-$CPU-$CC.AppImage"; URL="https://nightly.eden-emu.dev/$VER/$ARQUIVO"; URL2="$PAGINA/download/$VER/$ARQUIVO"'] },
};
const emuItem = (id, e, pt, en, extra) => jg(id, pt, 'appimage', Object.assign({ en, requer: ['fuse2-libs'], risco: 'baixo', atomic: 'permite', avisos: ['emulador'],
  detecta: { tipo: 'arquivo-usuario', path: 'Applications/' + e.arq + '.AppImage' },
  aplicar: [{ t: 'sh-usuario', script: emuInstalar(e) }], desfazer: [{ t: 'sh-usuario', script: emuRemover(e) }] }, extra));
emuItem('lichii', EMUS.lichii, 'Lichii', 'Lichii', { sistema: 'switch2', parametros: ['lichiiBuild'], opcoes: { param: 'lichiiBuild', padrao: 'standard', valores: ['standard', 'pgo'] } });
emuItem('ryubing-canary', EMUS.ryubing, 'Ryubing', 'Ryubing', { sistema: 'switch1', ptd: 'Edição Canary do Ryubing (continuação do Ryujinx).', end: 'Canary edition of Ryubing (the Ryujinx continuation).' });
emuItem('eden', EMUS.eden, 'Eden', 'Eden', { sistema: 'switch1', ptd: 'Compilação nightly (sempre a mais recente).', end: 'Nightly build (always the latest).', parametros: ['edenBuild'],
  opcoes: { param: 'edenBuild', padrao: 'amd64-pgo', valores: ['amd64-pgo', 'amd64-standard', 'legacy-pgo', 'legacy-standard', 'steamdeck-pgo', 'steamdeck-standard', 'rog-ally-pgo', 'rog-ally-standard'] } });

item({ id: 'ntsync', grupo: J, tipo: 'ajuste', mecanismo: 'dnf', pt: 'NTSYNC (sincronização rápida para Wine/Proton)', en: 'NTSYNC (fast sync for Wine/Proton)',
  ptd: 'Exige kernel 6.14 ou mais novo. O pacote é mantido ao desfazer.', end: 'Needs kernel 6.14 or newer. The package is kept on undo.', reinicio: false,
  detecta: { tipo: 'modulo', nome: 'ntsync' },
  aplicar: [remover('/etc/modules-load.d/ntsync.conf'), sh('modprobe -n ntsync'), dnfI('ntsync-autoload'), sh('modprobe ntsync')],
  desfazer: [sh('modprobe -r ntsync || echo "módulo em uso; será descarregado no próximo reinício"'), sh('rm -f /etc/modules-load.d/ntsync.conf && ln -sf /dev/null /etc/modules-load.d/ntsync.conf')] });

// Desenvolvimento
item({ id: 'dev-ferramentas', grupo: 'aplicativos', categoria: 'desenvolvimento', tipo: 'app', mecanismo: 'dnf', pt: 'Ferramentas de compilação (gcc, make…)', en: 'Build tools (gcc, make…)',
  ptd: 'Grupo "development-tools" do Fedora.', end: 'Fedora "development-tools" group.', detecta: { tipo: 'rpm', pkg: 'gcc' },
  aplicar: [dnf('group', 'install', '-y', 'development-tools')], desfazer: null });
rpm('git', 'Git', 'desenvolvimento', ['git']);
rpm('podman', 'Podman', 'desenvolvimento', ['podman']);
rpm('distrobox', 'Distrobox', 'desenvolvimento', ['distrobox']);
rpm('nodejs', 'Node.js', 'desenvolvimento', ['nodejs', 'npm']);
rpm('python3-pip', 'Python (pip)', 'desenvolvimento', ['python3-pip']);

// =====================================================================
// 5) AJUSTES E MANUTENÇÃO
// =====================================================================
const A = 'ajustes';
const aj = (id, pt, arq, linhas, o = {}) => item(Object.assign({ id, grupo: A, tipo: 'ajuste', mecanismo: 'sysctl', pt, atomic: 'permite',
  detecta: { tipo: 'arquivo', path: '/etc/sysctl.d/' + arq },
  aplicar: [escrever('/etc/sysctl.d/' + arq, linhas.join('\n') + '\n'), sysctl],
  desfazer: [remover('/etc/sysctl.d/' + arq), sysctl] }, o));
aj('mais-memoria-virtual', 'Mais memória virtual para jogos', '99-fap-vm-max-map-count.conf', ['vm.max_map_count=2147483642'],
  { en: 'More virtual memory for games', ptd: 'Evita travamentos em jogos que mapeiam muita memória.', end: 'Prevents crashes in games that map a lot of memory.' });
aj('tcp-bbr', 'Rede mais rápida (TCP BBR)', '99-fap-tcp-bbr.conf', ['net.core.default_qdisc=fq', 'net.ipv4.tcp_congestion_control=bbr'], { en: 'Faster network (TCP BBR)' });
item({ id: 'zram-zstd', grupo: A, tipo: 'ajuste', mecanismo: 'sysctl', pt: 'ZRAM com zstd e ajustes de memória', en: 'ZRAM with zstd and memory tuning',
  ptd: 'Compressão zstd no swap em RAM (zram), com tamanho e swappiness escolhidos pela sua quantidade de memória. Entra em vigor após reiniciar; desfazer só apaga os arquivos do FAP.',
  end: 'zstd compression for swap-in-RAM (zram), with size and swappiness picked from your amount of memory. Takes effect after a restart; undo only deletes FAP\'s own files.',
  reinicio: true, atomic: 'bloqueia', detecta: { tipo: 'arquivo', path: '/etc/systemd/zram-generator.conf.d/99-fap-zram.conf' },
  aplicar: [dnfI('zram-generator'), { t: 'zram-conf' }, { t: 'zram-sysctl' }, sysctl],
  desfazer: [remover('/etc/systemd/zram-generator.conf.d/99-fap-zram.conf'), remover('/etc/sysctl.d/99-fap-zram.conf'), sysctl] });
item({ id: 'audio-tempo-real', grupo: A, tipo: 'ajuste', mecanismo: 'dnf', pt: 'Prioridade de tempo real para áudio', en: 'Real-time priority for audio', reinicio: true,
  detecta: { tipo: 'grupo', grupo: 'realtime' }, aplicar: [dnfI('realtime-setup'), grupo('add', 'realtime')], desfazer: [grupo('del', 'realtime'), dnfR('realtime-setup')] });
item({ id: 'dnf-velocidade', grupo: A, tipo: 'ajuste', mecanismo: 'dnf', pt: 'Downloads mais rápidos no DNF', en: 'Faster DNF downloads', parametros: ['conexoes'],
  aplicar: [dnf('config-manager', 'setopt', 'max_parallel_downloads={{conexoes}}'), dnf('config-manager', 'setopt', 'fastestmirror=True')], desfazer: null });
item({ id: 'idioma-ptbr', grupo: A, tipo: 'ajuste', mecanismo: 'dnf', pt: 'Idioma e corretor em português do Brasil', en: 'Brazilian Portuguese language and spellcheck',
  detecta: { tipo: 'rpm', pkg: 'langpacks-pt_BR' }, aplicar: [dnfI('langpacks-pt_BR', 'hunspell-br'), { t: 'localectl', args: ['set-locale', 'LANG=pt_BR.UTF-8'] }], desfazer: null, reinicio: true });
item({ id: 'relogio-dual-boot', grupo: A, tipo: 'ajuste', mecanismo: 'timedatectl', detecta: { tipo: 'arquivo-contem', path: '/etc/adjtime', regex: '^LOCAL$' }, pt: 'Relógio correto em dual-boot com Windows', en: 'Correct clock when dual-booting Windows', atomic: 'permite',
  aplicar: [{ t: 'timedatectl', args: ['set-local-rtc', '1', '--adjust-system-clock'] }], desfazer: [{ t: 'timedatectl', args: ['set-local-rtc', '0', '--adjust-system-clock'] }] });
// ---- Frequência dos avisos de atualização (todos os ambientes gráficos) ----
// KDE: usa a chave do próprio Discover (PlasmaDiscoverUpdates / Global / RequiredNotificationInterval, em segundos).
// GNOME e demais: não existe intervalo configurável; o FAP usa um aviso próprio (timer de usuário + notify-send) e, no GNOME,
// silencia o aviso do Programas para não avisar em dobro. Nada instala atualização sozinho.
const AV_CAB = [
  'U="$1"; H=$(getent passwd "$U" | cut -d: -f6); ID=$(id -u "$U")',
  '[ -n "$H" ] && [ -d "$H" ] || { echo "Pasta do usuário não encontrada" >&2; exit 1; }',
  'UF() { runuser -u "$U" -- env HOME="$H" XDG_RUNTIME_DIR="/run/user/$ID" DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$ID/bus" "$@"; }',
  'KDE=0; rpm -q plasma-discover-notifier >/dev/null 2>&1 && KDE=1',
  'GNOME=0; rpm -q gnome-software >/dev/null 2>&1 && GNOME=1',
  'DR=0; rpm -q dnfdragora-updater >/dev/null 2>&1 && DR=1',
  'CH="$H/.config/fap"; BIN="$H/.local/bin/fap-avisar-atualizacoes"; SD="$H/.config/systemd/user"; DADOS="$H/.local/share/fap"'];
const AV_REMOVER = [
  'UF systemctl --user disable --now fap-avisar-atualizacoes.timer >/dev/null 2>&1 || true',
  'rm -f "$SD/fap-avisar-atualizacoes.timer" "$SD/fap-avisar-atualizacoes.service" "$BIN" "$CH/intervalo-atualizacoes" "$DADOS/ultimo-aviso-atualizacoes" "$DADOS"/atualizacoes-*d "$DADOS/atualizacoes-intervalo"',
  'UF systemctl --user daemon-reload >/dev/null 2>&1 || true',
  // dnfdragora (XFCE, Cinnamon, MATE...): devolve o arquivo do usuário como estava (ou apaga o que o FAP criou)
  'YF="$H/.config/dnfdragora.yaml"',
  'if [ -f "$DADOS/dnfdragora.yaml.fap-bak" ]; then UF cp "$DADOS/dnfdragora.yaml.fap-bak" "$YF"; rm -f "$DADOS/dnfdragora.yaml.fap-bak"; elif [ -f "$DADOS/dnfdragora-criado" ]; then rm -f "$YF" "$DADOS/dnfdragora-criado"; fi',
  // volta ao padrão do KDE (apaga só a chave que o FAP escreveu) e do GNOME (reset da chave que o FAP mudou)
  'if command -v kwriteconfig6 >/dev/null 2>&1; then UF kwriteconfig6 --file PlasmaDiscoverUpdates --group Global --key RequiredNotificationInterval --delete || true; fi',
  'if command -v gsettings >/dev/null 2>&1 && UF gsettings list-keys org.gnome.software 2>/dev/null | grep -qx download-updates-notify; then UF gsettings reset org.gnome.software download-updates-notify || true; fi'];
const AV_DESKTOPS = 'org.kde.discover.notifier.desktop gnome-software-service.desktop org.mageia.dnfdragora-updater.desktop pk-update-icon.desktop';
const AV_VERIFICADOR = fs.readFileSync(path.join(__dirname, 'avisos', 'verificador.sh'), 'utf8').replace(/\n$/, '');
const avAplicar = [...AV_CAB,
  'DIAS_IN="{{avisoDias}}"',
  'case "$DIAS_IN" in ""|*[!0-9,]*) echo "Dias inválidos" >&2; exit 1 ;; esac',
  'DIAS=""; for d in 5 10 15 20 25; do case ",$DIAS_IN," in *",$d,"*) DIAS="$DIAS${DIAS:+,}$d" ;; esac; done',
  '[ -n "$DIAS" ] || { echo "Nenhum dia válido" >&2; exit 1; }',
  'NBIN="$H/.local/bin/fap-notificadores-atualizacao"; AUT="$H/.config/autostart"',
  'UF mkdir -p "$CH" "$DADOS" "$SD" "$AUT" "$H/.local/bin"',
  // limpa o que versões anteriores deste item (intervalo em dias) deixaram
  ...AV_REMOVER,
  'echo "$DIAS" | UF tee "$CH/dias-atualizacoes" >/dev/null',
  'UF tee "$NBIN" >/dev/null <<\'EOF\'',
  AV_VERIFICADOR,
  'EOF',
  'UF chmod 755 "$NBIN"',
  'UF tee "$SD/fap-notificadores-atualizacao.service" >/dev/null <<\'EOF\'',
  '[Unit]', 'Description=FAP: notificador de atualizações só nos dias escolhidos', '[Service]', 'Type=oneshot', 'ExecStart=%h/.local/bin/fap-notificadores-atualizacao', 'EOF',
  'UF tee "$SD/fap-notificadores-atualizacao.timer" >/dev/null <<\'EOF\'',
  '[Unit]', 'Description=FAP: confere se hoje é um dia de aviso de atualizações', '[Timer]', 'OnStartupSec=30s', 'OnCalendar=*-*-* *:05:00', 'Persistent=true', '[Install]', 'WantedBy=timers.target', 'EOF',
  // desliga o início automático do notificador nativo (arquivo do usuário com Hidden=true, padrão XDG); só quem o FAP criou é removido depois
  'for f in ' + AV_DESKTOPS + '; do',
  '  [ -f "/etc/xdg/autostart/$f" ] || continue',
  '  if [ -f "$AUT/$f" ] && ! grep -q "^# FAP-gerenciado" "$AUT/$f"; then echo "Aviso: $f já existe em ~/.config/autostart (feito por você); mantido como está"; continue; fi',
  '  UF tee "$AUT/$f" >/dev/null <<EOF',
  '# FAP-gerenciado: o Desfazer do FAP apaga este arquivo',
  '[Desktop Entry]', 'Type=Application', 'Name=FAP: notificador desligado fora dos dias escolhidos', 'Hidden=true', 'EOF',
  'done',
  'UF systemctl --user daemon-reload',
  'UF systemctl --user enable --now fap-notificadores-atualizacao.timer',
  'UF "$NBIN" || true',
  'echo "Avisos de atualização só nos dias: $DIAS. O ícone é o do próprio desktop. Atualizar à mão continua livre."'].join('\n');
const avDesfazer = [...AV_CAB,
  'UF systemctl --user disable --now fap-notificadores-atualizacao.timer >/dev/null 2>&1 || true',
  'AUT="$H/.config/autostart"',
  'for f in ' + AV_DESKTOPS + '; do',
  '  UF systemctl --user stop "fap-notificador-${f%.desktop}.service" >/dev/null 2>&1 || true',
  '  if [ -f "$AUT/$f" ] && grep -q "^# FAP-gerenciado" "$AUT/$f"; then rm -f "$AUT/$f"; fi',
  'done',
  'rm -f "$SD/fap-notificadores-atualizacao.timer" "$SD/fap-notificadores-atualizacao.service" "$H/.local/bin/fap-notificadores-atualizacao" "$CH/dias-atualizacoes" "$DADOS/ultimo-gatilho"',
  ...AV_REMOVER,
  'echo "Padrão do Fedora restaurado: o notificador do seu desktop volta a iniciar no próximo login."'].join('\n');
item({ id: 'avisos-atualizacao', grupo: A, tipo: 'ajuste', mecanismo: 'sh', pt: 'Avisar de atualizações só em dias escolhidos do mês', en: 'Notify about updates only on chosen days of the month', atomic: 'bloqueia', avisos: ['atualizacoes-aviso'], parametros: ['avisoDias'],
  ptd: 'Você marca os dias do mês (5, 10, 15, 20, 25). Nesses dias o notificador do seu próprio desktop (Discover no KDE, Programas no GNOME, dnfdragora no XFCE/Cinnamon/MATE/LXQt) roda e mostra o ícone padrão, cobrindo pacotes, Flatpaks e firmware. Nos outros dias ele fica desligado. Não instala nada sozinho e você pode atualizar quando quiser. Desfazer devolve o padrão do Fedora.',
  end: 'You tick the days of the month (5, 10, 15, 20, 25). On those days your own desktop\'s update notifier (Discover on KDE, Software on GNOME, dnfdragora on XFCE/Cinnamon/MATE/LXQt) runs and shows its normal icon, covering packages, Flatpaks and firmware. On the other days it stays off. Nothing is installed by itself and you can update whenever you like. Undo restores the Fedora default.',
  detecta: { tipo: 'arquivo-usuario', path: '.config/fap/dias-atualizacoes' },
  aplicar: [dnfI('libnotify'), { t: 'sh-usuario', script: avAplicar }], desfazer: [{ t: 'sh-usuario', script: avDesfazer }] });
item({ id: 'limpeza-sistema', grupo: A, tipo: 'manutencao', mecanismo: 'dnf', pt: 'Limpar cache e pacotes órfãos', en: 'Clean cache and orphan packages', risco: 'medio', avisos: ['remove-pacotes'],
  aplicar: [dnf('clean', 'all'), dnf('autoremove', '-y')], desfazer: null });
item({ id: 'remover-kernel', grupo: A, tipo: 'manutencao', mecanismo: 'dnf', pt: 'Remover um kernel antigo', en: 'Remove an old kernel', risco: 'alto', perigoso: true, parametros: ['kernel'], soAvancado: true,
  avisos: ['nunca-o-kernel-em-uso'], aplicar: [dnfR('kernel-core-{{kernel}}')], desfazer: null, guarda: 'kernel-nao-em-uso' });

const RESCUE = String.raw`K=$(uname -r)
[ -f "/lib/modules/$K/vmlinuz" ] || { echo "Kernel em uso sem imagem em /lib/modules/$K" >&2; exit 1; }
command -v kernel-install >/dev/null || { echo "kernel-install não encontrado" >&2; exit 1; }
B=/var/lib/fap/rescue-anterior; rm -rf "$B"; mkdir -p "$B/boot" "$B/entries"
shopt -s nullglob
for f in /boot/*-rescue-*; do mv -f "$f" "$B/boot/"; done
for f in /boot/loader/entries/*-rescue.conf; do mv -f "$f" "$B/entries/"; done
voltar() { for f in "$B"/boot/*; do mv -f "$f" /boot/; done; for f in "$B"/entries/*; do mv -f "$f" /boot/loader/entries/; done; echo "Falhou: a entrada de recuperação anterior foi restaurada." >&2; exit 1; }
kernel-install add "$K" "/lib/modules/$K/vmlinuz" || voltar
ls /boot/vmlinuz-0-rescue-* >/dev/null 2>&1 && ls /boot/initramfs-0-rescue-*.img >/dev/null 2>&1 || voltar
rm -rf "$B"
echo "Entrada de recuperação recriada a partir do kernel $K."`;
item({ id: 'grub-rescue', grupo: A, tipo: 'manutencao', mecanismo: 'kernel-install', pt: 'Recriar a entrada de recuperação do GRUB', en: 'Recreate the GRUB rescue entry',
  ptd: 'Remove a entrada de recuperação (rescue) antiga e cria outra a partir do kernel que está em uso agora.',
  end: 'Removes the old rescue boot entry and creates a new one from the kernel running right now.',
  risco: 'medio', avisos: ['rescue-recriar', 'rescue-kernel-em-uso'], atomic: 'bloqueia', aplicar: [sh(RESCUE)], desfazer: null });

// EAC Linux v2 (correções reversíveis; BIOS e serviço do anti-cheat são só orientados)
item({ id: 'eac-kexec', grupo: J, tipo: 'ajuste', mecanismo: 'sysctl', pt: 'EAC: desabilitar kexec (antigo)', en: 'EAC: disable kexec (legacy)',
  ptd: 'Ajuste antigo: grava um arquivo que desabilita o kexec em TODOS os boots. A entrada Fedora-EAC já desabilita o kexec só nela; use isto apenas para remover o que uma versão anterior do FAP aplicou.',
  end: 'Legacy adjustment: writes a file that disables kexec on ALL boots. The Fedora-EAC entry already disables kexec on its own; use this only to remove what an earlier FAP version applied.', atomic: 'permite', avisos: ['eac-nao-garantia', 'eac-kexec-reinicio'],
  detecta: { tipo: 'arquivo', path: '/etc/sysctl.d/99-fap-eac.conf' },
  aplicar: [escrever('/etc/sysctl.d/99-fap-eac.conf', 'kernel.kexec_load_disabled=1\n'), sysctl],
  desfazer: [remover('/etc/sysctl.d/99-fap-eac.conf')] });
item({ id: 'eac-entrada-boot', grupo: J, tipo: 'ajuste', mecanismo: 'grubby', pt: 'EAC: entrada de boot separada', en: 'EAC: separate boot entry',
  ptd: 'Cria no menu de boot a entrada "Fedora-EAC", com as proteções que o Easy Anti-Cheat pede. O seu boot normal não muda.',
  end: 'Creates the "Fedora-EAC" entry in the boot menu, with the protections Easy Anti-Cheat asks for. Your normal boot is unchanged.',
  risco: 'medio', reinicio: true, avisos: ['eac-nao-garantia', 'eac-entrada-atualizar'], detecta: { tipo: 'entrada-eac' },
  // Detecta a entrada "Fedora-EAC" venha de onde vier (FAP ou feita à mão); o desfazer remove só a entrada com esse título.
  aplicar: [{ t: 'eac-entrada' }],
  desfazer: [{ t: 'grubby-remover-entrada', titulo: 'Fedora-EAC' }] });
item({ id: 'eac-entrada-padrao', grupo: J, tipo: 'ajuste', mecanismo: 'grubby', pt: 'EAC: usar a entrada Fedora-EAC como padrão', en: 'EAC: make the Fedora-EAC entry the default',
  ptd: 'Define a entrada "Fedora-EAC" como a entrada de boot padrão (as outras entradas continuam como estão, só deixam de ser a primeira escolha). O launcher da Epic confere a entrada padrão do sistema. Desfazer devolve o padrão anterior.',
  end: 'Makes the "Fedora-EAC" entry the default boot entry (the other entries stay as they are, they just stop being the first choice). The Epic launcher checks the system default entry. Undo restores the previous default.',
  risco: 'baixo', reinicio: true, avisos: ['eac-nao-garantia'], detecta: { tipo: 'arquivo', path: '/var/lib/fap/eac-padrao-anterior.json' },
  aplicar: [{ t: 'eac-padrao', modo: 'definir' }], desfazer: [{ t: 'eac-padrao', modo: 'restaurar' }] });

// =====================================================================
// 6) DIAGNÓSTICO E ESTADO (somente leitura — resolvidos em lib/consultas.js)
// =====================================================================
for (const [id, pt, en] of [
  ['painel-sistema', 'Painel do sistema', 'System panel'], ['top-processos', 'Processos que mais consomem', 'Top processes'],
  ['armazenamento', 'Armazenamento e partições', 'Storage and partitions'], ['erros-recentes', 'Erros recentes (24 h)', 'Recent errors (24 h)'],
  ['verificar-aceleracao', 'Verificar aceleração de vídeo', 'Check video acceleration'], ['estado-ajustes', 'Estado dos ajustes aplicados', 'Applied tweaks status'],
  ['selinux-status', 'Status do SELinux', 'SELinux status'], ['zram-estado', 'Estado do ZRAM', 'ZRAM status'], ['versao-fedora', 'Versão do Fedora e variante', 'Fedora version and variant']])
  item({ id, grupo: 'diagnostico', tipo: 'consulta', mecanismo: 'consulta', consulta: id, pt, en, atomic: 'permite' });
item({ id: 'selinux-ferramentas', grupo: 'diagnostico', tipo: 'app', mecanismo: 'dnf', pt: 'Ferramentas de diagnóstico do SELinux', en: 'SELinux troubleshooting tools', detecta: { tipo: 'rpm', pkg: 'setroubleshoot' },
  aplicar: [dnfI('setroubleshoot', 'setroubleshoot-server', 'setools-console', 'policycoreutils-python-utils')], desfazer: [dnfR('setroubleshoot', 'setroubleshoot-server')] });
item({ id: 'gsmartcontrol', grupo: 'diagnostico', tipo: 'app', mecanismo: 'dnf', pt: 'GSmartControl (saúde dos discos)', en: 'GSmartControl (disk health)', detecta: { tipo: 'rpm', pkg: 'gsmartcontrol' }, aplicar: [dnfI('gsmartcontrol')], desfazer: [dnfR('gsmartcontrol')] });

// ---- sessões do modo avançado (como no FAP 1, reorganizadas) ----
const SESSAO_POR_ID = {
  'primeiros-passos': ['rpmfusion', 'flatpak-flathub', 'terra-repo', 'terra-extras', 'flathub-corrigir', 'remover-flatpak-fedora', 'dnf-velocidade', 'idioma-ptbr'],
  'codecs': ['codecs-essenciais', 'extras-tainted', 'fontes-microsoft'],
  'notebooks': ['asusctl', 'asusctl-rog-gui', 'driver-openrazer', 'surface-repo', 'surface-secureboot', 'surface-kernel', 'tuxedo-repo', 'tuxedo-control-center'],
  'dispositivos': ['firmware-wifi-bt', 'driver-r8168', 'driver-broadcom-wl', 'driver-xpadneo', 'grupo-input', 'regras-controles'],
  'secureboot': ['secureboot-chave'],
  'desempenho': ['avisos-atualizacao', 'mais-memoria-virtual', 'tcp-bbr', 'zram-zstd', 'audio-tempo-real', 'relogio-dual-boot', 'limpeza-sistema', 'remover-kernel', 'grub-rescue'],
  'eac': ['eac-kexec', 'eac-entrada-boot', 'eac-entrada-padrao'],
  'casa-escritorio': ['localsend', 'warpinator', 'impressao', 'samba'],
};
const SESSAO_POR_CATEGORIA = {
  streaming: 'aplicativos', internet: 'aplicativos', entretenimento: 'aplicativos', utilitarios: 'aplicativos', produtividade: 'aplicativos', nuvem: 'aplicativos',
  'acesso-remoto': 'aplicativos', graficos: 'aplicativos', 'video-audio-3d': 'aplicativos', producao: 'aplicativos',
  desenvolvimento: 'aplicativos', virtualizacao: 'aplicativos',
};
for (const it of itens) {
  const direto = Object.keys(SESSAO_POR_ID).find(k => SESSAO_POR_ID[k].includes(it.id));
  it.sessao = direto || (it.grupo === 'hardware' ? 'video' : it.grupo === 'jogos' ? 'jogos' : it.grupo === 'diagnostico' ? 'diagnostico'
    : it.grupo === 'aplicativos' ? SESSAO_POR_CATEGORIA[it.categoria] : null);
  if (!it.sessao) throw new Error('item sem sessão: ' + it.id);
}

// ---- saída ----
const dir = path.join(__dirname, '..');
fs.writeFileSync(path.join(dir, 'manifesto/itens.json'), JSON.stringify({ versao: 1, itens }, null, 2) + '\n');
for (const lang of Object.keys(nomes)) {
  const arq = path.join(dir, 'locales', lang + '.itens.json');
  fs.writeFileSync(arq, JSON.stringify({ itens: nomes[lang] }, null, 2) + '\n');
}
console.log(`manifesto: ${itens.length} itens`);

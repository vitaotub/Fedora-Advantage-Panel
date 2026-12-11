'use strict';
// Escolha do driver NVIDIA certo para a placa (mesma regra do FAP 1.6.2, que usa o nome do lspci).
// A tabela é a ÚNICA fonte: a classificação em JS (tela) e o script de instalação (gerado a partir dela) não podem divergir.
// Ordem importa: a primeira linha que casar vence.
const TABELA = [
  { tipo: 'blackwell', nome: 'Blackwell (RTX 50xx)', re: '\\bgb2[0-9]|rtx 50[0-9]{2}\\b|blackwell', pkg: 'akmod-nvidia-open', cuda: 'xorg-x11-drv-nvidia-cuda' },
  { tipo: 'ada', nome: 'Ada Lovelace (RTX 40xx)', re: '\\bad1[0-9]|rtx 40[0-9]{2}\\b|ada lovelace', pkg: 'akmod-nvidia', cuda: 'xorg-x11-drv-nvidia-cuda' },
  { tipo: 'ampere', nome: 'Ampere (RTX 30xx)', re: '\\bga10|rtx 30[0-9]{2}\\b', pkg: 'akmod-nvidia', cuda: 'xorg-x11-drv-nvidia-cuda' },
  // "TITAN RTX" é Turing; precisa vir ANTES do ramo Maxwell/Pascal, que captura "titan".
  { tipo: 'turing', nome: 'Turing (RTX 20xx / GTX 16xx)', re: '\\btu1[0-9]|rtx 20[0-9]{2}\\b|gtx 16[0-9]{2}\\b|turing|titan rtx', pkg: 'akmod-nvidia', cuda: 'xorg-x11-drv-nvidia-cuda' },
  { tipo: 'maxwell_pascal', nome: 'Maxwell / Pascal / Volta', re: '\\bgm[0-9]|\\bgp[0-9]|\\bgv1|\\btitan\\b|gtx (745|750)\\b|mx[0-9]{3}|gtx 8[0-9]{2}m|gtx 9[0-9]{2}\\b|gtx 10[0-9]{2}\\b|gt 10[0-9]{2}\\b|quadro [mp]|tesla [mp]|volta|gv100', pkg: 'akmod-nvidia-580xx', cuda: 'xorg-x11-drv-nvidia-580xx-cuda' },
  { tipo: 'kepler', nome: 'Kepler', re: '\\bgk[0-9]|\\bgtx? [67][0-9]{2}\\b|quadro k|tesla k', pkg: 'akmod-nvidia-470xx', cuda: null, bloqueado: true },
  { tipo: 'fermi', nome: 'Fermi', re: '\\bgf[0-9]|\\bgtx? [45][0-9]{2}\\b|quadro [4-7][0-9]{3}|tesla 20[0-9]{2}', pkg: 'akmod-nvidia-390xx', cuda: null, bloqueado: true },
];
const DESCONHECIDA = { tipo: 'desconhecida', nome: 'Desconhecida (assumindo Turing ou mais nova)', pkg: 'akmod-nvidia', cuda: 'xorg-x11-drv-nvidia-cuda' };
const PACOTES_AKMOD = ['akmod-nvidia', 'akmod-nvidia-open', 'akmod-nvidia-580xx'];

function classificar(modelo) {
  const m = String(modelo || '').toLowerCase();
  const t = TABELA.find(x => new RegExp(x.re, 'i').test(m));
  const r = t || DESCONHECIDA;
  return { tipo: r.tipo, nome: r.nome, pkg: r.pkg, cuda: r.cuda, bloqueado: !!r.bloqueado, conhecida: !!t };
}

// Primeira linha de GPU NVIDIA do `lspci -nn`.
async function detectar(run) {
  const r = await run('lspci', ['-nn']);
  if (!r.ok) return { sabe: false, detectada: false };
  const linha = r.saida.split('\n').find(l => /10de:/i.test(l) && /vga|3d|display/i.test(l));
  if (!linha) return { sabe: true, detectada: false };
  const modelo = linha.replace(/^\S+\s+[^:]*:\s*/, '').trim();
  return { sabe: true, detectada: true, modelo, ...classificar(modelo) };
}

// Script (root, bash) do botão "Instalar o driver NVIDIA": identifica a placa, instala o pacote certo, compila o módulo
// SEM esperar adivinhando (akmods --force termina quando o módulo está pronto), confere com modinfo, desfaz se falhar
// e agenda o reinício de segurança de 10 minutos (cancelado em qualquer falha).
function scriptInstalar() {
  const cadeia = TABELA.map(x => `if echo "$M" | grep -Eiq '${x.re.replace(/'/g, "'\\''")}'; then TIPO=${x.tipo}; NOME='${x.nome}'; PKG=${x.pkg}; CUDA=${x.cuda || ''}; BLOQ=${x.bloqueado ? 1 : 0};`).join('\nel') + `\nelse TIPO=${DESCONHECIDA.tipo}; NOME='${DESCONHECIDA.nome}'; PKG=${DESCONHECIDA.pkg}; CUDA=${DESCONHECIDA.cuda}; BLOQ=0; fi`;
  return `set +e
LSPCI=$(command -v lspci 2>/dev/null || echo /usr/sbin/lspci)
[ -x "$LSPCI" ] || { echo "lspci não encontrado (instale o pacote pciutils)."; exit 1; }
M=$("$LSPCI" -nn 2>/dev/null | grep -iE '10de:' | grep -iE 'vga|3d|display' | head -1)
[ -n "$M" ] || { echo "Nenhuma placa NVIDIA detectada."; exit 1; }
echo "Placa detectada: $M"
${cadeia}
echo "Série: $NOME. Driver escolhido: $PKG"
if [ "$BLOQ" = 1 ]; then
  echo "Esta série exige o servidor gráfico Xorg, que o Fedora não oferece mais. O FAP não instala driver para ela: continue com o driver livre nouveau, que já vem no Fedora."
  exit 1
fi
cancelar() { shutdown -c 2>/dev/null || true; echo "Reinício de segurança cancelado."; }
reverter() {
  echo "--- Log de falha do akmod ---"; tail -n 20 /var/cache/akmods/nvidia*/*.failed.log 2>/dev/null
  echo "--- Revertendo a instalação ---"
  dnf remove -y "$PKG" ${'$'}{CUDA:+"$CUDA"} 2>/dev/null || true
  dracut -f 2>/dev/null || true
  echo "Driver revertido: o nouveau continua ativo."
  cancelar; exit 1
}
shutdown -r +10 "FAP: reiniciando para carregar o driver NVIDIA" 2>/dev/null || true
echo "Reinício de segurança agendado para daqui a 10 minutos (cancelar: sudo shutdown -c)."
dnf config-manager setopt rpmfusion-nonfree-nvidia-driver.enabled=1 2>/dev/null || true
dnf install -y kernel-devel-matched kernel-headers kmodtool akmods || true
# Só conta como "outra série" o que realmente conflita. O akmod-nvidia-open traz o akmod-nvidia como dependência: isso não é outro driver.
case "$PKG" in akmod-nvidia-open) CONF="akmod-nvidia-580xx";; akmod-nvidia-580xx) CONF="akmod-nvidia akmod-nvidia-open";; *) CONF="akmod-nvidia-580xx";; esac
OUTRO=0; for p in $CONF; do rpm -q "$p" >/dev/null 2>&1 && OUTRO=1; done
if [ "$OUTRO" = 1 ]; then
  echo "Trocando o driver NVIDIA instalado pelo da série correta..."
  dnf remove -y 'akmod-nvidia*' 'xorg-x11-drv-nvidia*' || { echo "Não foi possível remover o driver anterior."; cancelar; exit 1; }
fi
echo "Instalando $PKG ${'$'}{CUDA}..."
dnf install -y "$PKG" ${'$'}{CUDA:+"$CUDA"} || { echo "dnf falhou."; cancelar; exit 1; }
echo "Compilando o módulo (de 2 a 10 minutos; nada trava, é assim mesmo). Não use o computador agora."
# -x (nome exato do processo): com -f o pkill casaria com a linha de comando deste próprio script e o encerraria.
pkill -x akmods 2>/dev/null; sleep 1
nice -n 19 ionice -c 3 /usr/sbin/akmods --force || reverter
modinfo -F version nvidia >/dev/null 2>&1 || reverter
echo "Módulo NVIDIA compilado com sucesso: versão $(modinfo -F version nvidia)."
dnf mark user "$PKG" 2>/dev/null || true
depmod -a 2>/dev/null || true
echo "Pronto. O computador reinicia sozinho em até 10 minutos. Não feche o FAP nem reinicie antes disso."
exit 0
`;
}

// Estado completo para a tela: placa, driver escolhido, Secure Boot e se o módulo já está carregado.
// Ordem do fluxo: 1) Secure Boot ok (ou desligado) -> 2) driver -> 3) módulo carregado -> 4) VA-API e variáveis.
async function estado(run, ctx = {}) {
  const fs = require('fs');
  const g = ctx.placa || await detectar(run);
  const sb = ctx.sb || await require('./secureboot').estado({ run });
  const ler = f => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return null; } };
  const modeset = ctx.modeset !== undefined ? ctx.modeset : ler('/sys/module/nvidia_drm/parameters/modeset');
  // Só libera o driver com Secure Boot DESLIGADO (confirmado) ou com a chave cadastrada. Estado desconhecido também trava.
  const sbOk = sb.secureBoot === false || sb.chaveCadastrada === true;
  const instalado = !!sb.driverNvidiaInstalado, carregado = !!sb.moduloCarregado;
  return {
    placa: g, secureBoot: sb.secureBoot, chaveCadastrada: sb.chaveCadastrada, instalado, compilado: !!sb.moduloNvidia, carregado,
    modeset: modeset === null ? null : modeset === 'Y',
    // o que está liberado agora
    liberado: { driver: g.detectada !== false && !g.bloqueado && sbOk, extras: instalado && carregado },
    passo: g.bloqueado ? 'bloqueada' : !sbOk ? 'secureboot' : !instalado ? 'driver' : !carregado ? 'reiniciar' : 'extras',
  };
}

module.exports = { estado, TABELA, PACOTES_AKMOD, classificar, detectar, scriptInstalar };

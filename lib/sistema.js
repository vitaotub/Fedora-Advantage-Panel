'use strict';
// Dados do SISTEMA usados por receitas dependentes de hardware (nunca vêm do navegador).
const os = require('os');

const ramBytes = () => os.totalmem();

// Perfis do guia "ZRAM com zstd" por quantidade de RAM física. MemTotal é um pouco menor que o
// valor nominal (um "16 GB" mostra ~15,5 GiB), por isso os limites ficam entre os perfis.
const PERFIS_ZRAM = [
  { ate: 6,  nome: '4 GB',  tamanho: 'ram',                 swappiness: 180 },
  { ate: 12, nome: '8 GB',  tamanho: 'ram',                 swappiness: 160 },
  { ate: 24, nome: '16 GB', tamanho: 'ram / 2',             swappiness: 150 },
  { ate: 48, nome: '32 GB', tamanho: 'ram / 2',             swappiness: 130 },
  { ate: Infinity, nome: '64 GB', tamanho: 'min(ram / 4, 16384)', swappiness: 100 },
];
function perfilZram(bytes) {
  const gib = bytes / 2 ** 30;
  if (!Number.isFinite(gib) || gib < 0.5) return null;
  return PERFIS_ZRAM.find(p => gib <= p.ate);
}
// Quais destes pacotes (lista fixa) já estão instalados — usado para pular passos de root desnecessários.
const PACOTES_CONSULTADOS = ['flatpak'];
function rpmsInstalados() {
  const { spawnSync } = require('child_process');
  return PACOTES_CONSULTADOS.filter(p => { try { return spawnSync('rpm', ['-q', p], { stdio: 'ignore', timeout: 5000 }).status === 0; } catch { return false; } });
}

// Onde já existe o remoto "flathub": 'sistema', 'usuario' ou null. Lê os arquivos de configuração do Flatpak, sem rodar nada.
// Com isso o FAP nunca cria um segundo "flathub" (o Discover mostraria duas entradas).
function flathubEscopo(home, raiz = '') {
  const fs = require('fs'), path = require('path');
  const tem = arq => { try { return /^\[remote "flathub"\]/m.test(fs.readFileSync(arq, 'utf8')); } catch { return false; } };
  if (tem(path.join(raiz, '/var/lib/flatpak/repo/config')) || fs.existsSync(path.join(raiz, '/etc/flatpak/remotes.d/flathub.flatpakrepo'))) return 'sistema';
  if (home && tem(path.join(home, '.local/share/flatpak/repo/config'))) return 'usuario';
  return null;
}

// Onde o remoto "flathub" existe: { sistema, usuario }. Os dois ao mesmo tempo é a duplicação que o FAP corrige.
function flathubRemotos(home, raiz = '') {
  const fs = require('fs'), path = require('path');
  const tem = arq => { try { return /^\[remote "flathub"\]/m.test(fs.readFileSync(arq, 'utf8')); } catch { return false; } };
  return {
    sistema: tem(path.join(raiz, '/var/lib/flatpak/repo/config')) || fs.existsSync(path.join(raiz, '/etc/flatpak/remotes.d/flathub.flatpakrepo')),
    usuario: !!home && tem(path.join(home, '.local/share/flatpak/repo/config')),
  };
}

module.exports = { flathubRemotos, flathubEscopo, rpmsInstalados, ramBytes, perfilZram, PERFIS_ZRAM };

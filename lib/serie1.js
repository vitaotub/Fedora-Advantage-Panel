'use strict';
// FAP série 1 (descontinuada): detecção e remoção do APLICATIVO antigo.
// Tudo fica dentro da pasta pessoal do usuário (não pede senha). Os caminhos são uma lista FIXA: nada vem do navegador.
// Pacotes, repositórios e ajustes de sistema que a série 1 aplicou (sysctl.d, chave MOK, presets etc.) NÃO são tocados:
// são configurações do Fedora que a pessoa pode querer manter, e o FAP 2.0 tem os próprios itens para isso.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// Onde a pessoa baixa o backup da série 1 (página com o link do Google Drive).
const LINK_BACKUP = 'https://github.com/vitaotub/gitdovitao/blob/main/FAP%201.6.2-BACKUP';

const PASTAS_APP = ['.local/share/fedora-advantage-panel', '.local/share/fedora-only-fans'];
const LINKS_BIN = ['fap', 'fap-compat', 'fap-container', 'fof', 'fof-compat', 'fof-container'].map(n => '.local/bin/' + n);
const ATALHOS = ['fap-container', 'fap-container-compat', 'fedora-advantage-panel', 'fedora-advantage-panel-compat',
  'fof-container', 'fof-container-compat', 'fedora-only-fans', 'fedora-only-fans-compat'].map(n => `.local/share/applications/${n}.desktop`);
const ICONES = ['fap-container', 'fof-container'].map(n => `.local/share/icons/hicolor/256x256/apps/${n}.png`);
const DADOS = ['.cache/fap-container', '.local/share/fap-container', '.config/fap-container',
  '.cache/fof-container', '.local/share/fof-container', '.config/fof-container'];
const MARCAS = /fedora-advantage-panel|fedora-only-fans|fap-container|fof-container/;

const existe = c => { try { fs.lstatSync(c); return true; } catch { return false; } };
const pastaComConteudo = c => { try { return fs.statSync(c).isDirectory() && fs.readdirSync(c).length > 0; } catch { return false; } };
const lerTexto = c => { try { return fs.readFileSync(c, 'utf8'); } catch { return ''; } };
const alvoLink = c => { try { return fs.lstatSync(c).isSymbolicLink() ? fs.readlinkSync(c) : null; } catch { return null; } };

// Só entra na lista o que é MESMO da série 1: link que aponta para a pasta antiga, atalho que a menciona.
function itensDe(home) {
  const j = r => path.join(home, r);
  const it = [];
  for (const r of PASTAS_APP) if (pastaComConteudo(j(r)) || (existe(j(r)) && alvoLink(j(r)))) it.push({ tipo: 'pasta', caminho: j(r) });
  for (const r of LINKS_BIN) { const a = alvoLink(j(r)); if (a && MARCAS.test(a)) it.push({ tipo: 'link', caminho: j(r) }); }
  for (const r of ATALHOS) if (existe(j(r)) && MARCAS.test(lerTexto(j(r)))) it.push({ tipo: 'atalho', caminho: j(r) });
  for (const r of ICONES) if (existe(j(r)) && it.some(x => x.tipo === 'atalho' || x.tipo === 'pasta')) it.push({ tipo: 'icone', caminho: j(r) });
  for (const r of DADOS) if (existe(j(r))) it.push({ tipo: 'dados', caminho: j(r) });
  return it;
}

function versaoDe(home) {
  for (const r of PASTAS_APP) {
    try { const v = JSON.parse(fs.readFileSync(path.join(home, r, 'package.json'), 'utf8')).version; if (v) return String(v); } catch { /* tenta a próxima */ }
  }
  return null;
}

// A série 1 está instalada? Considera a pasta do aplicativo (ou um atalho/link dela).
function detectar(home = os.homedir()) {
  const itens = itensDe(home);
  const instalada = itens.some(i => ['pasta', 'link', 'atalho'].includes(i.tipo));
  return { instalada, versao: instalada ? versaoDe(home) : null, itens: instalada ? itens.map(i => ({ ...i, caminho: i.caminho.replace(home, '~') })) : [], backup: LINK_BACKUP };
}

// Remove o aplicativo da série 1. opc.simular = só diz o que removeria. opc.parar = como encerrar processos (injetável em teste).
function remover(home = os.homedir(), opc = {}) {
  const itens = itensDe(home);
  const removidos = [];
  if (!opc.simular && itens.length) {
    // Encerra o que ainda roda a partir das pastas antigas (o FAP 2.0 fica de fora: caminho diferente).
    const parar = opc.parar || (padrao => { try { execFileSync('pkill', ['-u', String(process.getuid()), '-f', padrao], { stdio: 'ignore', timeout: 5000 }); } catch { /* nada rodando */ } });
    for (const r of PASTAS_APP) parar(path.join(home, r));
  }
  for (const i of itens) {
    const c = i.caminho;
    // Trava final: nunca fora da pasta pessoal e nunca a própria pasta pessoal.
    if (!c.startsWith(home + path.sep) || c === home) continue;
    if (!opc.simular) fs.rmSync(c, { recursive: true, force: true });
    removidos.push(c.replace(home, '~'));
  }
  if (!opc.simular && !opc.semCache && removidos.length) {
    for (const [bin, args] of [['update-desktop-database', ['-q', path.join(home, '.local/share/applications')]], ['gtk-update-icon-cache', ['-q', '-f', '-t', path.join(home, '.local/share/icons/hicolor')]]]) {
      try { execFileSync(bin, args, { stdio: 'ignore', timeout: 20000 }); } catch { /* opcional */ }
    }
  }
  return { removidos, simulado: !!opc.simular };
}

module.exports = { LINK_BACKUP, detectar, remover, itensDe, PASTAS_APP };

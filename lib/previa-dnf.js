'use strict';
// Prévia de remoção: `dnf remove --assumeno` e leitura do que sairia junto.
// HIPÓTESE (não testada em Fedora real): rodar como usuário comum resolve a transação sem root,
// e o dnf5 imprime as seções "Removing:", "Removing dependent packages:" e "Removing unused dependencies:".
// O parser é tolerante: se nada for reconhecido, devolve null e a interface avisa que não foi possível calcular.
const { rodarLeitura } = require('./exec-seguro');

const SECOES = [['Removing:', 'pedidos'], ['Removing dependent packages:', 'dependentes'], ['Removing unused dependencies:', 'orfaos']];

function parsear(texto) {
  const r = { pedidos: [], dependentes: [], orfaos: [] };
  let atual = null, achou = false;
  for (const linha of texto.split('\n')) {
    const t = linha.trim();
    const sec = SECOES.find(([h]) => t === h);
    if (sec) { atual = sec[1]; achou = true; continue; }
    if (/^(Transaction Summary|Resumo da transa)/i.test(t) || t === '') { if (t !== '' || atual) atual = t === '' ? atual : null; continue; }
    if (atual && /^\s/.test(linha)) { const nome = t.split(/\s+/)[0]; if (nome && /^[A-Za-z0-9_.+-]+$/.test(nome)) r[atual].push(nome); }
  }
  return achou ? r : null;
}

// pacotes: nomes vindos de passos `dnf remove` do próprio manifesto
async function impacto(pacotes, run = rodarLeitura) {
  if (!pacotes.length) return null;
  const r = await run('dnf', ['remove', '--assumeno', ...pacotes], 60000);
  const p = parsear(r.saida + '\n' + r.erro);
  if (!p) return null;
  const extras = [...p.dependentes, ...p.orfaos].filter(n => !pacotes.includes(n));
  return { ...p, extras };
}

function pacotesDeRemocao(plano) {
  const out = [];
  for (const f of plano.fases) for (const p of f.passos)
    if (p.tipo === 'argv' && p.argv[0] === 'dnf' && p.argv[1] === 'remove') for (const a of p.argv.slice(2)) if (!a.startsWith('-') && !a.includes('*')) out.push(a);
  return [...new Set(out)];
}
module.exports = { parsear, impacto, pacotesDeRemocao };

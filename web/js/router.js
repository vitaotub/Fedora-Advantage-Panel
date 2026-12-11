// Roteador por hash: #/inicio, #/plano, #/montar, #/executando/<id>, #/avancado/<grupo>, #/eac
const rotas = new Map();
export function rota(nome, fn) { rotas.set(nome, fn); }
// Trava de navegação: enquanto algo está sendo executado, não se sai da tela de execução (a tela avisa o motivo).
export const trava = { ativa: false, aviso: null };
let hashAtual = location.hash, revertendo = false;
export function ir(caminho) {
  if (trava.ativa && !caminho.startsWith('/executando')) { if (trava.aviso) trava.aviso(); return; }
  irLivre(caminho);
}
function irLivre(caminho) { if (location.hash === '#' + caminho) despachar(); else location.hash = caminho; }
export function despachar() {
  const [nome, ...args] = (location.hash.replace(/^#\/?/, '') || 'inicio').split('/');
  const fn = rotas.get(nome) || rotas.get('inicio');
  const raiz = document.getElementById('tela');
  raiz.replaceChildren(); window.scrollTo(0, 0);
  return fn(raiz, args.map(decodeURIComponent));
}
export function iniciarRotas() {
  hashAtual = location.hash;
  window.addEventListener('hashchange', () => {
    if (revertendo) { revertendo = false; return; }
    if (trava.ativa && !location.hash.startsWith('#/executando')) { revertendo = true; location.hash = hashAtual; if (trava.aviso) trava.aviso(); return; }
    hashAtual = location.hash; document.querySelectorAll('.scrim').forEach(x => x.remove()); despachar();
  });
  return despachar();
}

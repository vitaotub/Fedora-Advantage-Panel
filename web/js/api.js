import { t } from './dom.js';
let token = null;
export const sessao = {};

export async function iniciarSessao() {
  const r = await fetch('/api/sessao', { cache: 'no-store' });
  Object.assign(sessao, await r.json());
  token = sessao.token;
  return sessao;
}
export class ErroApi extends Error { constructor(codigo, msg) { super(msg); this.codigo = codigo; } }
export const textoErro = e => (e && e.codigo && t('erros.' + e.codigo) !== 'erros.' + e.codigo ? t('erros.' + e.codigo) : (e && e.message) || t('erros.ERRO'));

async function chamar(metodo, caminho, corpo) {
  const opc = { method: metodo, cache: 'no-store', headers: {} };
  if (metodo === 'POST') { opc.headers['Content-Type'] = 'application/json'; opc.headers['X-FAP-Token'] = token; opc.body = JSON.stringify(corpo || {}); }
  const r = await fetch(caminho, opc);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new ErroApi(j.erro || 'ERRO', j.mensagem), { dados: j });
  return j;
}
export const get = c => chamar('GET', c);
export const post = (c, b) => chamar('POST', c, b);

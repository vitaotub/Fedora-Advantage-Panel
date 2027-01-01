// Estado do app no navegador (o progresso real de execução fica no servidor).
import { get, post } from './api.js';
export const S = { itens: [], mapa: new Map(), perfis: [], estado: null, plano: null };

export async function carregarBase() {
  const [it, pf] = await Promise.all([get('/api/itens'), get('/api/perfis')]);
  S.itens = it.itens; S.mapa = new Map(it.itens.map(i => [i.id, i])); S.perfis = pf.perfis;
}
export async function atualizarEstado() { S.estado = await get('/api/estado'); return S.estado; }
// Certeza de que NÃO há NVIDIA: o hardware foi lido com sucesso e nenhuma placa é NVIDIA. Vale também para máquina virtual
// (VMware, VirtualBox, QEMU…), onde não há AMD/Intel/NVIDIA na lista de placas mas o `lspci` foi lido.
export function hardwareSemNvidia() {
  const hw = S.estado && S.estado.hardware;
  return !!(hw && hw.sabe && Array.isArray(hw.gpus) && !hw.gpus.includes('nvidia'));
}
// 'sem-nvidia' | 'nvidia' (só NVIDIA) | 'hibrido' (NVIDIA + AMD/Intel) | 'desconhecido' (não deu para ler ou nenhuma GPU reconhecida)
export function categoriaGpu() {
  const hw = S.estado && S.estado.hardware;
  if (!hw || !hw.sabe || !Array.isArray(hw.gpus)) return 'desconhecido';
  const nv = hw.gpus.includes('nvidia'), outra = hw.gpus.some(g => g === 'amd' || g === 'intel');
  return nv ? (outra ? 'hibrido' : 'nvidia') : 'sem-nvidia';
}
export const instalado = id => (S.estado && S.estado.instalado ? S.estado.instalado[id] : null);

// Plano em edição: { nome, ids:[...], params:{}, origem:'perfil:<id>'|'montar'|'avancado'|'salvo' }
export function novoPlano(nome, ids, origem, params) { S.plano = { nome, ids: [...new Set(ids)], params: params || {}, origem }; return S.plano; }
export function alternar(id) {
  if (!S.plano) novoPlano('', [], 'montar');
  const i = S.plano.ids.indexOf(id); if (i >= 0) S.plano.ids.splice(i, 1); else S.plano.ids.push(id);
}
export const previa = (acao, ids, params) => post('/api/previa', { ids, acao, params });

// Seleção do modo avançado: vive no servidor (sobrevive ao reinício do computador). Não é um plano: não se salva nem exporta.
export const SEL = { ids: [], params: {}, carregada: false };
export async function carregarSelecao() { try { const r = await get('/api/selecao'); SEL.ids = r.ids; SEL.params = r.params; } catch { /* sem seleção */ } SEL.carregada = true; return SEL; }
export async function salvarSelecao() { try { await post('/api/selecao', { ids: SEL.ids, params: SEL.params }); } catch { /* tenta de novo na próxima mudança */ } }
export function alternarSelecao(id) { const i = SEL.ids.indexOf(id); if (i >= 0) SEL.ids.splice(i, 1); else SEL.ids.push(id); return salvarSelecao(); }
export function limparSelecao() { SEL.ids = []; SEL.params = {}; return salvarSelecao(); }

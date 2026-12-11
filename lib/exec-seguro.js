'use strict';
// Execução de leitura com injeção para testes. Nunca usa shell.
const { execFile } = require('child_process');
function rodarLeitura(bin, args, t = 8000) {
  return new Promise(res => execFile(bin, args, { timeout: t, maxBuffer: 4 << 20, env: { ...process.env, LC_ALL: 'C.UTF-8' } },
    (e, out, err) => res({ ok: !e, saida: String(out || ''), erro: String(err || ''), codigo: e && typeof e.code === 'number' ? e.code : (e ? -1 : 0) })));
}
module.exports = { rodarLeitura };

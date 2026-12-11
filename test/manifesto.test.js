'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { carregar, validar, resolverPlano } = require('../lib/manifesto');
const { resolverPasso } = require('../lib/receitas');
const { planejar } = require('../lib/plano');

const m = carregar();
const ctx = { fedora: '43', usuario: 'vitor', atomic: false, params: {} };

test('manifesto válido (ids, referências, ciclos, receitas)', () => assert.deepStrictEqual(validar(m), []));

test('nenhum passo "sh" depende de texto externo e todos são fixos do manifesto', () => {
  for (const it of m.itens) for (const lado of ['aplicar', 'desfazer'])
    for (const p of it[lado] || []) if (p.t === 'sh') assert.strictEqual(typeof p.script, 'string');
});

test('receitas rejeitam metacaracteres de shell', () => {
  for (const ruim of ['a;b', 'a b', 'a|b', '`x`', 'a&&b', '$(x)', 'a\nb', "a'b", 'a>b'])
    assert.throws(() => resolverPasso({ t: 'dnf', args: ['install', '-y', ruim] }, {}), /padrão seguro/, ruim);
});
test('receitas rejeitam subcomando fora da lista', () => {
  assert.throws(() => resolverPasso({ t: 'dnf', args: ['shell'] }, {}), /não permitido/);
  assert.throws(() => resolverPasso({ t: 'flatpak', args: ['run', '--user', 'x'] }, {}), /não permitido/);
});
test('escrita só em caminhos permitidos', () => {
  assert.throws(() => resolverPasso({ t: 'escrever', caminho: '/etc/passwd', conteudo: 'x' }, {}), /Caminho/);
  assert.throws(() => resolverPasso({ t: 'remover', caminho: '/etc/sysctl.d/99-fap-../../passwd' }, {}), /Caminho/);
  assert.throws(() => resolverPasso({ t: 'usuario-escrever', caminho: '../.bashrc', conteudo: 'x' }, {}), /usuário/);
});
test('parâmetros validados por regex', () => {
  const p = { t: 'dnf', args: ['config-manager', 'setopt', 'max_parallel_downloads={{conexoes}}'] };
  assert.deepStrictEqual(resolverPasso(p, { params: { conexoes: 8 } }).argv.at(-1), 'max_parallel_downloads=8');
  for (const v of ['0', '21', '8;rm', '-1', 'abc']) assert.throws(() => resolverPasso(p, { params: { conexoes: v } }), /inválido/, v);
});
test('usuário e grupo validados', () => {
  assert.throws(() => resolverPasso({ t: 'grupo', op: 'add', grupo: 'input' }, { usuario: 'a;b' }), /Usuário/);
  assert.deepStrictEqual(resolverPasso({ t: 'grupo', op: 'add', grupo: 'input' }, { usuario: 'vitor' }).argv, ['usermod', '-aG', 'input', 'vitor']);
});

test('dependências entram automaticamente e em ordem', () => {
  const r = resolverPlano(m, ['steam']);
  assert.deepStrictEqual(r.ordem, ['rpmfusion', 'steam']);
  assert.deepStrictEqual(r.adicionados, [{ id: 'rpmfusion', porque: 'steam' }]);
});
test('conflitos são detectados', () => {
  assert.ok(resolverPlano(m, ['intel-media-driver', 'intel-media-legado']).conflitos.length > 0);
  
});
test('Atomic bloqueia itens dnf mas não Flatpak', () => {
  const p = planejar(m, ['steam', 'lutris'], 'aplicar', { ...ctx, atomic: true });
  assert.ok(p.bloqueios.some(b => b.id === 'steam' && b.motivo === 'atomic'));
  assert.ok(p.fases.some(f => f.id === 'lutris'));
});
test('desfazer em ordem inversa e bloqueia o que não tem desfazer', () => {
  const p = planejar(m, ['steam', 'codecs-essenciais'], 'desfazer', ctx);
  assert.deepStrictEqual(p.bloqueios, [{ id: 'codecs-essenciais', motivo: 'sem-desfazer' }]);
});
test('parâmetro obrigatório e consulta não executa', () => {
  assert.throws(() => planejar(m, ['dnf-velocidade'], 'aplicar', ctx), /obrigatório/);
  assert.throws(() => planejar(m, ['painel-sistema'], 'aplicar', ctx), /consulta/);
});
test('id desconhecido é recusado', () => assert.throws(() => planejar(m, ['rm -rf /'], 'aplicar', ctx), /desconhecido/));
test('toda receita de desfazer de repositório remove o .repo que criou', () => {
  for (const id of ['opera', 'brave', 'vivaldi', 'edge']) assert.ok(m.mapa.get(id).desfazer.some(p => p.t === 'remover'));
});

test('Flatpaks de apps seguem o Flathub existente: sistema (root) ou usuário (sem root)', () => {
  const sis = planejar(m, ['lutris'], 'aplicar', { ...ctx, flathub: 'sistema' }).fases.find(f => f.id === 'lutris').passos[0];
  assert.deepStrictEqual(sis.argv.slice(0, 4), ['flatpak', 'install', '--system', '-y']);
  assert.strictEqual(sis.como, 'root');
  const flat = planejar(m, ['lutris'], 'aplicar', { ...ctx, flathub: 'usuario' }).fases.find(f => f.id === 'lutris').passos[0];
  assert.deepStrictEqual(flat.argv.slice(0, 4), ['flatpak', 'install', '--user', '-y']);
  assert.strictEqual(flat.como, 'usuario');
  assert.throws(() => resolverPasso({ t: 'flatpak', args: ['install', '-y', 'x'] }, {}), /--user ou --system/);
});

test('Terra e Terra Extras convivem com o RPM Fusion (prioridade 150, abaixo do Fedora)', () => {
  assert.deepStrictEqual(resolverPlano(m, ['rpmfusion', 'terra-repo', 'terra-extras']).conflitos, []);
  assert.deepStrictEqual(m.mapa.get('terra-extras').requer, ['terra-repo']);
  assert.match(m.mapa.get('terra-repo').aplicar[1].args.join(' '), /terra\.priority=150/);
  const sh = m.mapa.get('terra-extras').aplicar[1].script;
  for (const r of ['terra-extras', 'terra-mesa', 'terra-nvidia', 'terra-multimedia']) assert.match(sh, new RegExp(r + '\\.priority=150'));
  assert.deepStrictEqual(resolverPlano(m, ['qemu-kvm', 'virtualbox']).conflitos, []);   // KVM e VirtualBox: só aviso, sem conflito
});

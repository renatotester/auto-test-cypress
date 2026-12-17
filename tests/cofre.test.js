// Testes de unidade das regras, sem rede e com relógio falso: aqui dá para testar o segundo exato.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarCofre, DEFEITOS } from '../public/nucleo/cofre.js';

async function montar(opcoes = {}) {
  const tempo = { ms: 1_800_000_000_000 };
  const atender = await criarCofre({ segredo: 'teste', relogio: () => tempo.ms, ...opcoes });
  const post = (caminho, corpo, token) => atender({ metodo: 'POST', caminho, corpo, cabecalhos: token ? { authorization: `Bearer ${token}` } : {} });
  const get = (caminho, token) => atender({ metodo: 'GET', caminho, cabecalhos: token ? { authorization: `Bearer ${token}` } : {} });
  const entrar = async () => (await post('/api/auth/login', { email: 'ana@lab.test', senha: 'Ana@2026' })).corpo;
  return { atender, post, get, entrar, passar: (s) => (tempo.ms += s * 1000) };
}

for (const [segundos, status] of [[0, 200], [29, 200], [30, 401], [31, 401]]) {
  test(`valor-limite: token de acesso aos ${segundos} s responde ${status}`, async () => {
    const m = await montar();
    const { accessToken } = await m.entrar();
    m.passar(segundos);
    assert.equal((await m.get('/api/auth/eu', accessToken)).status, status);
  });
}
for (const [segundos, status] of [[299, 200], [300, 401]]) {
  test(`valor-limite: token de renovação aos ${segundos} s responde ${status}`, async () => {
    const m = await montar();
    const { refreshToken } = await m.entrar();
    m.passar(segundos);
    assert.equal((await m.post('/api/auth/renovar', { refreshToken })).status, status);
  });
}
for (const [segundos, status] of [[59, 429], [60, 200]]) {
  test(`valor-limite: bloqueio de login aos ${segundos} s responde ${status}`, async () => {
    const m = await montar();
    for (let i = 0; i < 5; i++) await m.post('/api/auth/login', { email: 'ana@lab.test', senha: 'x' });
    m.passar(segundos);
    assert.equal((await m.post('/api/auth/login', { email: 'ana@lab.test', senha: 'Ana@2026' })).status, status);
  });
}

test('depois do bloqueio, a contagem de erros recomeça do zero', async () => {
  const m = await montar();
  const errar = () => m.post('/api/auth/login', { email: 'ana@lab.test', senha: 'x' });
  for (let i = 0; i < 5; i++) await errar();
  m.passar(60);
  for (let i = 0; i < 4; i++) assert.equal((await errar()).status, 401);
  assert.equal((await m.post('/api/auth/login', { email: 'ana@lab.test', senha: 'Ana@2026' })).status, 200);
});

test('duas renovações ao mesmo tempo com o mesmo token: só uma passa', async () => {
  const m = await montar();
  const { refreshToken } = await m.entrar();
  const respostas = await Promise.all([1, 2, 3, 4, 5].map(() => m.post('/api/auth/renovar', { refreshToken })));
  assert.deepEqual(respostas.map((r) => r.status).sort(), [200, 401, 401, 401, 401]);
});

test('fora do modo de teste, as rotas do laboratório não existem', async () => {
  const m = await montar({ modoTeste: false });
  for (const rota of ['reiniciar', 'relogio', 'defeito']) assert.equal((await m.post(`/api/teste/${rota}`, {})).status, 404);
  assert.equal((await m.get('/api/saude')).cabecalhos['x-lab-agora'], undefined);
});

test('token de uma API não vale em outra com segredo diferente', async () => {
  const a = await montar({ segredo: 'a' });
  const b = await montar({ segredo: 'b' });
  const { accessToken } = await a.entrar();
  assert.equal((await b.get('/api/auth/eu', accessToken)).corpo.erro.codigo, 'TOKEN_INVALIDO');
});

test('todo defeito anunciado pode ser ligado, e um desconhecido é recusado', async () => {
  const m = await montar({ modoTeste: true });
  for (const defeito of Object.keys(DEFEITOS)) assert.equal((await m.post('/api/teste/defeito', { defeito })).status, 200);
  for (const defeito of ['toString', 'xyz', undefined]) assert.equal((await m.post('/api/teste/defeito', { defeito })).status, 400);
});

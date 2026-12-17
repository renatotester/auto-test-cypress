import { criarCofre, DEFEITOS, VALIDADE_ACESSO } from './nucleo/cofre.js';
import { criarSelo } from './selo.js';

const $ = (s) => document.querySelector(s);
const cy = (n) => $(`[data-cy="${n}"]`);
const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- acesso à API ----------
// Com servidor: pedidos HTTP. No GitHub Pages: as mesmas regras, rodando dentro desta página.
const comServidor = $('meta[name=modo]').content === 'http';
const local = comServidor ? null : criarCofre({ modoTeste: true });
let diferenca = 0; // segundos entre o relógio da API e o deste computador

async function api(metodo, caminho, { token, corpo } = {}) {
  const cabecalhos = token ? { authorization: `Bearer ${token}` } : {};
  let r;
  if (comServidor) {
    const http = await fetch(caminho, { method: metodo, headers: { ...cabecalhos, ...(corpo && { 'content-type': 'application/json' }) }, body: corpo && JSON.stringify(corpo) });
    const texto = await http.text();
    r = { status: http.status, corpo: texto ? JSON.parse(texto) : null, agora: http.headers.get('x-lab-agora') };
  } else {
    const interno = await (await local)({ metodo, caminho, cabecalhos, corpo });
    r = { status: interno.status, corpo: interno.corpo, agora: interno.cabecalhos['x-lab-agora'] };
  }
  if (r.agora) diferenca = Number(r.agora) - Math.floor(Date.now() / 1000);
  return { ...r, pedido: { metodo, caminho, token, corpo } };
}

const CONTAS = {
  ana: { email: 'ana@lab.test', senha: 'Ana@2026' },
  bruno: { email: 'bruno@lab.test', senha: 'Bruno@2026' },
  clara: { email: 'clara@lab.test', senha: 'Clara@2026' },
};
async function entrar(conta) {
  const r = await api('POST', '/api/auth/login', { corpo: CONTAS[conta] });
  if (r.status !== 200) throw new Error('login recusado');
  return r.corpo;
}

// ---------- leitura e adulteração do token ----------
const ler = (parte) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(parte.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
const escrever = (obj) => btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function trocar(token, { cabecalho, conteudo, assinatura }) {
  const [c, p, a] = token.split('.');
  return [cabecalho ? escrever(cabecalho) : c, conteudo ? escrever({ ...ler(p), ...conteudo }) : p, assinatura ?? a].join('.');
}

// ---------- selo e documento ----------
const selo = criarSelo($('.selo'));
let sessao = null; // { accessToken, refreshToken, exp, estado }
const TEXTOS = {
  vazio: ['--', 'Nenhum token'],
  vencido: ['0 s', 'Token vencido'],
  encerrado: ['Fim', 'Sessão encerrada'],
  falsificado: ['Falso', 'Assinatura não confere'],
};

function mostrarToken(tokens, estado = 'ativo', alteradas = []) {
  const partes = tokens.accessToken.split('.');
  const conteudo = ler(partes[1]);
  sessao = { ...tokens, exp: conteudo.exp, estado };
  ['cabecalho', 'conteudo', 'assinatura'].forEach((nome, i) => {
    const codigo = cy(`token-${nome}`);
    codigo.textContent = partes[i] || '(apagada)';
    codigo.parentElement.classList.toggle('quebrada', alteradas.includes(nome));
  });
  const algoritmo = ler(partes[0]).alg;
  cy('lido-cabecalho').textContent = algoritmo === 'none' ? 'Diz que não há assinatura (none).' : `Assinado com ${algoritmo}.`;
  cy('lido-conteudo').textContent = `Pessoa ${conteudo.sub}, papel ${conteudo.papel}, vale ${VALIDADE_ACESSO} segundos.`;
  cy('lido-assinatura').textContent = estado === 'falsificado' ? 'Não combina com o resto do token.' : 'Combina com as outras duas partes.';
  atualizar();
}
function encerrar() {
  if (sessao) sessao.estado = 'encerrado';
  atualizar();
}
function atualizar() {
  let estado = sessao?.estado ?? 'vazio';
  const resta = sessao ? Math.max(0, sessao.exp - (Date.now() / 1000 + diferenca)) : 0;
  if (estado === 'ativo' && resta <= 0) estado = 'vencido';
  const [numero, frase] = estado === 'ativo' ? [`${Math.min(VALIDADE_ACESSO, Math.ceil(resta))} s`, 'Token válido'] : TEXTOS[estado];
  $('.selo').dataset.estado = estado;
  cy('contagem').textContent = numero;
  if (cy('estado').textContent !== frase) cy('estado').textContent = frase; // o leitor de tela só fala quando muda
  selo.definir({
    vida: estado === 'ativo' ? Math.min(1, resta / VALIDADE_ACESSO) : 0,
    quebra: estado === 'falsificado' ? 1 : 0,
    brilho: estado === 'ativo' || estado === 'falsificado' ? 1 : estado === 'vazio' ? 0.6 : 0.12,
  });
  $('#renovar').disabled = !sessao?.refreshToken || !['ativo', 'vencido'].includes(estado);
  $('#sair').disabled = estado !== 'ativo';
}
setInterval(atualizar, 250);

// ---------- ataques ----------
const ATAQUES = [
  { id: 'sem-token', nome: 'Entrar sem token', descricao: 'Pede os dados da conta sem provar quem é.', espera: 401,
    rodar: () => api('GET', '/api/auth/eu') },
  { id: 'vencido', nome: 'Usar um token vencido', descricao: 'Adianta o relógio da API em 30 segundos e insiste.', espera: 401,
    async rodar(t) {
      await api('POST', '/api/teste/relogio', { corpo: { segundos: VALIDADE_ACESSO } });
      return api('GET', '/api/auth/eu', { token: t.accessToken });
    } },
  { id: 'alterado', nome: 'Virar administradora', descricao: 'Troca o papel dentro do token e mantém a assinatura antiga.', espera: 401,
    rodar(t) {
      const token = trocar(t.accessToken, { conteudo: { papel: 'admin' } });
      mostrarToken({ accessToken: token }, 'falsificado', ['conteudo']);
      return api('GET', '/api/admin/usuarios', { token });
    } },
  { id: 'sem-assinatura', nome: 'Apagar a assinatura', descricao: 'Declara que o token não usa assinatura (alg: none).', espera: 401,
    rodar(t) {
      const token = trocar(t.accessToken, { cabecalho: { alg: 'none', typ: 'JWT' }, assinatura: '' });
      mostrarToken({ accessToken: token }, 'falsificado', ['cabecalho', 'assinatura']);
      return api('GET', '/api/auth/eu', { token });
    } },
  { id: 'outra-pessoa', nome: 'Abrir o cofre de outra pessoa', descricao: 'Ana usa o próprio token para ler o cofre do Bruno.', espera: 403,
    rodar: (t) => api('GET', '/api/cofres/2', { token: t.accessToken }) },
  { id: 'area-admin', nome: 'Entrar na área restrita', descricao: 'Uma cliente pede a lista de todos os usuários.', espera: 403,
    rodar: (t) => api('GET', '/api/admin/usuarios', { token: t.accessToken }) },
  { id: 'depois-de-sair', nome: 'Voltar depois de sair', descricao: 'Sai da conta e usa de novo o mesmo token.', espera: 401,
    async rodar(t) {
      await api('POST', '/api/auth/sair', { token: t.accessToken });
      encerrar();
      return api('GET', '/api/auth/eu', { token: t.accessToken });
    } },
  { id: 'renovacao-repetida', nome: 'Repetir a renovação', descricao: 'Usa duas vezes o mesmo token de renovação.', espera: 401,
    async rodar(t) {
      const corpo = { refreshToken: t.refreshToken };
      await api('POST', '/api/auth/renovar', { corpo });
      const r = await api('POST', '/api/auth/renovar', { corpo });
      if (r.status === 401) encerrar();
      return r;
    } },
];
const ICONES = {
  barrado: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>Barrado',
  passou: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.01"/></svg>Passou',
};

$('#lista').innerHTML = ATAQUES.map((a) => `<li><button type="button" aria-pressed="false" data-cy="ataque-${a.id}" data-id="${a.id}">${a.nome}<small>${a.descricao}</small><span class="veredito">Rodar</span></button></li>`).join('');
for (const [id, texto] of Object.entries(DEFEITOS)) $('#defeito').add(new Option(texto, id));

const colorir = (token) => token.split('.').map((p, i) => `<span class="${'abc'[i]}">${escapar(p)}</span>`).join('.');
const abreviar = (corpo) => Object.fromEntries(Object.entries(corpo).map(([k, v]) => [k, typeof v === 'string' && v.length > 24 ? `${v.slice(0, 12)}…` : v]));

function mostrarResposta(ataque, r, barrado) {
  const { metodo, caminho, token, corpo } = r.pedido;
  const linhas = [`${metodo} ${escapar(caminho)}`];
  if (token) linhas.push(`Authorization: Bearer ${colorir(token)}`);
  else if (!corpo) linhas.push('(sem Authorization)');
  if (corpo) linhas.push(escapar(JSON.stringify(abreviar(corpo), null, 2)));
  const resposta = r.corpo?.accessToken ? abreviar(r.corpo) : r.corpo;
  cy('visor').innerHTML = `<h3>Pedido</h3><pre>${linhas.join('\n')}</pre>
    <h3>Resposta</h3><p class="status ${barrado ? 'barrado' : 'passou'}" data-cy="status">${r.status}</p><pre>${escapar(JSON.stringify(resposta, null, 2))}</pre>
    <p class="explica">${barrado ? `A API recusou com ${ataque.espera}, como deveria.` : `A API devia recusar com ${ataque.espera}, mas aceitou.`}</p>`;
}

async function rodar(ataque) {
  const botao = $(`[data-id="${ataque.id}"]`);
  document.querySelectorAll('#lista button').forEach((b) => b.setAttribute('aria-pressed', b === botao));
  const tokens = await entrar('ana');
  mostrarToken(tokens);
  const r = await ataque.rodar(tokens);
  const barrado = r.status === ataque.espera;
  atualizar();
  mostrarResposta(ataque, r, barrado);
  const veredito = botao.querySelector('.veredito');
  veredito.className = `veredito ${barrado ? 'barrado' : 'passou'}`;
  veredito.innerHTML = ICONES[barrado ? 'barrado' : 'passou'];
  return barrado;
}
function limpar() {
  document.querySelectorAll('.veredito').forEach((v) => {
    v.className = 'veredito';
    v.textContent = 'Rodar';
  });
  cy('placar').textContent = '';
}

// Uma ação por vez: duas ao mesmo tempo misturariam sessões e relógio.
let ocupado = false;
async function exclusivo(tarefa) {
  if (ocupado) return;
  ocupado = true;
  $('#todos').disabled = $('#defeito').disabled = $('#entrar').disabled = true;
  try {
    await tarefa();
  } catch {
    cy('placar').textContent = 'A API não respondeu como esperado. Recarregue a página e tente de novo.';
  } finally {
    ocupado = false;
    $('#todos').disabled = $('#defeito').disabled = $('#entrar').disabled = false;
  }
}

$('#entrar').onclick = () => exclusivo(async () => mostrarToken(await entrar($('input[name=conta]:checked').value)));
$('#renovar').onclick = () => exclusivo(async () => {
  const r = await api('POST', '/api/auth/renovar', { corpo: { refreshToken: sessao.refreshToken } });
  if (r.status === 200) mostrarToken(r.corpo);
  else encerrar();
});
$('#sair').onclick = () => exclusivo(async () => {
  await api('POST', '/api/auth/sair', { token: sessao.accessToken });
  encerrar();
});
$('#lista').onclick = (e) => {
  const id = e.target.closest('button')?.dataset.id;
  if (id) exclusivo(async () => {
    cy('placar').textContent = '';
    await rodar(ATAQUES.find((a) => a.id === id));
  });
};
$('#todos').onclick = () => exclusivo(async () => {
  limpar();
  let passaram = 0;
  for (const a of ATAQUES) {
    if (!(await rodar(a))) passaram++;
    await new Promise((ok) => setTimeout(ok, semMovimento() ? 0 : 420));
  }
  cy('placar').textContent = passaram
    ? `${passaram} dos 8 ataques ${passaram === 1 ? 'passou' : 'passaram'}. Os testes em Cypress encontram este defeito.`
    : 'Os 8 ataques foram barrados.';
});
$('#defeito').onchange = (e) => exclusivo(async () => {
  limpar();
  await api('POST', '/api/teste/defeito', { corpo: { defeito: e.target.value || null } });
});
$('#defeito').value = '';
if (comServidor) api('POST', '/api/teste/defeito', { corpo: { defeito: null } }).catch(() => {});

// ---------- resultados da última execução ----------
fetch('resultado.json').then((r) => r.json()).then((d) => {
  const achados = d.defeitos.filter((x) => x.reprovados > 0).length;
  const numeros = [
    [`${d.cypress.passaram}/${d.cypress.total}`, 'testes em Cypress aprovados'],
    [`${d.unidade.passaram}/${d.unidade.total}`, 'testes de unidade aprovados'],
    [`${achados}/${d.defeitos.length}`, 'defeitos encontrados'],
  ];
  $('#numeros').innerHTML = numeros.map(([n, t]) => `<div><dt>${t}</dt><dd>${n}</dd></div>`).join('');
  $('#defeitos').innerHTML = d.defeitos.map((x) => `<tr><td>${escapar(x.descricao)}</td><td>${x.reprovados} de ${x.total}</td></tr>`).join('');
  const quando = new Date(d.geradoEm).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  $('#origem').innerHTML = `Última execução: ${quando}.${d.execucao ? ` <a href="${escapar(d.execucao)}">Ver no GitHub Actions</a> ou <a href="relatorio/index.html">abrir o relatório do Cypress</a>.` : ''}`;
}).catch(() => {
  $('#origem').textContent = 'Os resultados não carregaram. Veja a última execução no GitHub.';
});

$('#modo').textContent = comServidor ? 'Ligado à API por HTTP.' : 'Nesta demonstração, as regras da API rodam no seu navegador.';
atualizar();

// Todo pedido à API passa por aqui.
// log: false impede o Cypress de gravar o cabeçalho Authorization. No lugar, vai só o método e o caminho.
Cypress.Commands.add('api', ({ metodo = 'GET', caminho, token, corpo, cabecalhos = {} }) => {
  Cypress.log({ name: 'api', message: `${metodo} ${caminho}${token ? ' (com token)' : ''}` });
  return cy.request({
    method: metodo,
    url: caminho,
    body: corpo,
    headers: { ...cabecalhos, ...(token && { Authorization: `Bearer ${token}` }) },
    failOnStatusCode: false,
    log: false,
  });
});

/** Entra na conta e devolve { accessToken, refreshToken, ... }. */
Cypress.Commands.add('entrar', (apelido) =>
  cy.fixture('usuarios', { log: false }).then((usuarios) => {
    const { email, senha } = usuarios[apelido];
    return cy.api({ metodo: 'POST', caminho: '/api/auth/login', corpo: { email, senha } }).then((r) => {
      if (r.status !== 200) throw new Error(`Login de ${apelido} falhou com status ${r.status}`);
      return r.body;
    });
  })
);

Cypress.Commands.add('renovar', (refreshToken) => cy.api({ metodo: 'POST', caminho: '/api/auth/renovar', corpo: { refreshToken } }));

/** Adianta o relógio da API. Evita esperar 30 segundos de verdade. */
Cypress.Commands.add('adiantar', (segundos) => cy.api({ metodo: 'POST', caminho: '/api/teste/relogio', corpo: { segundos } }));

/**
 * Faz o pedido com a sessão. Se o token venceu, renova uma vez, guarda os tokens novos na sessão e repete.
 * É o que um aplicativo de verdade faz sem a pessoa perceber.
 */
Cypress.Commands.add('apiComSessao', (sessao, pedido) =>
  cy.api({ ...pedido, token: sessao.accessToken }).then((r) => {
    if (r.status !== 401 || r.body.erro.codigo !== 'TOKEN_EXPIRADO') return r;
    return cy.renovar(sessao.refreshToken).then((nova) => {
      if (nova.status !== 200) throw new Error(`A renovação falhou: ${nova.body.erro.codigo}`);
      Object.assign(sessao, nova.body);
      return cy.api({ ...pedido, token: sessao.accessToken });
    });
  })
);

/** Confere status e código do erro. O código é estável, a mensagem pode mudar. */
Cypress.Commands.add('deveRecusar', { prevSubject: true }, (r, status, codigo) => {
  expect(r.status, 'status').to.eq(status);
  expect(r.body.erro.codigo, 'código do erro').to.eq(codigo);
  return cy.wrap(r, { log: false });
});

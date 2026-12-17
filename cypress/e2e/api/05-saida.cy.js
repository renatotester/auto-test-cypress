const eu = (token) => cy.api({ caminho: '/api/auth/eu', token });
const sair = (token) => cy.api({ metodo: 'POST', caminho: '/api/auth/sair', token });

describe('Sair da conta', () => {
  it('CT-28 · depois de sair, o token deixa de funcionar na hora', () => {
    cy.entrar('ana').then(({ accessToken }) => {
      sair(accessToken).its('status').should('eq', 204);
      eu(accessToken).deveRecusar(401, 'SESSAO_ENCERRADA');
    });
  });

  it('CT-29 · depois de sair, também não dá para renovar', () => {
    cy.entrar('ana').then(({ accessToken, refreshToken }) => {
      sair(accessToken);
      cy.renovar(refreshToken).deveRecusar(401, 'SESSAO_ENCERRADA');
    });
  });

  it('CT-30 · sair no celular não derruba o computador', () => {
    cy.entrar('ana').then((celular) => {
      cy.entrar('ana').then((computador) => {
        sair(celular.accessToken);
        eu(computador.accessToken).its('status').should('eq', 200);
      });
    });
  });
});

describe('Cuidados com as respostas', () => {
  it('CT-31 · respostas com token não ficam guardadas em cache', () => {
    cy.api({ metodo: 'POST', caminho: '/api/auth/login', corpo: { email: 'ana@lab.test', senha: 'Ana@2026' } }).then((r) => {
      expect(r.headers['cache-control']).to.eq('no-store');
      expect(r.headers['x-content-type-options']).to.eq('nosniff');
    });
  });

  it('CT-32 · rota certa com método errado responde 405 e diz qual usar', () => {
    cy.api({ caminho: '/api/auth/login' }).deveRecusar(405, 'METODO_NAO_PERMITIDO').its('headers.allow').should('eq', 'POST');
  });
});

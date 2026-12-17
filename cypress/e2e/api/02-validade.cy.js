const eu = (token) => cy.api({ caminho: '/api/auth/eu', token });

describe('Validade do token', () => {
  it('CT-12 · perto do limite, o token ainda vale', () => {
    cy.entrar('ana').then(({ accessToken }) => {
      cy.adiantar(27); // folga de 3 s para o tempo real que o próprio teste gasta
      eu(accessToken).its('status').should('eq', 200);
    });
  });

  it('CT-13 · aos 30 segundos, o token é recusado', () => {
    cy.entrar('ana').then(({ accessToken }) => {
      cy.adiantar(30);
      eu(accessToken).deveRecusar(401, 'TOKEN_EXPIRADO');
    });
  });
});

describe('Renovação', () => {
  it('CT-14 · token vencido é renovado sozinho e o pedido continua', () => {
    cy.entrar('ana').then((sessao) => {
      const antigo = sessao.accessToken;
      cy.adiantar(31);
      cy.apiComSessao(sessao, { caminho: '/api/cofres/1' }).then((r) => {
        expect(r.status).to.eq(200);
        expect(r.body.dono).to.eq('Ana');
        expect(sessao.accessToken === antigo, 'continua com o token antigo').to.eq(false);
      });
    });
  });

  it('CT-15 · a sessão aguenta três vencimentos seguidos', () => {
    cy.entrar('ana').then((sessao) => {
      Cypress._.times(3, () => {
        cy.adiantar(31);
        cy.apiComSessao(sessao, { caminho: '/api/auth/eu' }).its('status').should('eq', 200);
      });
    });
  });

  it('CT-16 · repetir um token de renovação encerra a sessão inteira', () => {
    cy.entrar('ana').then(({ refreshToken }) => {
      cy.renovar(refreshToken).then(({ body: nova }) => {
        cy.renovar(refreshToken).deveRecusar(401, 'RENOVACAO_REUTILIZADA');
        // Quem roubou e quem foi roubado perdem o acesso: a pessoa entra de novo e o ladrão fica de fora.
        eu(nova.accessToken).deveRecusar(401, 'SESSAO_ENCERRADA');
        cy.renovar(nova.refreshToken).deveRecusar(401, 'SESSAO_ENCERRADA');
      });
    });
  });

  it('CT-17 · depois de 5 minutos sem uso, é preciso entrar de novo', () => {
    cy.entrar('ana').then(({ refreshToken }) => {
      cy.adiantar(300);
      cy.renovar(refreshToken).deveRecusar(401, 'RENOVACAO_EXPIRADA');
    });
  });

  it('CT-18 · o token de acesso não serve para renovar', () => {
    cy.entrar('ana').then(({ accessToken }) => cy.renovar(accessToken).deveRecusar(401, 'RENOVACAO_INVALIDA'));
  });

  it('CT-19 · o token de renovação não serve para acessar', () => {
    cy.entrar('ana').then(({ refreshToken }) => eu(refreshToken).deveRecusar(401, 'TOKEN_INVALIDO'));
  });
});

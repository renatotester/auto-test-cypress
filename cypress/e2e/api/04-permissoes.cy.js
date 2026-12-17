describe('Permissões (tabela de decisão)', () => {
  const tabela = [
    // quem, caminho, status esperado
    ['ana', '/api/cofres/1', 200],
    ['ana', '/api/cofres/2', 403],
    ['bruno', '/api/cofres/2', 200],
    ['bruno', '/api/cofres/1', 403],
    ['clara', '/api/cofres/1', 200],
    ['clara', '/api/cofres/2', 200],
    ['ana', '/api/admin/usuarios', 403],
    ['bruno', '/api/admin/usuarios', 403],
    ['clara', '/api/admin/usuarios', 200],
  ];
  tabela.forEach(([quem, caminho, status]) => {
    it(`CT-24 · ${quem} em ${caminho}: ${status}`, () => {
      cy.entrar(quem).then(({ accessToken }) => cy.api({ caminho, token: accessToken }).its('status').should('eq', status));
    });
  });

  it('CT-25 · cliente não descobre quais cofres existem', () => {
    cy.entrar('ana').then(({ accessToken }) => {
      cy.api({ caminho: '/api/cofres/2', token: accessToken }).then((existe) => {
        cy.api({ caminho: '/api/cofres/999', token: accessToken }).then((naoExiste) => {
          expect([naoExiste.status, naoExiste.body]).to.deep.eq([existe.status, existe.body]);
        });
      });
    });
  });

  it('CT-26 · para a administradora, um cofre que não existe responde 404', () => {
    cy.entrar('clara').then(({ accessToken }) => cy.api({ caminho: '/api/cofres/999', token: accessToken }).deveRecusar(404, 'NAO_ENCONTRADO'));
  });

  it('CT-27 · a lista de usuários não mostra senha, hash nem sal', () => {
    cy.entrar('clara').then(({ accessToken }) =>
      cy.api({ caminho: '/api/admin/usuarios', token: accessToken }).its('body').then((lista) => {
        expect(lista).to.have.length(3);
        lista.forEach((u) => expect(u).to.have.all.keys('id', 'nome', 'email', 'papel'));
      })
    );
  });
});

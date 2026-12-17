const dado = (nome, opcoes) => cy.get(`[data-cy="${nome}"]`, opcoes);
const ATAQUES = {
  'sem-token': 401, vencido: 401, alterado: 401, 'sem-assinatura': 401,
  'outra-pessoa': 403, 'area-admin': 403, 'depois-de-sair': 401, 'renovacao-repetida': 401,
};

describe('Tela do laboratório', () => {
  beforeEach(() => {
    cy.visit('/');
    dado('modo').should('contain', 'HTTP');
  });

  it('CT-33 · entrar mostra o token e começa a contagem', () => {
    dado('estado').should('have.text', 'Nenhum token');
    dado('entrar').click();
    dado('estado').should('have.text', 'Token válido');
    dado('lido-conteudo').should('contain', 'papel cliente');
    dado('contagem').invoke('text').should('match', /^(30|2\d) s$/);
  });

  it('CT-34 · o token vence na tela e volta a valer depois de renovar', () => {
    dado('entrar').click();
    dado('estado').should('have.text', 'Token válido');
    dado('ataque-vencido').click(); // este ataque adianta o relógio da API
    dado('estado').should('have.text', 'Token vencido');
    dado('renovar').click();
    dado('estado').should('have.text', 'Token válido');
  });

  it('CT-35 · sair encerra a sessão e desliga os botões', () => {
    dado('entrar').click();
    dado('sair').click();
    dado('estado').should('have.text', 'Sessão encerrada');
    dado('sair').should('be.disabled');
    dado('renovar').should('be.disabled');
  });

  Object.entries(ATAQUES).forEach(([id, status]) => {
    it(`CT-36 · ataque "${id}" é barrado com ${status}`, () => {
      dado(`ataque-${id}`).click().should('contain', 'Barrado');
      dado('status').should('have.text', String(status));
    });
  });

  it('CT-37 · com um defeito ligado, a tela avisa que o ataque passou', () => {
    dado('defeito').select('dono');
    dado('todos').should('be.enabled').click();
    dado('placar', { timeout: 30000 }).should('contain', '1 dos 8 ataques passou');
    dado('ataque-outra-pessoa').should('contain', 'Passou');
    dado('ataque-area-admin').should('contain', 'Barrado');
  });

  it('CT-38 · se a API cair, a tela explica o que fazer', () => {
    cy.intercept('POST', '/api/auth/login', { forceNetworkError: true });
    dado('entrar').click();
    dado('placar').should('contain', 'Recarregue a página');
    dado('entrar').should('be.enabled');
  });

  it('CT-39 · no celular, nada passa da largura da tela', () => {
    cy.viewport(320, 640);
    dado('ataque-alterado').click().should('contain', 'Barrado');
    cy.document().its('documentElement').should((d) => expect(d.scrollWidth).to.be.at.most(320));
  });

  it('CT-40 · sem problemas de acessibilidade (axe, WCAG 2.2 AA)', () => {
    dado('ataque-alterado').click().should('contain', 'Barrado');
    cy.readFile('node_modules/axe-core/axe.min.js', { log: false }).then((axe) => {
      cy.window().then(async (w) => {
        w.eval(axe);
        const { violations } = await w.axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] });
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).to.deep.eq([]);
      });
    });
  });
});

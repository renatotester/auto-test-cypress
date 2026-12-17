import 'cypress-mochawesome-reporter/register';
import './comandos';

// Cada teste começa do zero: sem sessões, sem bloqueios e com o relógio certo.
beforeEach(() => {
  cy.api({ metodo: 'POST', caminho: '/api/teste/reiniciar' }).its('status', { log: false }).should('eq', 204);
});

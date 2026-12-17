import { adulterar, assinarCom } from '../../support/token';

const eu = (token) => cy.api({ caminho: '/api/auth/eu', token });

describe('Falsificação do token', () => {
  const falsos = [
    ['troca de papel para admin', (t) => adulterar(t, { conteudo: { papel: 'admin' } })],
    ['troca de pessoa', (t) => adulterar(t, { conteudo: { sub: 2 } })],
    ['validade esticada', (t) => adulterar(t, { conteudo: { exp: 9999999999 } })],
    ['algoritmo none, sem assinatura', (t) => adulterar(t, { cabecalho: { alg: 'none' }, assinatura: '' })],
    ['algoritmo NONE em maiúsculas', (t) => adulterar(t, { cabecalho: { alg: 'NONE' }, assinatura: '' })],
    ['assinatura inventada', (t) => adulterar(t, { assinatura: 'A'.repeat(43) })],
    ['assinado com outro segredo', (t) => assinarCom('segredo-do-invasor', t)],
  ];
  falsos.forEach(([nome, falsificar]) => {
    it(`CT-20 · ${nome}: recusado`, () => {
      cy.entrar('ana')
        .then(({ accessToken }) => falsificar(accessToken))
        .then((falso) => eu(falso).deveRecusar(401, 'TOKEN_INVALIDO'));
    });
  });

  ['abc', 'a.b.c', 'a.b', '....'].forEach((lixo) => {
    it(`CT-21 · texto que não é token ("${lixo}") responde 401, não 500`, () => {
      eu(lixo).deveRecusar(401, 'TOKEN_INVALIDO');
    });
  });

  it('CT-22 · sem token: recusado, e a API diz qual autenticação espera', () => {
    eu().deveRecusar(401, 'TOKEN_AUSENTE').its('headers.www-authenticate').should('eq', 'Bearer');
  });

  it('CT-23 · token enviado sem a palavra Bearer: recusado', () => {
    cy.entrar('ana').then(({ accessToken }) =>
      cy.api({ caminho: '/api/auth/eu', cabecalhos: { Authorization: accessToken } }).deveRecusar(401, 'TOKEN_AUSENTE')
    );
  });
});

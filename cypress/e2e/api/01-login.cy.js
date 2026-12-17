import { lerToken } from '../../support/token';

const login = (corpo) => cy.api({ metodo: 'POST', caminho: '/api/auth/login', corpo });

describe('Login', () => {
  it('CT-01 · login correto devolve os dois tokens e a validade', () => {
    cy.entrar('ana').then((corpo) => {
      expect(corpo).to.have.all.keys('tokenType', 'accessToken', 'expiresIn', 'refreshToken');
      expect(corpo.tokenType).to.eq('Bearer');
      expect(corpo.expiresIn).to.eq(30);
      expect(corpo.accessToken.split('.').length, 'partes do token').to.eq(3);
    });
  });

  it('CT-02 · o token diz quem é a pessoa, o papel e até quando vale', () => {
    cy.entrar('clara').then(({ accessToken }) => {
      const { cabecalho, conteudo } = lerToken(accessToken);
      expect(cabecalho).to.deep.eq({ alg: 'HS256', typ: 'JWT' });
      expect(conteudo).to.include({ sub: 3, papel: 'admin' });
      expect(conteudo.exp - conteudo.iat).to.eq(30);
    });
  });

  it('CT-03 · o token não carrega e-mail nem senha', () => {
    // Qualquer pessoa consegue ler o conteúdo de um JWT: ele é assinado, não criptografado.
    cy.entrar('ana').then(({ accessToken }) => {
      expect(lerToken(accessToken).conteudo).to.have.all.keys('sub', 'papel', 'sid', 'jti', 'iat', 'exp');
    });
  });

  it('CT-04 · aceita o e-mail com espaços e maiúsculas', () => {
    login({ email: '  ANA@Lab.Test ', senha: 'Ana@2026' }).its('status').should('eq', 200);
  });

  const invalidos = [
    ['sem e-mail', { senha: 'Ana@2026' }, 'email'],
    ['sem senha', { email: 'ana@lab.test' }, 'senha'],
    ['campos vazios', { email: '', senha: '' }, 'email, senha'],
    ['só espaços no e-mail', { email: '   ', senha: 'Ana@2026' }, 'email'],
    ['senha em número', { email: 'ana@lab.test', senha: 12345678 }, 'senha'],
  ];
  invalidos.forEach(([nome, corpo, campos]) => {
    it(`CT-05 · ${nome}: responde 400 e diz o que falta`, () => {
      login(corpo).deveRecusar(400, 'CAMPO_OBRIGATORIO').its('body.erro.mensagem').should('eq', `Preencha: ${campos}.`);
    });
  });

  it('CT-06 · JSON quebrado responde 400, não 500', () => {
    cy.api({ metodo: 'POST', caminho: '/api/auth/login', corpo: '{"email": ', cabecalhos: { 'content-type': 'application/json' } }).deveRecusar(400, 'JSON_INVALIDO');
  });

  it('CT-07 · a resposta não revela se o e-mail tem conta', () => {
    login({ email: 'ana@lab.test', senha: 'errada' }).deveRecusar(401, 'CREDENCIAL_INVALIDA').then((existe) => {
      login({ email: 'ninguem@lab.test', senha: 'errada' }).then((naoExiste) => {
        expect(naoExiste.status).to.eq(existe.status);
        expect(naoExiste.body).to.deep.eq(existe.body);
      });
    });
  });
});

describe('Bloqueio por tentativas', () => {
  const errar = (vezes) => Cypress._.times(vezes, () => login({ email: 'ana@lab.test', senha: 'errada' }).deveRecusar(401, 'CREDENCIAL_INVALIDA'));

  it('CT-08 · com 4 erros, a senha certa ainda entra', () => {
    errar(4);
    cy.entrar('ana');
  });

  it('CT-09 · com 5 erros, até a senha certa é recusada', () => {
    errar(5);
    login({ email: 'ana@lab.test', senha: 'Ana@2026' }).deveRecusar(429, 'MUITAS_TENTATIVAS').then((r) => {
      expect(Number(r.headers['retry-after'])).to.be.within(58, 60);
    });
  });

  it('CT-10 · o bloqueio termina depois de 60 segundos', () => {
    errar(5);
    cy.adiantar(60);
    cy.entrar('ana');
  });

  it('CT-11 · o bloqueio de uma conta não atinge as outras', () => {
    errar(5);
    cy.entrar('bruno');
  });
});

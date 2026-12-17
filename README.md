# Auto Test Cypress

[![Testes](https://github.com/renatotester/auto-test-cypress/actions/workflows/testes.yml/badge.svg)](https://github.com/renatotester/auto-test-cypress/actions/workflows/testes.yml)

Testes automatizados com **Cypress** para uma API com login por token. Eles conferem se a API recusa tokens vencidos, falsificados ou usados por quem não tem permissão.

**[Abrir a demonstração](https://renatotester.github.io/auto-test-cypress/)** · [Relatório do Cypress](https://renatotester.github.io/auto-test-cypress/relatorio/index.html) · [Casos de teste](docs/CASOS-DE-TESTE.md)

[![Tela do projeto: selo de segurança que mostra quanto tempo falta para o token vencer](public/capa.png)](https://renatotester.github.io/auto-test-cypress/)

## O problema

Depois do login, a API entrega um token: um documento assinado que prova quem é a pessoa. Se a API não conferir bem esse documento, alguém pode entrar na conta de outra pessoa ou virar administrador.

## O que é testado

| Área | Exemplos |
|---|---|
| Login | Campo que falta, JSON quebrado, bloqueio depois de 5 erros, resposta que não revela quem tem conta |
| Validade | Token vence aos 30 segundos e é renovado sozinho no meio do teste |
| Falsificação | Papel trocado para admin, `alg: none`, assinatura inventada, outro segredo |
| Permissões | Tabela de decisão com 3 pessoas e 3 recursos |
| Saída | Token deixa de funcionar na hora, sem derrubar outros aparelhos |
| Tela | Oito ataques, celular de 320 px, queda da API e acessibilidade (axe, WCAG 2.2 AA) |

São 68 testes em Cypress (53 de API e 15 de tela) e 13 de unidade.

## Como sei que os testes funcionam

O pipeline liga seis defeitos na API, um por vez, e roda os testes de API de novo. Cada defeito precisa fazer pelo menos um teste reprovar. Se algum passar sem ser notado, nada é publicado.

| Defeito ligado | Testes que reprovaram |
|---|---|
| Não confere a validade do token | 2 |
| Não confere a assinatura | 7 |
| Não confere de quem é o cofre | 3 |
| Não confere se é administradora | 2 |
| Sair não cancela o token | 2 |
| Token de renovação vale mais de uma vez | 1 |

## Decisões

- **O relógio é adiantado, não esperado.** Uma rota que só existe no modo de teste soma segundos ao relógio da API. Testar o vencimento leva milissegundos, sem `cy.wait(30000)`.
- **O token fica fora dos registros.** O comando `cy.api` usa `log: false` e mostra só o método e o caminho. Depois, um script procura tokens no HTML e no JSON do relatório antes de publicar. Ele não lê imagens de tela.
- **Segundo exato na unidade, comportamento no Cypress.** Os limites de 29 e 30 segundos são testados com relógio falso. No Cypress, há folga para o tempo real que o teste gasta.
- **Cada teste começa do zero** e pode rodar sozinho, em qualquer ordem.

## Como rodar

Precisa do Node.js 22.13 ou mais novo.

```bash
npm install
npx cypress install
npm start               # abre em http://localhost:4100
```

Em outro terminal, com a API ligada:

```bash
npm run cy:open         # Cypress com janela
```

Estes comandos ligam a API sozinhos. Desligue o `npm start` antes do `test:e2e`:

```bash
npm test                # testes de unidade
npm run test:e2e        # Cypress sem janela
npm run test:defeitos   # prova dos seis defeitos
```

## Onde está cada coisa

```
public/nucleo/cofre.js     regras da API: login, token, renovação e permissões
public/                    tela do laboratório
src/servidor.js            servidor HTTP em Node, sem framework
cypress/e2e/api            testes de API
cypress/e2e/tela           testes de tela
cypress/support            comandos próprios (cy.entrar, cy.adiantar, cy.apiComSessao)
scripts/                   prova de defeitos e busca de tokens nos relatórios
```

## Limites

É um laboratório de testes, não uma biblioteca de login. Os dados ficam na memória, as contas são fictícias e as senhas estão no código de propósito. Na demonstração do GitHub Pages, as regras da API rodam no navegador. Os testes com Cypress usam a API de verdade, por HTTP.

## Licença

[MIT](LICENSE). As fontes têm licença própria, em [public/fontes/LICENCAS.txt](public/fontes/LICENCAS.txt).

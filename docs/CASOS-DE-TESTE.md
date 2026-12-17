# Casos de teste

Casos com mais de uma variação (CT-05, CT-20, CT-21, CT-24 e CT-36) usam uma lista de dados: o mesmo teste roda uma vez para cada linha.

| Caso | O que confere | Técnica | Resultado esperado |
|---|---|---|---|
| CT-01 a CT-03 | Formato e conteúdo do token | Contrato | Só os campos previstos, sem e-mail nem senha |
| CT-04 | E-mail com espaços e maiúsculas | Partição de equivalência | 200 |
| CT-05 | Campos que faltam ou inválidos | Partição de equivalência | 400, com o nome do campo |
| CT-06 | JSON quebrado | Teste negativo | 400 |
| CT-07 | E-mail com e sem conta | Segurança (enumeração) | Respostas iguais |
| CT-08 a CT-11 | Bloqueio por tentativas | Valor-limite (4 e 5 erros) | 429 no limite, só naquela conta |
| CT-12 e CT-13 | Vencimento do token | Valor-limite | 200 antes, 401 aos 30 s |
| CT-14 e CT-15 | Renovação automática | Transição de estado | O pedido continua com token novo |
| CT-16 | Token de renovação repetido | Segurança | 401 e sessão encerrada |
| CT-17 | Renovação depois de 5 minutos | Valor-limite | 401 |
| CT-18 e CT-19 | Um token no lugar do outro | Teste negativo | 401 |
| CT-20 a CT-23 | Tokens falsos, lixo e cabeçalho errado | Segurança | 401, nunca 500 |
| CT-24 | Quem pode abrir o quê | Tabela de decisão | 200 ou 403 |
| CT-25 | Cofre alheio e cofre que não existe | Segurança | Respostas iguais |
| CT-26 e CT-27 | Visão da administradora | Contrato | 404, e lista sem senha, hash ou sal |
| CT-28 a CT-30 | Sair da conta | Transição de estado | Token cancelado, outros aparelhos seguem |
| CT-31 e CT-32 | Cabeçalhos e método errado | Contrato | `no-store` e 405 |
| CT-33 a CT-35 | Entrar, vencer, renovar e sair na tela | Transição de estado | A tela acompanha o estado do token |
| CT-36 | Oito ataques pela tela | Lista de dados | Todos barrados |
| CT-37 | Defeito ligado pela tela | Teste do teste | A tela mostra que o ataque passou |
| CT-38 | API fora do ar | Teste negativo | Mensagem que diz o que fazer |
| CT-39 | Tela de 320 px | Responsividade | Sem rolagem lateral |
| CT-40 | Acessibilidade | axe, WCAG 2.2 AA | Nenhum problema |

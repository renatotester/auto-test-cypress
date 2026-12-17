// Prova de que os testes funcionam: liga um defeito por vez e exige que o Cypress reprove.
// Se algum defeito passar sem ser notado, este script termina com erro e o pipeline para.
import fs from 'node:fs';
import { DEFEITOS } from '../public/nucleo/cofre.js';
import { ligar, rodar } from './servidor-temporario.js';

const PORTA = 4101;
const resultado = [];
fs.rmSync('relatorios/defeitos', { recursive: true, force: true });

for (const [defeito, descricao] of Object.entries(DEFEITOS)) {
  const pasta = `relatorios/defeitos/${defeito}`;
  const desligar = await ligar({ porta: PORTA, defeito });
  await rodar(['cypress', 'run', '--spec', 'cypress/e2e/api/*.cy.js', '--config', 'screenshotOnRunFailure=false'], { BASE_URL: `http://localhost:${PORTA}`, PASTA_RELATORIO: pasta });
  desligar();
  // Conta pelo relatório: um Cypress que nem abriu não vale como "defeito encontrado".
  const { stats } = JSON.parse(fs.readFileSync(`${pasta}/index.json`, 'utf8'));
  resultado.push({ defeito, descricao, reprovados: stats.failures, total: stats.tests });
}

fs.writeFileSync('relatorios/defeitos.json', JSON.stringify(resultado, null, 2));
console.table(resultado);
const perdidos = resultado.filter((r) => r.reprovados === 0);
if (perdidos.length) {
  console.error(`Nenhum teste percebeu: ${perdidos.map((r) => r.defeito).join(', ')}`);
  process.exit(1);
}

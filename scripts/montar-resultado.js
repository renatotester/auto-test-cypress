// Junta os números da última execução no arquivo que a página mostra (public/resultado.json).
// Uso: node scripts/montar-resultado.js [endereço da execução no GitHub Actions]
import fs from 'node:fs';

const { stats } = JSON.parse(fs.readFileSync('relatorios/cypress/index.json', 'utf8'));
const tap = fs.readFileSync('relatorios/unidade.tap', 'utf8');
const contar = (nome) => Number(tap.match(new RegExp(`^# ${nome} (\\d+)`, 'm'))[1]);

const resultado = {
  geradoEm: new Date().toISOString(),
  execucao: process.argv[2] || null,
  cypress: { total: stats.tests, passaram: stats.passes },
  unidade: { total: contar('tests'), passaram: contar('pass') },
  defeitos: JSON.parse(fs.readFileSync('relatorios/defeitos.json', 'utf8')),
};
fs.writeFileSync('public/resultado.json', JSON.stringify(resultado, null, 2) + '\n');
console.log(resultado);

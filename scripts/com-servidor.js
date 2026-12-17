// Liga a API, roda o comando recebido e desliga. Uso: node scripts/com-servidor.js cypress run
import { ligar, rodar } from './servidor-temporario.js';

const desligar = await ligar();
const codigo = await rodar(process.argv.slice(2));
desligar();
process.exit(codigo);

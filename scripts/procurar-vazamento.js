// Procura tokens esquecidos nos relatórios antes de publicar.
// Todo JWT começa com "eyJ", que é {" em base64, e tem três partes separadas por ponto.
import fs from 'node:fs';
import path from 'node:path';

const JWT = /eyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]*/g;
const pasta = process.argv[2] || 'relatorios/cypress';
const arquivos = fs.readdirSync(pasta, { recursive: true }).map((a) => path.join(pasta, a)).filter((a) => /\.(html|json|js|txt|xml)$/.test(a));
if (!arquivos.length) throw new Error(`Nenhum relatório em ${pasta}. Rode os testes antes.`);

const achados = arquivos.flatMap((a) => (fs.readFileSync(a, 'utf8').match(JWT) || []).map(() => a));
if (achados.length) {
  console.error(`Token encontrado em: ${[...new Set(achados)].join(', ')}`);
  process.exit(1);
}
console.log(`Nenhum token em ${arquivos.length} arquivos de relatório.`);

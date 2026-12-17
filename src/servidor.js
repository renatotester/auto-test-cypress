// Servidor HTTP: entrega a tela (public/) e encaminha /api para as regras em public/nucleo/cofre.js.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarCofre, DEFEITOS } from '../public/nucleo/cofre.js';

const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const PORTA = Number(process.env.PORT) || 4100;
const defeito = process.env.DEFEITO || null;
if (defeito && !Object.hasOwn(DEFEITOS, defeito)) throw new Error(`DEFEITO deve ser um destes: ${Object.keys(DEFEITOS).join(', ')}`);

const atender = await criarCofre({ segredo: process.env.TOKEN_SECRET, defeito, modoTeste: process.env.MODO_TESTE !== '0' });
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };

async function lerCorpo(req) {
  let texto = '';
  for await (const parte of req.setEncoding('utf8')) {
    texto += parte;
    if (texto.length > 10_000) return null;
  }
  if (!texto) return undefined;
  try {
    return JSON.parse(texto);
  } catch {
    return null; // a API responde 400 JSON_INVALIDO
  }
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://local');
  if (pathname.startsWith('/api/')) {
    const r = await atender({ metodo: req.method, caminho: pathname, cabecalhos: req.headers, corpo: await lerCorpo(req) });
    res.writeHead(r.status, { ...r.cabecalhos, ...(r.corpo === null ? {} : { 'content-type': TIPOS['.json'] }) });
    return res.end(r.corpo === null ? undefined : JSON.stringify(r.corpo));
  }
  try {
    const arquivo = path.join(PASTA, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!arquivo.startsWith(PASTA + path.sep)) throw new Error('fora da pasta');
    let dados = await readFile(arquivo);
    // Avisa a tela que existe uma API de verdade atrás dela.
    if (arquivo.endsWith('index.html')) dados = dados.toString().replace('name="modo" content="navegador"', 'name="modo" content="http"');
    res.writeHead(200, { 'content-type': TIPOS[path.extname(arquivo)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(dados);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Não encontrado');
  }
}).listen(PORTA, () => console.log(`Auto Test Cypress em http://localhost:${PORTA}${defeito ? `  (defeito ligado: ${defeito})` : ''}`));

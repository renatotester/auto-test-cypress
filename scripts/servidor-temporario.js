import { spawn } from 'node:child_process';

/** Liga a API numa porta livre para testes, espera responder e devolve como desligar. */
export async function ligar({ porta = 4100, defeito = '' } = {}) {
  const processo = spawn(process.execPath, ['src/servidor.js'], { stdio: 'inherit', env: { ...process.env, PORT: String(porta), DEFEITO: defeito } });
  let caiu = false;
  processo.on('exit', () => (caiu = true));
  for (let i = 0; i < 50; i++) {
    if (caiu) throw new Error(`A API não ligou. A porta ${porta} pode estar em uso.`);
    const ok = await fetch(`http://localhost:${porta}/api/saude`).then((r) => r.ok, () => false);
    if (ok && !caiu) return () => processo.kill();
    await new Promise((r) => setTimeout(r, 200));
  }
  processo.kill();
  throw new Error('A API não respondeu em 10 segundos.');
}

/** Roda um comando do npx e devolve o código de saída. */
export function rodar(argumentos, env = {}) {
  return new Promise((ok) => {
    const p = spawn('npx', argumentos, { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } });
    p.on('close', ok);
    p.on('error', () => ok(127));
  });
}

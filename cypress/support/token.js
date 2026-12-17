// Ler e adulterar tokens. Usado nos testes de falsificação.
const deB64 = (t) => atob(t.replace(/-/g, '+').replace(/_/g, '/'));
const paraB64 = (t) => btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function lerToken(token) {
  const [cabecalho, conteudo] = token.split('.');
  return { cabecalho: JSON.parse(deB64(cabecalho)), conteudo: JSON.parse(deB64(conteudo)) };
}

/** Troca partes do token e mantém a assinatura original, a menos que outra seja informada. */
export function adulterar(token, { cabecalho, conteudo, assinatura }) {
  const [c, p, a] = token.split('.');
  const lido = lerToken(token);
  return [
    cabecalho ? paraB64(JSON.stringify({ ...lido.cabecalho, ...cabecalho })) : c,
    conteudo ? paraB64(JSON.stringify({ ...lido.conteudo, ...conteudo })) : p,
    assinatura ?? a,
  ].join('.');
}

/** Assina o mesmo conteúdo com um segredo que não é o da API. */
export async function assinarCom(segredo, token) {
  const base = token.split('.').slice(0, 2).join('.');
  const bytes = (t) => new TextEncoder().encode(t);
  const chave = await crypto.subtle.importKey('raw', bytes(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const assinatura = await crypto.subtle.sign('HMAC', chave, bytes(base));
  return `${base}.${paraB64(String.fromCharCode(...new Uint8Array(assinatura)))}`;
}

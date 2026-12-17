// Regras da API, sem nenhuma dependência. O mesmo arquivo roda em dois lugares:
//   - no servidor Node (src/servidor.js), que é o alvo dos testes com Cypress;
//   - no navegador, na demonstração publicada no GitHub Pages.
// Por isso usa só o que existe nos dois: Web Crypto, TextEncoder e base64.

export const VALIDADE_ACESSO = 30; // segundos
export const VALIDADE_RENOVACAO = 300; // segundos
export const LIMITE_DE_ERROS = 5; // senhas erradas antes do bloqueio
export const TEMPO_DE_BLOQUEIO = 60; // segundos

// Defeitos que podem ser ligados de propósito para provar que os testes os encontram.
export const DEFEITOS = {
  expirado: 'A API não confere a validade do token',
  assinatura: 'A API não confere a assinatura do token',
  dono: 'A API não confere de quem é o cofre',
  papel: 'A API não confere se a pessoa é administradora',
  logout: 'Sair da conta não cancela o token',
  reuso: 'O token de renovação pode ser usado mais de uma vez',
};

const USUARIOS = [
  { id: 1, nome: 'Ana', email: 'ana@lab.test', senha: 'Ana@2026', papel: 'cliente', cofre: 'Plano de viagem' },
  { id: 2, nome: 'Bruno', email: 'bruno@lab.test', senha: 'Bruno@2026', papel: 'cliente', cofre: 'Contrato de aluguel' },
  { id: 3, nome: 'Clara', email: 'clara@lab.test', senha: 'Clara@2026', papel: 'admin', cofre: 'Relatório interno' },
];

const { subtle } = globalThis.crypto;
const bytes = (texto) => new TextEncoder().encode(texto);
const paraB64 = (dados) =>
  btoa(String.fromCharCode(...new Uint8Array(dados))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (texto) => Uint8Array.from(atob(texto.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const aleatorio = (n = 24) => paraB64(crypto.getRandomValues(new Uint8Array(n)));
const resumo = async (texto) => paraB64(await subtle.digest('SHA-256', bytes(texto)));

async function hashSenha(senha, sal) {
  const chave = await subtle.importKey('raw', bytes(senha), 'PBKDF2', false, ['deriveBits']);
  return paraB64(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(sal), iterations: 20000 }, chave, 256));
}

class Recusa extends Error {
  constructor(status, codigo, mensagem, cabecalhos = {}) {
    super(mensagem);
    Object.assign(this, { status, codigo, cabecalhos });
  }
}

export async function criarCofre({ segredo = aleatorio(32), relogio = () => Date.now(), defeito = null, modoTeste = false } = {}) {
  const chave = await subtle.importKey('raw', bytes(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const usuarios = await Promise.all(
    USUARIOS.map(async ({ senha, ...u }) => {
      const sal = aleatorio(12);
      return { ...u, sal, hash: await hashSenha(senha, sal) };
    })
  );
  const defeitoInicial = defeito;
  let adiantado, sessoes, renovacoes, erros;

  function reiniciar() {
    defeito = defeitoInicial;
    adiantado = 0; // segundos somados ao relógio pelos testes
    sessoes = new Map(); // sid -> { usuarioId, ativa }
    renovacoes = new Map(); // resumo do token -> { sid, vence, usado }
    erros = new Map(); // e-mail -> { total, ate }
  }
  reiniciar();

  const agora = () => Math.floor(relogio() / 1000) + adiantado;

  // ---------- tokens ----------
  async function assinar(conteudo) {
    const base = `${paraB64(bytes(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))}.${paraB64(bytes(JSON.stringify(conteudo)))}`;
    return `${base}.${paraB64(await subtle.sign('HMAC', chave, bytes(base)))}`;
  }

  async function emitir(usuario, sid) {
    const iat = agora();
    const accessToken = await assinar({ sub: usuario.id, papel: usuario.papel, sid, jti: aleatorio(6), iat, exp: iat + VALIDADE_ACESSO });
    const refreshToken = aleatorio(32);
    // Só o resumo fica guardado: quem ler a memória do servidor não consegue usar o token.
    renovacoes.set(await resumo(refreshToken), { sid, vence: iat + VALIDADE_RENOVACAO, usado: false });
    return { tokenType: 'Bearer', accessToken, expiresIn: VALIDADE_ACESSO, refreshToken };
  }

  async function autenticar(cabecalhos) {
    const [tipo, token] = (cabecalhos.authorization || '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new Recusa(401, 'TOKEN_AUSENTE', 'Envie o token no cabeçalho Authorization.');
    const invalido = new Recusa(401, 'TOKEN_INVALIDO', 'Token inválido.');
    const partes = token.split('.');
    if (partes.length !== 3) throw invalido;
    let topo, conteudo, assinaturaOk;
    try {
      topo = JSON.parse(new TextDecoder().decode(deB64(partes[0])));
      conteudo = JSON.parse(new TextDecoder().decode(deB64(partes[1])));
      assinaturaOk = await subtle.verify('HMAC', chave, deB64(partes[2]), bytes(`${partes[0]}.${partes[1]}`));
    } catch {
      throw invalido;
    }
    // O algoritmo é fixo: aceitar o que vem no token permitiria "alg": "none".
    if (defeito !== 'assinatura' && (topo?.alg !== 'HS256' || !assinaturaOk)) throw invalido;
    if (defeito !== 'expirado' && !(conteudo.exp > agora())) throw new Recusa(401, 'TOKEN_EXPIRADO', 'O token venceu. Renove a sessão.');
    const sessao = sessoes.get(conteudo.sid);
    if (!sessao || (!sessao.ativa && defeito !== 'logout')) throw new Recusa(401, 'SESSAO_ENCERRADA', 'Esta sessão foi encerrada.');
    return { ...conteudo, usuario: usuarios.find((u) => u.id === conteudo.sub) };
  }

  // ---------- rotas ----------
  async function login({ corpo }) {
    const { email, senha } = corpo;
    const faltando = ['email', 'senha'].filter((c) => typeof corpo[c] !== 'string' || !corpo[c].trim());
    if (faltando.length) throw new Recusa(400, 'CAMPO_OBRIGATORIO', `Preencha: ${faltando.join(', ')}.`);

    const conta = email.trim().toLowerCase();
    const historico = erros.get(conta);
    if (historico?.ate > agora()) {
      throw new Recusa(429, 'MUITAS_TENTATIVAS', 'Muitas tentativas. Aguarde antes de tentar de novo.', { 'retry-after': String(historico.ate - agora()) });
    }
    const usuario = usuarios.find((u) => u.email === conta);
    // Calcula o hash mesmo sem usuário, para o tempo de resposta não revelar quem tem conta.
    const hash = await hashSenha(senha, usuario?.sal ?? 'sem-usuario');
    if (!usuario || hash !== usuario.hash) {
      const total = (historico?.ate ? 0 : historico?.total ?? 0) + 1;
      erros.set(conta, { total, ate: total >= LIMITE_DE_ERROS ? agora() + TEMPO_DE_BLOQUEIO : 0 });
      throw new Recusa(401, 'CREDENCIAL_INVALIDA', 'E-mail ou senha incorretos.');
    }
    erros.delete(conta);
    const sid = aleatorio(9);
    sessoes.set(sid, { usuarioId: usuario.id, ativa: true });
    return [200, await emitir(usuario, sid)];
  }

  async function renovar({ corpo }) {
    if (typeof corpo.refreshToken !== 'string' || !corpo.refreshToken) throw new Recusa(400, 'CAMPO_OBRIGATORIO', 'Preencha: refreshToken.');
    const registro = renovacoes.get(await resumo(corpo.refreshToken));
    if (!registro) throw new Recusa(401, 'RENOVACAO_INVALIDA', 'Token de renovação inválido.');
    const sessao = sessoes.get(registro.sid);
    if (registro.usado && defeito !== 'reuso') {
      // Uso repetido é sinal de cópia roubada: encerra a sessão inteira.
      sessao.ativa = false;
      throw new Recusa(401, 'RENOVACAO_REUTILIZADA', 'Token de renovação já usado. A sessão foi encerrada por segurança.');
    }
    if (!sessao.ativa) throw new Recusa(401, 'SESSAO_ENCERRADA', 'Esta sessão foi encerrada.');
    if (registro.vence <= agora()) throw new Recusa(401, 'RENOVACAO_EXPIRADA', 'Entre de novo na conta.');
    registro.usado = true;
    return [200, await emitir(usuarios.find((u) => u.id === sessao.usuarioId), registro.sid)];
  }

  async function sair({ cabecalhos }) {
    const { sid } = await autenticar(cabecalhos);
    sessoes.get(sid).ativa = false;
    return [204, null];
  }

  async function quemSou({ cabecalhos }) {
    const { usuario } = await autenticar(cabecalhos);
    return [200, { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel }];
  }

  async function abrirCofre({ cabecalhos, parametro }) {
    const { sub, papel } = await autenticar(cabecalhos);
    const dono = usuarios.find((u) => String(u.id) === parametro);
    // Primeiro a permissão, depois a existência: um cliente não descobre quais cofres existem.
    if (defeito !== 'dono' && papel !== 'admin' && String(sub) !== parametro) throw new Recusa(403, 'SEM_PERMISSAO', 'Este cofre é de outra pessoa.');
    if (!dono) throw new Recusa(404, 'NAO_ENCONTRADO', 'Cofre não encontrado.');
    return [200, { id: dono.id, dono: dono.nome, conteudo: dono.cofre }];
  }

  async function listarUsuarios({ cabecalhos }) {
    const { papel } = await autenticar(cabecalhos);
    if (defeito !== 'papel' && papel !== 'admin') throw new Recusa(403, 'SEM_PERMISSAO', 'Área só para administradores.');
    return [200, usuarios.map(({ id, nome, email, papel: p }) => ({ id, nome, email, papel: p }))];
  }

  const rotas = [
    ['GET', /^\/api\/saude$/, () => [200, { status: 'ok' }]],
    ['POST', /^\/api\/auth\/login$/, login],
    ['POST', /^\/api\/auth\/renovar$/, renovar],
    ['POST', /^\/api\/auth\/sair$/, sair],
    ['GET', /^\/api\/auth\/eu$/, quemSou],
    ['GET', /^\/api\/cofres\/([^/]+)$/, abrirCofre],
    ['GET', /^\/api\/admin\/usuarios$/, listarUsuarios],
  ];

  // Rotas que só existem no laboratório. Adiantar o relógio evita esperar o token vencer de verdade.
  if (modoTeste) {
    rotas.push(
      ['POST', /^\/api\/teste\/reiniciar$/, () => (reiniciar(), [204, null])],
      ['POST', /^\/api\/teste\/relogio$/, ({ corpo }) => {
        if (!Number.isInteger(corpo.segundos) || corpo.segundos < 0) throw new Recusa(400, 'CAMPO_INVALIDO', 'segundos deve ser um número inteiro positivo.');
        adiantado += corpo.segundos;
        return [200, { adiantado }];
      }],
      ['POST', /^\/api\/teste\/defeito$/, ({ corpo }) => {
        if (corpo.defeito !== null && !Object.hasOwn(DEFEITOS, corpo.defeito)) throw new Recusa(400, 'CAMPO_INVALIDO', 'Defeito desconhecido.');
        defeito = corpo.defeito;
        return [200, { defeito }];
      }]
    );
  }

  /** Recebe um pedido simples e devolve { status, cabecalhos, corpo }. */
  return async function atender({ metodo, caminho, cabecalhos = {}, corpo }) {
    const padrao = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    let resposta;
    try {
      const candidatas = rotas.filter(([, regra]) => regra.test(caminho));
      if (!candidatas.length) throw new Recusa(404, 'NAO_ENCONTRADO', 'Rota não encontrada.');
      const rota = candidatas.find(([m]) => m === metodo);
      if (!rota) throw new Recusa(405, 'METODO_NAO_PERMITIDO', 'Método não permitido.', { allow: candidatas.map(([m]) => m).join(', ') });
      if (metodo === 'POST' && corpo !== undefined && (corpo === null || typeof corpo !== 'object' || Array.isArray(corpo))) {
        throw new Recusa(400, 'JSON_INVALIDO', 'O corpo deve ser um objeto JSON.');
      }
      const [status, conteudo] = await rota[2]({ cabecalhos, corpo: corpo ?? {}, parametro: caminho.match(rota[1])[1] });
      resposta = { status, cabecalhos: padrao, corpo: conteudo };
    } catch (erro) {
      const recusa = erro instanceof Recusa ? erro : new Recusa(500, 'ERRO_INTERNO', 'Erro inesperado.');
      const extra = recusa.status === 401 ? { 'www-authenticate': 'Bearer' } : {};
      resposta = { status: recusa.status, cabecalhos: { ...padrao, ...extra, ...recusa.cabecalhos }, corpo: { erro: { codigo: recusa.codigo, mensagem: recusa.message } } };
    }
    if (modoTeste) resposta.cabecalhos = { ...resposta.cabecalhos, 'x-lab-agora': String(agora()) };
    return resposta;
  };
}

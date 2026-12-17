// Selo de segurança desenhado na placa de vídeo: três faixas de guilhochê, uma para cada parte do token.
// vida 0..1: quanto tempo resta. quebra 0..1: quanto as faixas saem do lugar. brilho 0..1: token presente.
const FRAGMENTO = `
precision highp float;
uniform vec2 tela, ponteiro; uniform float tempo, vida, quebra, brilho;
const float TAU = 6.2831853;
float faixa(float r, float a, float raio, float alt, float n, float giro, float esp) {
  float soma = 0.;
  for (int i = 0; i < 9; i++) {
    float f = float(i) / 9. * TAU;
    float alvo = raio + alt * sin(n * a + f + giro) * (.62 + .38 * cos(3. * a - f + giro * .5));
    soma += 1. - smoothstep(0., esp, abs(r - alvo));
  }
  return min(soma, 1.6);
}
void main() {
  vec2 p = (gl_FragCoord.xy * 2. - tela) / min(tela.x, tela.y);
  p *= 1.05 + dot(p, ponteiro) * .04;
  float acaso = fract(sin(floor(p.y * 9.) * 91.7) * 4375.5) - .5;
  p.x += acaso * quebra * .3;
  float r = length(p), a = atan(p.y, p.x), esp = 3.2 / min(tela.x, tela.y);
  float t = tempo * .12;
  vec3 A = vec3(1., .70, .36), B = vec3(.84, 1., .34), C = vec3(.45, .80, 1.), mal = vec3(1., .34, .46);
  float fa = faixa(r, a, .80, .085, 24., t, esp);
  float fb = faixa(r, a, .60, .100, 16., -t * 1.4, esp);
  float fc = faixa(r, a, .43, .055, 12., t * 2., esp);
  // Película holográfica: a cor muda com a posição do ponteiro, como um selo inclinado na mão.
  float angulo = dot(p, normalize(ponteiro + vec2(.35, 1.6))) * 1.3 + r * .9 + tempo * .05;
  vec3 filme = .55 + .45 * cos(TAU * (angulo + vec3(0., .33, .67)));
  vec3 cor = fa * mix(A, filme, .32) + fb * mix(B, filme, .32) + fc * mix(C, filme, .32);
  float lustro = pow(max(0., cos(angulo * 3.1)), 8.);
  cor *= .62 + .75 * lustro;
  cor = mix(vec3(dot(cor, vec3(.33))) * vec3(.72, .64, 1.) * .62, cor, brilho);
  cor = mix(cor, length(cor) * mal, quebra * .8);
  // Anel de validade: some no sentido do relógio.
  float volta = fract(.25 - a / TAU);
  float anel = 1. - smoothstep(esp, esp * 2.4, abs(r - .945));
  float resta = step(volta, vida) * step(.001, vida);
  cor += anel * mix(vec3(.23, .18, .42), B, resta);
  float alfa = clamp(max(cor.r, max(cor.g, cor.b)), 0., 1.);
  gl_FragColor = vec4(min(cor, vec3(1.)), alfa);
}`;

export function criarSelo(caixa) {
  const tela = caixa.querySelector('canvas');
  const semPlaca = () => (caixa.classList.add('sem-gl'), { definir() {} });
  const gl = tela.getContext('webgl', { premultipliedAlpha: true, antialias: false });
  if (!gl) return semPlaca();
  const programa = gl.createProgram();
  for (const [tipo, fonte] of [[gl.VERTEX_SHADER, 'attribute vec2 v; void main(){ gl_Position = vec4(v, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAGMENTO]]) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, fonte);
    gl.compileShader(s);
    gl.attachShader(programa, s);
  }
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) return semPlaca();
  gl.useProgram(programa);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const v = gl.getAttribLocation(programa, 'v');
  gl.enableVertexAttribArray(v);
  gl.vertexAttribPointer(v, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['tela', 'ponteiro', 'tempo', 'vida', 'quebra', 'brilho'].map((n) => [n, gl.getUniformLocation(programa, n)]));

  const parado = matchMedia('(prefers-reduced-motion: reduce)');
  const atual = { vida: 0, quebra: 0, brilho: 0.12, x: 0.2, y: 0.3 };
  const alvo = { ...atual };
  let visivel = true, agendado = false;
  // Computador sem placa de vídeo: primeiro reduz a resolução; se não bastar, só desenha quando algo muda.
  let nivel = 0, ultimo = 0, lentos = 0;
  const economico = () => parado.matches || nivel === 2;
  function medir(ms) {
    const intervalo = ms - ultimo;
    ultimo = ms;
    if (intervalo > 1000) return; // aba escondida ou primeiro quadro
    lentos = intervalo > 45 ? lentos + 1 : Math.max(0, lentos - 1);
    if (lentos >= 5 && nivel < 2) {
      nivel++;
      lentos = 0;
    }
  }

  function desenhar(ms) {
    agendado = false;
    if (!economico()) medir(ms);
    const passo = economico() ? 1 : 0.09;
    for (const k in atual) atual[k] += (alvo[k] - atual[k]) * passo;
    const lado = Math.round(tela.clientWidth * (nivel ? 0.6 : Math.min(devicePixelRatio || 1, 2)));
    if (tela.width !== lado) tela.width = tela.height = lado;
    gl.viewport(0, 0, lado, lado);
    gl.uniform2f(u.tela, lado, lado);
    gl.uniform2f(u.ponteiro, atual.x, atual.y);
    gl.uniform1f(u.tempo, economico() ? 0 : ms / 1000);
    for (const k of ['vida', 'quebra', 'brilho']) gl.uniform1f(u[k], atual[k]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!economico()) pedir();
  }
  function pedir() {
    if (!agendado && visivel) {
      agendado = true;
      requestAnimationFrame(desenhar);
    }
  }
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; pedir(); }).observe(tela);
  addEventListener('resize', pedir);
  parado.addEventListener('change', pedir);
  addEventListener('pointermove', (e) => {
    if (economico()) return;
    alvo.x = (e.clientX / innerWidth) * 2 - 1;
    alvo.y = 1 - (e.clientY / innerHeight) * 2;
  }, { passive: true });
  pedir();
  return {
    definir(novo) {
      // No modo econômico, o anel anda de segundo em segundo.
      const mudou = Object.keys(novo).some((k) => Math.abs(novo[k] - atual[k]) > (k === 'vida' ? 0.03 : 0.001));
      Object.assign(alvo, novo);
      if (!economico() || mudou) pedir();
    },
  };
}

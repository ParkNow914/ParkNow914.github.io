// O motor da Fig. 1. Three.js direto, sem camada de React por cima: a cena é uma
// só, e assim o navegador baixa apenas as partes do Three que ela usa.
//
// Só desenha quando algo muda (rolagem, cursor, tamanho). Parado, não gasta nem
// GPU nem processador: o último quadro fica na tela.

import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  MathUtils,
  Matrix3,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PMREMGenerator,
  PlaneGeometry,
  PointLight,
  Scene,
  type ShadowMaterial,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import bounds from "./poster-bounds.json";
import { ASSEMBLY_PARTS, POWER_WINDOW, STEP_COUNT, emitAssembly, machine, progressIn } from "./store";
import { AJUSTES, Regulador, type Nivel } from "./perfil";
import { TINTA, VERDE, cena, materialContato, materialHalo, materialSombra } from "./materiais";
import { BANCADA, PEGADAS, montarPecas, type Peca } from "./pecas";

export type Sobreposicao = {
  svg: SVGSVGElement;
  baloes: (SVGGElement | null)[];
  etiqueta: SVGGElement | null;
  lente: SVGGElement | null;
};

type Vivo = Exclude<Nivel, "seguro">;

const ISO = Math.atan(1 / Math.SQRT2);
const GIRO = -Math.PI / 4;
const caber = (b: { minX: number; maxX: number; minY: number; maxY: number }) => ({
  w: b.maxX - b.minX,
  h: b.maxY - b.minY,
  cx: (b.minX + b.maxX) / 2,
  cy: (b.minY + b.maxY) / 2,
});
// Limites do desenho: vista explodida (os do pôster) e peça montada (mais perto).
const EXPLODIDA = caber(bounds);
const MONTADA = caber(bounds.montada);
/** Escreve um atributo só quando ele muda: repetir o valor também custa estilo. */
const escritos = new WeakMap<Element, Record<string, string>>();
function atributo(el: Element, nome: string, valor: string) {
  let v = escritos.get(el);
  if (!v) escritos.set(el, (v = {}));
  if (v[nome] === valor) return;
  v[nome] = valor;
  el.setAttribute(nome, valor);
}
const suave = (t: number) => t * t * (3 - 2 * t);
const saida = (t: number) => 1 - Math.pow(1 - t, 3);

/** Estúdio de foto em volta da peça: caixas de luz grandes e um fundo claro. Vira reflexo. */
function estudio(renderer: WebGLRenderer): WebGLRenderTarget {
  const s = new Scene();
  const caixa = new BoxGeometry();
  const luz = (cor: string, forca: number, p: [number, number, number], e: [number, number, number]) => {
    const m = new Mesh(caixa, new MeshBasicMaterial({ color: new Color(cor).multiplyScalar(forca) }));
    m.position.set(...p);
    m.scale.set(...e);
    s.add(m);
  };
  const sala = new Mesh(caixa, new MeshBasicMaterial({ color: new Color("#8d9693").multiplyScalar(0.55), side: BackSide }));
  sala.scale.set(20, 14, 20);
  s.add(sala);
  luz("#ffffff", 9, [-3, 6.6, 1], [7, 0.2, 5]);
  luz("#f3f8ff", 6, [-9.6, 2, 3], [0.2, 6, 6]);
  luz("#fff4e6", 4.5, [9.6, 1, 4], [0.2, 7, 2.2]);
  luz("#ffffff", 3, [2, 3, 9.6], [9, 1.2, 0.2]);
  luz("#0b0d0e", 1, [0, -6.8, 0], [19, 0.2, 19]);
  luz("#0b0d0e", 1, [4.5, 1, 9.4], [1.6, 9, 0.2]);
  const pm = new PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.02);
  pm.dispose();
  caixa.dispose();
  s.traverse((o) => o instanceof Mesh && (o.material as MeshBasicMaterial).dispose());
  return rt;
}

export class Motor {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  private raiz = new Group();
  private giro = new Group();
  private chave = new DirectionalLight("#fffaf2", 2.7);
  private contra = new DirectionalLight("#dfeaff", 0.75);
  private brilho = new PointLight("#2dffa0", 0, 0, 2);
  private pecas: Peca[];
  private porChave = new Map<string, Peca>();
  private sombra: ShadowMaterial | null = null;
  private ambiente: WebGLRenderTarget;
  private regulador: Regulador;
  private slots = Array.from(document.querySelectorAll<HTMLElement>("[data-machine-slot]"));
  private w = 1;
  private h = 1;
  private quadro = 0;
  private antes = 0;
  private quietos = 0;
  private ativo = true;
  private morto = false;
  private mexe = false;
  private inicio = 0;
  private tmp = new Vector3();
  private limpar: (() => void)[] = [];
  private st = {
    a: machine.current,
    emitido: -99,
    posto: false,
    x: 0,
    y: 0,
    s: 1,
    bcx: 0,
    bcy: 0,
    px: 0,
    py: 0,
    inverte: 0,
    lx: 0,
    ly: 0,
    lente: 0,
    etiqueta: 0,
    balao: new Array<number>(10).fill(0),
    pontos: Array.from({ length: 10 }, () => ({ on: false, ax: 0, ay: 0, bx: 0, by: 0, o: 0 })),
  };

  constructor(
    private canvas: HTMLCanvasElement,
    private ov: Sobreposicao,
    nivel: Vivo,
    private aoFicarPronto: () => void,
  ) {
    const aj = AJUSTES[nivel];
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      stencil: false,
      powerPreference: nivel === "economia" || nivel === "medio" ? "default" : "high-performance",
    });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = aj.sombra > 0;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.regulador = new Regulador(nivel, (n) => this.aplicar(n));
    this.camera.position.z = 1500;

    this.ambiente = estudio(this.renderer);
    this.scene.environment = this.ambiente.texture;
    this.scene.environmentIntensity = 1.05;

    this.pecas = montarPecas(aj.verniz);
    for (const p of this.pecas) {
      this.porChave.set(p.chave, p);
      this.giro.add(p.grupo);
    }
    this.chao(aj.sombra > 0);
    const lampada = this.porChave.get("lampada")!;
    const halo = new Mesh(new PlaneGeometry(1.5, 1.5), materialHalo(lampada.u));
    halo.position.set(0, 1.47, 0);
    halo.rotation.x = -Math.PI / 2;
    halo.renderOrder = 5;
    this.brilho.position.set(0, 1.75, 0);
    lampada.grupo.add(halo, this.brilho);

    this.chave.castShadow = aj.sombra > 0;
    this.chave.shadow.mapSize.set(aj.sombra || 1, aj.sombra || 1);
    this.chave.shadow.radius = 6;
    this.chave.shadow.bias = -0.0006;
    this.raiz.add(this.giro);
    this.scene.add(this.raiz, this.chave, this.chave.target, this.contra, new AmbientLight("#ffffff", 0.12));
    this.marcarNivel(nivel);
    this.ouvir();
    this.medirCanvas();

    // Compilar os programas fora do caminho da rolagem; só depois aparece.
    void this.renderer.compileAsync(this.scene, this.camera).then(() => {
      if (this.morto) return;
      this.inicio = performance.now();
      this.acordar();
      requestAnimationFrame(() => requestAnimationFrame(() => !this.morto && this.aoFicarPronto()));
    });
  }

  /** Papel sob a bancada: sombra de contato sempre, sombra projetada quando dá. */
  private chao(projetada: boolean) {
    const banca = this.porChave.get("p8")!;
    const plano = (w: number, h: number) => {
      const g = new PlaneGeometry(w, h);
      g.rotateX(-Math.PI / 2);
      g.translate(0, BANCADA.chao, 0);
      return g;
    };
    const contato = new Mesh(plano(7, 6.4), materialContato(banca.u, BANCADA.meia));
    contato.renderOrder = -3;
    banca.grupo.add(contato);
    if (!projetada) return;
    this.sombra = materialSombra(banca.u);
    const sombra = new Mesh(plano(12, 12), this.sombra);
    sombra.receiveShadow = true;
    sombra.renderOrder = -2;
    banca.grupo.add(sombra);
  }

  private ouvir() {
    const on = (alvo: EventTarget, nome: string, fn: EventListener) => {
      alvo.addEventListener(nome, fn, { passive: true });
      this.limpar.push(() => alvo.removeEventListener(nome, fn));
    };
    const acorda = () => this.acordar();
    on(window, "scroll", acorda);
    on(window, "autark:figura", acorda);
    on(document, "visibilitychange", acorda);
    if (window.matchMedia("(pointer: fine)").matches) on(window, "pointermove", acorda);
    const ro = new ResizeObserver(() => {
      this.medirCanvas();
      this.acordar();
    });
    ro.observe(this.canvas);
    this.limpar.push(() => ro.disconnect());
    // Longe da figura não há o que desenhar.
    const palco = document.getElementById("stage");
    if (palco) {
      const io = new IntersectionObserver(
        ([e]) => {
          this.ativo = e.isIntersecting;
          if (this.canvas.parentElement) this.canvas.parentElement.dataset.active = String(this.ativo);
          if (this.ativo) this.acordar();
        },
        { rootMargin: "120px 0px" },
      );
      io.observe(palco);
      this.limpar.push(() => io.disconnect());
    }
  }

  private medirCanvas() {
    this.w = Math.max(1, this.canvas.clientWidth);
    this.h = Math.max(1, this.canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, AJUSTES[this.regulador.nivel].dpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.w, this.h, false);
    cena.uDpr.value = dpr;
    Object.assign(this.camera, { left: -this.w / 2, right: this.w / 2, top: this.h / 2, bottom: -this.h / 2 });
    this.camera.updateProjectionMatrix();
    for (const p of this.pecas) p.linha.resolution.set(this.w, this.h);
  }

  private marcarNivel(n: Vivo) {
    document.documentElement.dataset.gfx = n;
  }

  private aplicar(n: Vivo) {
    const { sombra } = AJUSTES[n];
    this.chave.castShadow = sombra > 0;
    if (sombra) this.chave.shadow.mapSize.set(sombra, sombra);
    this.chave.shadow.map?.dispose();
    this.chave.shadow.map = null;
    this.marcarNivel(n);
    this.medirCanvas();
  }

  private acordar() {
    this.quietos = 0;
    if (!this.quadro && !this.morto) this.quadro = requestAnimationFrame(this.passo);
  }

  private passo = (agora: number) => {
    this.quadro = 0;
    if (this.morto || !this.ativo || document.hidden) {
      this.antes = 0;
      this.regulador.pausa();
      return;
    }
    const seguido = this.antes > 0;
    const { intervalo } = AJUSTES[this.regulador.nivel];
    if (seguido && agora - this.antes < intervalo - 4) {
      this.quadro = requestAnimationFrame(this.passo);
      return;
    }
    const dt = seguido ? agora - this.antes : 16;
    this.antes = agora;
    if (seguido) this.regulador.medir(dt);
    this.desenhar(dt / 1000, agora);
    this.quietos = this.mexe ? 0 : this.quietos + 1;
    if (this.quietos < 4) this.quadro = requestAnimationFrame(this.passo);
    else {
      this.antes = 0;
      this.regulador.pausa();
    }
  };

  /** Aproxima com amortecimento e avisa se ainda falta caminho. */
  private rumo(de: number, para: number, ritmo: number, dt: number, folga = 0.001) {
    if (Math.abs(para - de) <= folga) return para;
    this.mexe = true;
    return MathUtils.damp(de, para, ritmo, dt);
  }

  private desenhar(dtReal: number, agora: number) {
    const { st } = this;
    const dt = Math.min(dtReal, 1 / 20);
    this.mexe = false;
    const reduzido = machine.reduced;

    // 1. Ler a página antes de escrever nela: medir depois de mexer obrigaria o
    // navegador a recalcular o layout no meio do quadro.
    const tela = this.canvas.getBoundingClientRect();
    const vh = window.innerHeight;
    let moldura: DOMRect | null = null;
    let margem = [0, 0];
    let melhor = -Infinity;
    for (const el of this.slots) {
      if (el.offsetParent === null) continue;
      const r = el.getBoundingClientRect();
      const visivel = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      const nota = visivel > 0 ? visivel : visivel - 10000;
      if (nota < melhor) continue;
      melhor = nota;
      moldura = r;
      const { pad, padSm, padLow } = el.dataset;
      const estreita = window.innerWidth <= 960;
      margem = ((estreita && vh <= 500 && padLow) || (estreita && padSm) || pad || "0 0").split(" ").map(Number);
    }
    // 2. Progresso amortecido pelo relógio de verdade: num aparelho lento a
    // montagem ainda acompanha a rolagem.
    st.a = reduzido ? STEP_COUNT : this.rumo(st.a, machine.target, 5, Math.min(dtReal, 0.5));
    const a = st.a;
    machine.current = a;
    if (Math.abs(a - st.emitido) > 0.002 || (a !== st.emitido && !this.mexe)) {
      st.emitido = a;
      emitAssembly(a);
    }

    // A moldura ativa: o desenho cabe nela, nos limites do pôster, para cair
    // exatamente em cima dele.
    if (moldura) {
      const z = suave(MathUtils.clamp(a / (STEP_COUNT - 1), 0, 1));
      const altura = Math.max(60, moldura.height - margem[0] - margem[1]);
      // Com as peças no ar a sombra se espalha para fora do papel: ela chega com a montagem.
      if (this.sombra) this.sombra.opacity = 0.2 * z;
      // Montada, a peça ganha uma folga lateral: a sombra dela precisa de papel.
      const largura = moldura.width * (1 - 0.08 * z);
      st.bcx = MathUtils.lerp(EXPLODIDA.cx, MONTADA.cx, z);
      st.bcy = MathUtils.lerp(EXPLODIDA.cy, MONTADA.cy, z);
      const s = Math.min(largura / MathUtils.lerp(EXPLODIDA.w, MONTADA.w, z), altura / MathUtils.lerp(EXPLODIDA.h, MONTADA.h, z));
      const x = moldura.left - tela.left + moldura.width / 2 - this.w / 2 - s * st.bcx;
      const y = this.h / 2 - (moldura.top - tela.top + margem[0] + altura / 2) - s * st.bcy;
      if (!st.posto) Object.assign(st, { x, y, s, posto: true });
      else {
        st.x = this.rumo(st.x, x, 9, dt, 0.05);
        st.y = this.rumo(st.y, y, 9, dt, 0.05);
        st.s = this.rumo(st.s, s, 9, dt, 0.01);
      }
      this.raiz.position.set(st.x, st.y, 0);
      this.raiz.scale.setScalar(st.s);
    }

    // 3. Ângulo isométrico, com um giro curto que segue o cursor.
    st.px = this.rumo(st.px, reduzido ? 0 : machine.pointerX, 3, dt);
    st.py = this.rumo(st.py, reduzido ? 0 : machine.pointerY, 3, dt);
    this.giro.rotation.set(ISO + st.py * 0.04, GIRO + st.px * 0.09, 0, "XYZ");

    // 4. Peças: cada uma volta ao lugar na sua janela e, encaixada, vira matéria.
    const passo = Math.floor(a);
    const doPasso: readonly number[] = a < 0.15 || a >= STEP_COUNT - 1 ? [] : (ASSEMBLY_PARTS[passo] ?? []);
    const energia = suave(progressIn(a, POWER_WINDOW));
    for (const p of this.pecas) {
      p.grupo.position.copy(p.explode).multiplyScalar(1 - saida(suave(progressIn(a, p.janela))));
      p.u.uReal.value = suave(progressIn(a, [p.janela[1] - 0.04, p.janela[1] + 0.24]));
      p.atual = this.rumo(p.atual, doPasso.includes(p.n) ? 1 : 0, 8, dt, 0.004);
      p.u.uAtual.value = p.atual;
      p.linha.color.copy(TINTA).lerp(VERDE, p.atual);
      if (p.casca) {
        p.casca.uniforms.uLargura.value = 1.5 / Math.max(st.s, 1);
        (p.casca.uniforms.uCor.value as Color).copy(TINTA).lerp(VERDE, p.atual);
      }
    }
    const banca = this.porChave.get("p8")!;
    PEGADAS.forEach(({ chave, p }, i) => {
      banca.u.uApoios.value[i].set(...p);
      banca.u.uPesos.value[i] = saida(progressIn(a, this.porChave.get(chave)!.janela)) * (1 - Math.min(1, Math.abs(banca.grupo.position.y)));
    });
    this.porChave.get("lampada")!.u.uLampada.value = energia;
    cena.uEnergia.value = energia;
    st.inverte = this.rumo(st.inverte, machine.invert ? 1 : 0, reduzido ? 60 : 3.2, dt, 0.004);
    cena.uInverte.value = st.inverte;

    // 5. Luz de estúdio presa à tela, não à peça; acompanha o cursor de leve.
    const s = st.s;
    this.chave.target.position.set(st.x, st.y, 0);
    this.chave.position.set(st.x + (-0.62 + st.px * 0.3) * 8 * s, st.y + (0.92 - st.py * 0.18) * 8 * s, 0.62 * 8 * s);
    this.contra.position.set(1, 0.15, 0.55);
    this.brilho.intensity = energia * 0.42 * s * s;
    const sc = this.chave.shadow.camera;
    if (this.chave.castShadow && Math.abs(sc.right - 4.4 * s) > 0.5) {
      Object.assign(sc, { left: -4.4 * s, right: 4.4 * s, top: 4.4 * s, bottom: -4.4 * s, near: 0.5 * s, far: 18 * s });
      sc.updateProjectionMatrix();
    }
    this.chave.shadow.normalBias = 0.018 * s;

    this.raiz.updateMatrixWorld(true);
    (cena.uGiro.value as Matrix3).setFromMatrix4(this.giro.matrixWorld).multiplyScalar(1 / s);
    cena.uCentro.value.set(st.x, st.y, 0, s);

    this.lente(moldura, tela, a, dt, agora, reduzido);
    this.renderer.render(this.scene, this.camera);
    this.anotar(moldura, tela, margem, a, doPasso, energia, dt);
  }

  /** Lente de detalhe: onde ela passa, o desenho vira peça e a peça vira desenho. */
  private lente(moldura: DOMRect | null, tela: DOMRect, a: number, dt: number, agora: number, reduzido: boolean) {
    const { st } = this;
    const raio = MathUtils.clamp(Math.min(this.w, moldura?.height ?? this.h) * 0.15, 46, 118);
    let quer = 0;
    let x = st.lx;
    let y = st.ly;
    if (moldura && !reduzido) {
      const mx = ((machine.pointerX + 1) / 2) * window.innerWidth;
      const my = ((machine.pointerY + 1) / 2) * window.innerHeight;
      const dentro =
        machine.mouse && mx > moldura.left && mx < moldura.right && my > moldura.top && my < moldura.bottom;
      const t = (agora - this.inicio - 500) / 2600;
      if (dentro) {
        quer = 1;
        x = mx - tela.left;
        y = my - tela.top;
      } else if (a < 0.1 && t < 1 && !machine.mouse) {
        // Sem mouse por perto, a lente passeia uma vez sozinha: o convite de quem está no celular.
        this.mexe = true;
        const k = suave(MathUtils.clamp(t, 0, 1));
        quer = t > 0 && t < 0.86 ? 1 : 0;
        x = moldura.left - tela.left + moldura.width * (0.2 + 0.6 * k);
        y = moldura.top - tela.top + moldura.height * (0.5 - 0.12 * Math.sin(k * Math.PI));
      }
    }
    if (st.lente < 0.02 && quer) {
      st.lx = x;
      st.ly = y;
    }
    st.lx = this.rumo(st.lx, x, 14, dt, 0.2);
    st.ly = this.rumo(st.ly, y, 14, dt, 0.2);
    st.lente = this.rumo(st.lente, quer, 9, dt, 0.004);
    const dpr = cena.uDpr.value;
    const r = raio * (0.55 + 0.45 * st.lente);
    cena.uLente.value.set(st.lx * dpr, (this.h - st.ly) * dpr, r * dpr, st.lente);
    const g = this.ov.lente;
    if (!g) return;
    atributo(g, "opacity", st.lente.toFixed(3));
    if (st.lente) atributo(g, "transform", `translate(${st.lx.toFixed(1)} ${st.ly.toFixed(1)}) scale(${(r / 100).toFixed(4)})`);
  }

  private projetar(v: Vector3) {
    this.giro.localToWorld(v);
    return [this.w / 2 + v.x, this.h / 2 - v.y];
  }

  /** Balões e etiqueta em SVG por cima do canvas: texto nítido em qualquer nível. */
  private anotar(moldura: DOMRect | null, tela: DOMRect, margem: number[], a: number, doPasso: readonly number[], energia: number, dt: number) {
    const { st, ov, tmp } = this;
    const ccx = this.w / 2 + st.x + st.s * st.bcx;
    const ccy = this.h / 2 - (st.y + st.s * st.bcy);
    const visivel = moldura ? moldura.bottom > 0 && moldura.top < window.innerHeight : false;
    const teto = moldura ? moldura.top - tela.top + margem[0] + 14 : -Infinity;
    const piso = moldura ? moldura.bottom - tela.top - margem[1] - 14 : Infinity;
    const entre = (y: number) => Math.min(Math.max(y, teto), piso);

    for (let n = 1; n <= 9; n++) {
      const pt = st.pontos[n];
      const el = ov.baloes[n];
      pt.on = false;
      if (!el) continue;
      const quer = visivel && a < STEP_COUNT - 1.2 && (a < 0.15 || doPasso.includes(n)) ? 1 : 0;
      const o = (st.balao[n] = this.rumo(st.balao[n], quer, 8, dt, 0.004));
      if (o < 0.01) {
        atributo(el, "opacity", "0");
        continue;
      }
      const p = this.porChave.get(`p${n}`)!;
      const [ax, ay] = this.projetar(tmp.copy(p.ancora).add(p.grupo.position));
      let dx = ax - ccx;
      let dy = ay - ccy;
      const len = Math.hypot(dx, dy) || 1;
      [dx, dy] = len < 8 ? [0.7, -0.7] : [dx / len, dy / len];
      const alcance = n === 1 ? 0 : Math.max(26, st.s * 0.62);
      Object.assign(pt, { on: true, o, ax, ay, bx: ax + dx * alcance, by: entre(ay + dy * alcance) });
    }
    const FOLGA = 30;
    for (let volta = 0; volta < 4; volta++) {
      for (let i = 1; i < 10; i++) {
        const u = st.pontos[i];
        if (!u.on) continue;
        for (let j = i + 1; j < 10; j++) {
          const v = st.pontos[j];
          if (!v.on) continue;
          const d = Math.hypot(v.bx - u.bx, v.by - u.by);
          if (d >= FOLGA) continue;
          const [ex, ey] = d < 0.5 ? [1, 0] : [(v.bx - u.bx) / d, (v.by - u.by) / d];
          const f = (FOLGA - d) / 2;
          u.bx -= ex * f;
          u.by = entre(u.by - ey * f);
          v.bx += ex * f;
          v.by = entre(v.by + ey * f);
        }
      }
    }
    for (let n = 1; n <= 9; n++) {
      const pt = st.pontos[n];
      const el = ov.baloes[n];
      if (!pt.on || !el) continue;
      atributo(el, "opacity", pt.o.toFixed(3));
      atributo(el, "transform", `translate(${pt.bx.toFixed(1)} ${pt.by.toFixed(1)})`);
      const linha = el.firstElementChild;
      if (!linha) continue;
      const lx = pt.ax - pt.bx;
      const ly = pt.ay - pt.by;
      const ll = Math.hypot(lx, ly);
      const k = ll > 14 ? 12 / ll : 0;
      atributo(linha, "x1", (lx * k).toFixed(1));
      atributo(linha, "y1", (ly * k).toFixed(1));
      atributo(linha, "x2", (k ? lx : 0).toFixed(1));
      atributo(linha, "y2", (k ? ly : 0).toFixed(1));
    }

    st.etiqueta = this.rumo(st.etiqueta, visivel && energia > 0.5 ? 1 : 0, 8, dt, 0.004);
    if (!ov.etiqueta) return;
    atributo(ov.etiqueta, "opacity", st.etiqueta.toFixed(3));
    if (st.etiqueta < 0.01) return;
    const l = this.porChave.get("lampada")!;
    const [x, y] = this.projetar(tmp.copy(l.ancora).add(l.grupo.position));
    atributo(ov.etiqueta, "transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  }

  destruir() {
    this.morto = true;
    cancelAnimationFrame(this.quadro);
    this.limpar.forEach((f) => f());
    this.scene.traverse((o) => {
      const m = o as Mesh;
      m.geometry?.dispose();
      for (const mat of [m.material].flat()) mat?.dispose();
    });
    this.chave.shadow.dispose();
    this.ambiente.dispose();
    this.renderer.dispose();
    // Devolve a placa na hora: o iPhone só tolera poucos contextos vivos por aba.
    this.renderer.forceContextLoss();
  }
}

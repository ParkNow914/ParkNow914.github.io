// As peças do Cérebro Autark. A medida vem do modelo.json, o mesmo do pôster:
// o desenho e a peça real são o mesmo objeto. O que muda é o acabamento, com
// cantos chanfrados (é o fio de luz no canto que convence o olho) e detalhes
// que só existem na versão real: cabos, LEDs, pés de borracha, marca gravada.
//
// Cada peça vira uma malha e um conjunto de linhas: menos chamadas à GPU.

import {
  BufferAttribute,
  BufferGeometry,
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  EdgesGeometry,
  Group,
  Mesh,
  Shape,
  ShapeGeometry,
  TubeGeometry,
  Vector3,
  type ShaderMaterial,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import type { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import modelo from "./modelo.json";
import { SCREWS_WINDOW, WINDOWS } from "./store";
import { MAT, materialCasca, materialPeca, materialTraco, uniformesPeca, type UniformesPeca } from "./materiais";

type Forma = { t: "box"; s: number[]; p: number[] } | { t: "cyl"; r: number; h: number; p: number[] };

export type Peca = {
  chave: string;
  n: number;
  grupo: Group;
  explode: Vector3;
  janela: [number, number];
  ancora: Vector3;
  u: UniformesPeca;
  malha: Mesh;
  linha: LineMaterial;
  casca: ShaderMaterial | null;
  atual: number;
};

const RETO = 0;
const REDONDO = 1;
const DETALHE = 2;

function marcar(g: BufferGeometry, mat: number, tipo: number, p: number[] = [0, 0, 0]) {
  const solto = g.index ? g.toNonIndexed() : g;
  if (solto !== g) g.dispose();
  solto.deleteAttribute("uv");
  solto.translate(p[0], p[1], p[2]);
  const n = solto.attributes.position.count;
  solto.setAttribute("aMat", new BufferAttribute(new Float32Array(n).fill(mat), 1));
  solto.setAttribute("aTipo", new BufferAttribute(new Float32Array(n).fill(tipo), 1));
  solto.clearGroups();
  return solto;
}

/** Caixa com canto quebrado. O raio some no desenho e aparece na luz. */
function caixa(s: number[], r = 0.03) {
  return new RoundedBoxGeometry(s[0], s[1], s[2], 2, Math.min(r, Math.min(...s) * 0.32));
}

/** Cilindro com chanfro: cada trecho do perfil tem a própria normal, sem borrar a quina. */
function cilindro(r: number, h: number, lados = 40, chanfro = Math.min(0.022, r * 0.2, h * 0.2)) {
  const b = chanfro;
  const y = h / 2;
  // raio, altura e normal (radial, vertical) de cada anel, aos pares.
  const perfil = [
    [0, -y, 0, -1, r - b, -y, 0, -1],
    [r - b, -y, 0, -1, r, -y + b, 1, 0],
    [r, -y + b, 1, 0, r, y - b, 1, 0],
    [r, y - b, 1, 0, r - b, y, 0, 1],
    [r - b, y, 0, 1, 0, y, 0, 1],
  ];
  const pos: number[] = [];
  const nor: number[] = [];
  const por = (R: number, Y: number, nr: number, ny: number, t: number) => {
    pos.push(R * Math.sin(t), Y, R * Math.cos(t));
    nor.push(nr * Math.sin(t), ny, nr * Math.cos(t));
  };
  for (const [r0, y0, a0, b0, r1, y1, a1, b1] of perfil) {
    for (let i = 0; i < lados; i++) {
      const t0 = (i / lados) * Math.PI * 2;
      const t1 = ((i + 1) / lados) * Math.PI * 2;
      if (r0 > 0) {
        por(r0, y0, a0, b0, t0);
        por(r0, y0, a0, b0, t1);
        por(r1, y1, a1, b1, t1);
      }
      if (r1 > 0) {
        por(r0, y0, a0, b0, t0);
        por(r1, y1, a1, b1, t1);
        por(r1, y1, a1, b1, t0);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  return g;
}

const cabo = (...pts: [number, number, number][]) =>
  marcar(new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), 18, 0.032, 8), MAT.borracha, DETALHE);
const plugue = (p: [number, number, number], deitado = true) => {
  const g = cilindro(0.055, 0.09, 16);
  if (deitado) g.rotateX(Math.PI / 2);
  return marcar(g, MAT.latao, DETALHE, p);
};
const detalhe = (s: number[], mat: number, p: number[], r = 0.006) => marcar(caixa(s, r), mat, DETALHE, p);

/** O "A" da Autark (o mesmo traço do logo), deitado na tampa. */
const MARCA =
  "M171 25.3a39 39 0 0 0-25.6 20.9c-1.5 2.9-16.7 30.3-33.8 60.8l-42.1 75-25.1 44.5c-24.3 42.8-25.3 60-4.6 81.7 28.1 29.5 74 21.3 96.3-17.2l13.4-23c22.9-39.7 42.9-73.6 43.9-74.8 1-1 2.7-.3 8.4 3.4 13 8.3 14.1 6 9.6-19.6l-3.4-20.7c-.1-5.2-39.4.3-46.2 6.4-3.9 3.5 3.3 12.5 12.6 15.6 1 .3-1.2 4.2-23.4 42.2l-31.9 54.9c-16.3 28.6-45.9 36.5-63.2 16.9-12.3-14.1-10.9-21.5 10.9-59.9L97 179l40.5-72L166 56.4c3.1-5.7 8.7-8.8 14.7-8.1 8.5.9 1.7-10 91.7 148 42.3 74.2 41 71.7 40.4 80.6-1.4 19.5-9.5 24.1-42.3 24.1-32.1 0-29.6 1.4-46.4-27.5-14.8-25.6-15.4-26.2-23.7-24.1-11.5 2.9-11 9.2 2.7 32.9 18.3 31.4 19.4 32.8 30.9 38.5l5.5 2.7h61l6.8-3.2c35.9-17 37.1-43.6 4.4-100.8l-58.2-102-41.8-73.4A38 38 0 0 0 171 25.3";

function marca(lado: number, p: number[]) {
  // O próprio navegador mede a curva: dispensa carregar um leitor de SVG.
  const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
  el.setAttribute("d", MARCA);
  const total = el.getTotalLength();
  const f = new Shape();
  for (let i = 0; i < 180; i++) {
    const q = el.getPointAtLength((i / 180) * total);
    const x = ((q.x - 179.5) / 359) * lado;
    const y = ((175 - q.y) / 359) * lado;
    if (i) f.lineTo(x, y);
    else f.moveTo(x, y);
  }
  const g = new ShapeGeometry(f);
  g.rotateX(-Math.PI / 2);
  return marcar(g, MAT.grafite, DETALHE, p);
}

/** Matéria-prima de cada forma do modelo, na ordem do modelo.json. */
const ACABAMENTO: Record<string, number[]> = {
  p8: [MAT.bancada],
  p1: [MAT.aletas, MAT.aluminio],
  p2: [MAT.branco, MAT.latao],
  p3: [MAT.branco, MAT.latao],
  p4: [MAT.branco, MAT.vidro],
  p5: [MAT.aluminio, MAT.aluminio, MAT.aluminio],
  p6: [MAT.grafite, MAT.vidro],
  p7: [MAT.grafite, MAT.latao, MAT.latao],
  p9: [MAT.aluminio],
  parafusos: [MAT.aco, MAT.aco, MAT.aco, MAT.aco],
  lampada: [MAT.lampada],
};

/** O que só existe na peça real. */
const DETALHES: Record<string, () => BufferGeometry[]> = {
  p8: () => [-1, 1].flatMap((x) => [-1, 1].map((z) => marcar(cilindro(0.17, 0.1, 24), MAT.borracha, DETALHE, [x * 1.98, -0.32, z * 1.63]))),
  p1: () => [
    detalhe([1.3, 0.022, 0.014], MAT.led, [0, 1.045, 0.902]),
    detalhe([0.014, 0.022, 1.3], MAT.led, [0.902, 1.045, 0]),
  ],
  p2: () => [
    detalhe([0.05, 0.67, 0.79], MAT.borracha, [0.925, 0.4, 0], 0.02),
    detalhe([0.3, 0.026, 0.014], MAT.led, [1.5, 0.58, 0.371]),
    marcar(cilindro(0.075, 0.07, 20), MAT.aco, DETALHE, [1.55, 0.99, 0]),
  ],
  p3: () => [
    detalhe([0.79, 0.67, 0.05], MAT.borracha, [0, 0.4, -0.925], 0.02),
    detalhe([0.014, 0.026, 0.3], MAT.led, [0.371, 0.58, -1.5]),
    marcar(cilindro(0.075, 0.07, 20), MAT.aco, DETALHE, [0, 0.99, -1.55]),
  ],
  p4: () => [
    detalhe([0.05, 0.67, 0.79], MAT.borracha, [-0.925, 0.4, 0], 0.02),
    detalhe([0.3, 0.026, 0.014], MAT.led, [-1.5, 0.58, 0.371]),
    detalhe([0.16, 0.006, 0.03], MAT.led, [-1.62, 0.913, 0.12], 0.002),
  ],
  p5: () => [
    marcar(cilindro(0.31, 0.5, 32), MAT.borracha, DETALHE, [-1.25, 0.26, 1.45]),
    cabo([-1.02, 0.28, 1.2], [-0.9, 0.36, 1.08], [-0.72, 0.36, 1.0], [-0.62, 0.32, 0.9]),
    plugue([-0.62, 0.32, 0.93]),
  ],
  p6: () => [
    detalhe([0.2, 0.006, 0.022], MAT.led, [-0.06, 0.412, 1.53], 0.002),
    cabo([0, 0.16, 1.24], [0, 0.2, 1.1], [0, 0.3, 1.02], [0, 0.32, 0.9]),
    plugue([0, 0.32, 0.93]),
  ],
  p7: () => [
    detalhe([0.3, 0.022, 0.012], MAT.led, [1.25, 0.4, 1.701]),
    cabo([1.12, 0.26, 1.22], [1.0, 0.36, 1.1], [0.76, 0.36, 1.02], [0.62, 0.32, 0.9]),
    plugue([0.62, 0.32, 0.93]),
  ],
  p9: () => [marca(0.46, [0, 1.3215, 0.52])],
  parafusos: () => modelo.screws.shapes.map((s) => marcar(new CylinderGeometry(0.036, 0.036, 0.012, 6), MAT.borracha, DETALHE, [s.p[0], 1.557, s.p[2]])),
  lampada: () => [marcar(cilindro(0.19, 0.04, 40), MAT.aco, DETALHE, [0, 1.34, 0])],
};

function montar(chave: string, n: number, formas: Forma[], explode: number[], janela: [number, number], verniz: boolean): Peca {
  const grupo = new Group();
  const solidos: BufferGeometry[] = [];
  const arestas: number[] = [];
  const cascas: BufferGeometry[] = [];
  let base = Infinity;
  let topo = -Infinity;
  formas.forEach((f, i) => {
    const h = f.t === "box" ? f.s[1] : f.h;
    base = Math.min(base, f.p[1] - h / 2);
    topo = Math.max(topo, f.p[1] + h / 2);
    const mat = ACABAMENTO[chave][i];
    solidos.push(f.t === "box" ? marcar(caixa(f.s), mat, RETO, f.p) : marcar(cilindro(f.r, f.h), mat, REDONDO, f.p));
    // O traço continua saindo da forma pura, com quina viva.
    const pura = f.t === "box" ? new BoxGeometry(f.s[0], f.s[1], f.s[2]) : new CylinderGeometry(f.r, f.r, f.h, 32, 1);
    pura.translate(f.p[0], f.p[1], f.p[2]);
    const e = new EdgesGeometry(pura, 25);
    arestas.push(...(e.attributes.position.array as Float32Array));
    e.dispose();
    if (f.t === "cyl") cascas.push(pura);
    else pura.dispose();
  });
  solidos.push(...(DETALHES[chave]?.() ?? []));

  const u = uniformesPeca(base, topo - base);
  const malha = new Mesh(mergeGeometries(solidos), materialPeca(u, verniz));
  solidos.forEach((g) => g.dispose());
  malha.castShadow = true;
  malha.receiveShadow = true;
  const linha = materialTraco(u);
  grupo.add(malha, new LineSegments2(new LineSegmentsGeometry().setPositions(new Float32Array(arestas)), linha));

  let casca: ShaderMaterial | null = null;
  if (cascas.length) {
    casca = materialCasca(u);
    const m = new Mesh(mergeGeometries(cascas), casca);
    m.renderOrder = -1;
    grupo.add(m);
    cascas.forEach((g) => g.dispose());
  }
  // A posição muda todo quadro e o tamanho é pequeno: testar visibilidade sai mais caro que desenhar.
  grupo.traverse((o) => (o.frustumCulled = false));
  const p0 = formas[0].p;
  return { chave, n, grupo, explode: new Vector3(...explode), janela, ancora: new Vector3(p0[0], p0[1], p0[2]), u, malha, linha, casca, atual: 0 };
}

export function montarPecas(verniz: boolean): Peca[] {
  const lista = modelo.parts.map((p) =>
    montar(`p${p.n}`, p.n, p.shapes as Forma[], p.explode, p.n === 1 ? [0.05, 0.85] : WINDOWS[p.n], verniz),
  );
  const tampa = modelo.parts.find((p) => p.n === 9)!;
  lista.push(montar("parafusos", 9, modelo.screws.shapes as Forma[], modelo.screws.explode, SCREWS_WINDOW, verniz));
  lista.push(montar("lampada", 9, [modelo.lamp as Forma], tampa.explode, WINDOWS[9], verniz));
  return lista;
}

/** Pegada de cada peça na bancada, para a sombra de contato: x, z, meia largura, meia profundidade. */
export const PEGADAS: { chave: string; p: [number, number, number, number] }[] = [
  { chave: "p1", p: [0, 0, 0.9, 0.9] },
  { chave: "p2", p: [1.375, 0, 0.475, 0.37] },
  { chave: "p3", p: [0, -1.375, 0.37, 0.475] },
  { chave: "p4", p: [-1.375, 0, 0.475, 0.37] },
  { chave: "p5", p: [-1.25, 1.45, 0.26, 0.26] },
  { chave: "p6", p: [0, 1.45, 0.33, 0.22] },
  { chave: "p7", p: [1.25, 1.45, 0.31, 0.25] },
];

export const BANCADA = { meia: [2.3, 1.95] as [number, number], chao: -0.375 };

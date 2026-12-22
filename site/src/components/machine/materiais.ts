// Do traço à matéria: cada ponto da máquina sabe ser duas coisas, o desenho
// técnico (três tons de papel, a mesma conta do pôster) e a peça de verdade
// (metal, vidro, latão, com luz e sombra). A função `revela` decide qual das
// duas aparece em cada pixel, e a passagem entre elas é uma hachura a 45°.
//
// Um programa de GPU só para todas as peças. Nenhuma textura é baixada: o
// escovado do alumínio, os furos da bancada e as ranhuras saem de conta.

import {
  BackSide,
  Color,
  Matrix3,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  ShaderChunk,
  ShaderMaterial,
  ShadowMaterial,
  Vector3,
  Vector4,
} from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

export const TINTA = new Color("#1b1f22");
export const VERDE = new Color("#0d7050");
/** Luz do desenho: de cima, um pouco à esquerda e de frente (igual ao pôster). */
export const LUZ = new Vector3(-0.4, 1, 0.75).normalize();

/** Matérias-primas. O número é o atributo `aMat` de cada vértice. */
export const MAT = {
  bancada: 0,
  aluminio: 1,
  grafite: 2,
  vidro: 3,
  latao: 4,
  aco: 5,
  borracha: 6,
  led: 7,
  lampada: 8,
  branco: 9,
  aletas: 10,
} as const;

// [cor, metal, aspereza, escovado, verniz]
const TABELA: [string, number, number, number, number][] = [
  ["#c4c9c7", 0.92, 0.42, 0.55, 0],
  ["#cdd1cf", 1, 0.3, 1, 0],
  ["#4a5257", 0.7, 0.42, 0.3, 0],
  ["#06080a", 0, 0.07, 0, 1],
  ["#c0935a", 1, 0.24, 0.3, 0],
  ["#eef0f0", 0.9, 0.34, 0.2, 0],
  ["#17191b", 0, 0.82, 0, 0],
  ["#16241e", 0, 0.3, 0, 0.6],
  ["#1c4a3a", 0, 0.12, 0, 1],
  ["#e4e8e6", 0, 0.46, 0, 0.35],
  ["#454d52", 0.72, 0.4, 0.25, 0],
];
const matA = TABELA.map(([cor, metal]) => {
  const c = new Color(cor);
  return new Vector4(c.r, c.g, c.b, metal);
});
const matB = TABELA.map(([, , aspereza, escovado, verniz]) => new Vector3(aspereza, escovado, verniz));

/** Valores que valem para a cena inteira: um objeto só, lido por todos os materiais. */
export const cena = {
  /** x, y (pixels do canvas, y para cima), raio, força da lente. */
  uLente: { value: new Vector4(0, 0, 1, 0) },
  /** 0 a 1: troca desenho por peça real (e vice-versa) na máquina inteira. */
  uInverte: { value: 0 },
  uDpr: { value: 1 },
  /** Rotação da máquina e posição/escala do centro dela na tela. */
  uGiro: { value: new Matrix3() },
  uCentro: { value: new Vector4(0, 0, 0, 1) },
  /** 0 a 1: energia. Acende LEDs e a lâmpada. */
  uEnergia: { value: 0 },
};

export type UniformesPeca = {
  /** 0 = desenho, 1 = matéria. */
  uReal: { value: number };
  /** Peça do passo atual, traçada em verde. */
  uAtual: { value: number };
  uLampada: { value: number };
  /** Base e altura da peça, para a varredura subir por ela. */
  uFaixa: { value: Vector3 };
  /** Sombra de contato das peças vizinhas: x, z, meia largura, meia profundidade. */
  uApoios: { value: Vector4[] };
  uPesos: { value: number[] };
};

export const N_APOIOS = 8;

export function uniformesPeca(base: number, altura: number): UniformesPeca {
  return {
    uReal: { value: 0 },
    uAtual: { value: 0 },
    uLampada: { value: 0 },
    uFaixa: { value: new Vector3(base, 1 / Math.max(altura, 0.001), 0) },
    uApoios: { value: Array.from({ length: N_APOIOS }, () => new Vector4()) },
    uPesos: { value: new Array(N_APOIOS).fill(0) as number[] },
  };
}

const REVELA = /* glsl */ `
  uniform vec4 uLente;
  uniform float uInverte;
  uniform float uDpr;
  uniform float uReal;
  uniform vec3 uFaixa;
  float varre(float t, float h) {
    return smoothstep(h - 0.14, h + 0.14, t * 1.3 - 0.15);
  }
  float revela(vec2 frag, float y) {
    float h = clamp((y - uFaixa.x) * uFaixa.y, 0.0, 1.0);
    float m = varre(uReal, h);
    float i = varre(uInverte, h);
    m = mix(m, 1.0 - m, i);
    float l = uLente.w * (1.0 - smoothstep(uLente.z - 5.0 * uDpr, uLente.z, distance(frag, uLente.xy)));
    m = mix(m, 1.0 - m, l);
    // Passagem em hachura de 45 graus, a mesma do resto da prancha.
    float t = 0.06 + 0.88 * abs(fract((frag.x + frag.y) / (7.0 * uDpr)) * 2.0 - 1.0);
    return smoothstep(t - 0.05, t + 0.05, m);
  }
`;

const VERT_PARS = /* glsl */ `
  attribute float aMat;
  attribute float aTipo;
  varying vec3 vObj;
  varying vec3 vNor;
  varying vec3 vLoc;
  flat varying float vMat;
  flat varying float vTipo;
  uniform vec4 uCentro;
`;
const VERT_CORPO = /* glsl */ `
  vObj = position;
  vNor = normal;
  vMat = aMat;
  vTipo = aTipo;
  vLoc = ((modelMatrix * vec4(position, 1.0)).xyz - uCentro.xyz) / uCentro.w;
`;

const FRAG_PARS = /* glsl */ `
  varying vec3 vObj;
  varying vec3 vNor;
  varying vec3 vLoc;
  flat varying float vMat;
  flat varying float vTipo;
  uniform vec4 uMatA[${TABELA.length}];
  uniform vec3 uMatB[${TABELA.length}];
  uniform mat3 uGiro;
  uniform vec3 uLuz;
  uniform float uAtual;
  uniform float uLampada;
  uniform float uEnergia;
  uniform vec4 uApoios[${N_APOIOS}];
  uniform float uPesos[${N_APOIOS}];
  ${REVELA}
  float acaso(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float ruido(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(acaso(i), acaso(i + vec2(1.0, 0.0)), f.x), mix(acaso(i + vec2(0.0, 1.0)), acaso(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // Furos roscados da bancada de testes: x = furo, y = borda chanfrada.
  vec2 furos(vec2 p, vec2 lim) {
    vec2 g = (fract(p / 0.3 + 0.5) - 0.5) * 0.3;
    float dentro = step(abs(p.x), lim.x) * step(abs(p.y), lim.y);
    float d = length(g);
    float w = fwidth(d) + 0.002;
    return dentro * vec2(1.0 - smoothstep(0.034 - w, 0.034 + w, d), 1.0 - smoothstep(0.05 - w, 0.05 + w, d));
  }
`;

// A câmera é ortográfica (o desenho exige), e aí toda face plana refletiria um
// ponto só do estúdio e ficaria chapada. O olho imaginário a 7 unidades devolve
// o degradê que uma foto de produto tem.
const LUZES = ShaderChunk.lights_fragment_begin.replace(
  "vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );",
  "vec3 geometryViewDir = normalize(vec3(0.0, 0.6, 7.0) - vLoc);",
);
if (process.env.NODE_ENV !== "production" && LUZES === ShaderChunk.lights_fragment_begin) {
  throw new Error("Three.js mudou lights_fragment_begin: refaça o olho imaginário em materiais.ts");
}

type Programa = { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string };

function vestir(sh: Programa, u: UniformesPeca) {
  Object.assign(sh.uniforms, cena, u, { uMatA: { value: matA }, uMatB: { value: matB }, uLuz: { value: LUZ } });
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", `#include <common>\n${VERT_PARS}`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_CORPO}`);
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", `#include <common>\n${FRAG_PARS}`)
    .replace(
      "#include <color_fragment>",
      /* glsl */ `
      float real = revela(gl_FragCoord.xy, vObj.y);
      // Cabo, LED, pé de borracha: só existem na peça real, nunca no desenho.
      if (vTipo > 1.5 && real < 0.5) discard;
      int id = int(vMat + 0.5);
      vec4 ma = uMatA[id];
      vec3 mb = uMatB[id];
      float oclui = 1.0;
      float borda = 0.0;
      diffuseColor.rgb = ma.rgb;
      if (id == ${MAT.bancada}) {
        vec2 f = furos(vObj.xz, vec2(2.12, 1.76)) * step(0.7, vNor.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), f.x);
        ma.a *= 1.0 - f.x;
        borda = f.y * (1.0 - f.x);
        for (int i = 0; i < ${N_APOIOS}; i++) {
          vec2 q = abs(vObj.xz - uApoios[i].xy) - uApoios[i].zw;
          float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
          oclui *= 1.0 - uPesos[i] * 0.62 * exp(-max(d, 0.0) * 7.5) * step(0.5, vNor.y);
        }
      }
      if (id == ${MAT.aletas}) {
        // Dissipador: ranhuras horizontais nas laterais do núcleo.
        float g = abs(fract(vObj.y / 0.11) - 0.5) * 2.0;
        float w = fwidth(vObj.y / 0.11) * 2.0;
        float vale = smoothstep(0.42 - w, 0.42 + w, 1.0 - g) * step(abs(vNor.y), 0.5) * step(0.14, vObj.y) * step(vObj.y, 0.99);
        oclui *= 1.0 - 0.72 * vale;
      }
      if (id == ${MAT.latao} && vTipo > 0.5 && vTipo < 1.5) {
        // Rosca dos conectores.
        float r = abs(fract(vObj.y / 0.045) - 0.5) * 2.0;
        oclui *= mix(1.0, 0.55 + 0.45 * smoothstep(0.1, 0.6, r), step(abs(vNor.y), 0.5) * 0.7);
      }
      `,
    )
    .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mb.x + borda * 0.1;")
    .replace("#include <metalnessmap_fragment>", "float metalnessFactor = ma.a;")
    .replace(
      "#include <normal_fragment_maps>",
      /* glsl */ `
      {
        // Escovado: riscos finos ao longo de um eixo, que esticam o brilho.
        vec2 p = abs(vNor.y) > 0.5 ? vObj.zx : abs(vNor.x) > 0.5 ? vObj.yz : vObj.yx;
        float n = ruido(p * vec2(140.0, 1.4)) + 0.7 * ruido(p * vec2(290.0, 3.1)) + 0.4 * ruido(p * vec2(37.0, 0.6)) - 1.05;
        vec3 eixo = abs(vNor.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
        normal = normalize(normal + (uGiro * eixo) * n * 0.026 * mb.y);
        roughnessFactor = clamp(roughnessFactor + n * 0.07 * mb.y, 0.05, 1.0);
      }
      `,
    )
    .replace(
      "#include <emissivemap_fragment>",
      /* glsl */ `
      if (id == ${MAT.led}) totalEmissiveRadiance += vec3(0.05, 1.0, 0.5) * (0.04 + 2.6 * uEnergia);
      if (id == ${MAT.lampada}) totalEmissiveRadiance += vec3(0.02, 0.62, 0.3) * uEnergia * (1.0 + 1.6 * smoothstep(0.2, 1.0, vNor.y));
      `,
    )
    .replace(
      "#include <lights_physical_fragment>",
      `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= mb.z;
      #endif`,
    )
    .replace("#include <lights_fragment_begin>", LUZES)
    .replace(
      "#include <aomap_fragment>",
      /* glsl */ `
      reflectedLight.indirectDiffuse *= oclui;
      reflectedLight.indirectSpecular *= oclui;
      reflectedLight.directDiffuse *= mix(1.0, oclui, 0.6);
      reflectedLight.directSpecular *= mix(1.0, oclui, 0.6);
      // A peça do passo atual ganha um fio verde na silhueta.
      totalEmissiveRadiance += vec3(0.01, 0.34, 0.2) * uAtual * pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.0) * 0.5;
      `,
    )
    .replace(
      "#include <dithering_fragment>",
      /* glsl */ `
      #include <dithering_fragment>
      {
        // O desenho: face reta mesmo onde a peça tem canto arredondado.
        vec3 a = abs(vNor);
        vec3 plano = vTipo < 0.5
          ? (a.y > a.x && a.y > a.z ? vec3(0.0, sign(vNor.y), 0.0) : a.x > a.z ? vec3(sign(vNor.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(vNor.z)))
          : (a.y > 0.7 ? vec3(0.0, sign(vNor.y), 0.0) : normalize(vec3(vNor.x, 0.0, vNor.z)));
        float k = 0.25 + 0.75 * max(0.0, dot(uGiro * plano, uLuz));
        vec3 traco = mix(vec3(0.827, 0.851, 0.839), vec3(0.973, 0.980, 0.976), k);
        traco = mix(traco, vec3(0.85, 0.93, 0.89), uAtual * 0.85);
        traco = mix(traco, vec3(0.051, 0.439, 0.314), uLampada);
        gl_FragColor = vec4(mix(traco, gl_FragColor.rgb, real), 1.0);
      }
      `,
    );
}

export function materialPeca(u: UniformesPeca, verniz: boolean) {
  const m = verniz ? new MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06 }) : new MeshStandardMaterial();
  m.polygonOffset = true;
  m.polygonOffsetFactor = 1;
  m.polygonOffsetUnits = 1;
  m.onBeforeCompile = (sh) => vestir(sh as unknown as Programa, u);
  m.customProgramCacheKey = () => "autark-peca";
  return m;
}

/** Arestas do desenho: somem onde a matéria aparece. */
export function materialTraco(u: UniformesPeca) {
  const m = new LineMaterial({ color: TINTA.getHex(), linewidth: 1.6, worldUnits: false });
  Object.assign(m.uniforms, { uLente: cena.uLente, uInverte: cena.uInverte, uDpr: cena.uDpr, uReal: u.uReal, uFaixa: u.uFaixa });
  m.vertexShader = m.vertexShader
    .replace("void main() {", "varying float vAlt;\nvoid main() {\n\tvAlt = position.y < 0.5 ? instanceStart.y : instanceEnd.y;");
  m.fragmentShader = m.fragmentShader
    .replace("void main() {", `varying float vAlt;\n${REVELA}\nvoid main() {\n\tif (revela(gl_FragCoord.xy, vAlt) > 0.5) discard;`);
  return m;
}

/** Contorno de cilindro no desenho: casca de dentro para fora, empurrada pela normal. */
export function materialCasca(u: UniformesPeca) {
  return new ShaderMaterial({
    side: BackSide,
    uniforms: {
      uLente: cena.uLente,
      uInverte: cena.uInverte,
      uDpr: cena.uDpr,
      uReal: u.uReal,
      uFaixa: u.uFaixa,
      uLargura: { value: 0.01 },
      uCor: { value: TINTA.clone() },
    },
    vertexShader: /* glsl */ `
      uniform float uLargura;
      varying float vAlt;
      void main() {
        vAlt = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * uLargura, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCor;
      varying float vAlt;
      ${REVELA}
      void main() {
        if (revela(gl_FragCoord.xy, vAlt) > 0.5) discard;
        gl_FragColor = vec4(uCor, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Sombra projetada no papel, só onde a bancada já é real. */
export function materialSombra(u: UniformesPeca) {
  const m = new ShadowMaterial({ color: 0x1b2a26, opacity: 0.2, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLente: cena.uLente, uInverte: cena.uInverte, uDpr: cena.uDpr, uReal: u.uReal, uFaixa: u.uFaixa });
    sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", `${REVELA}\nvoid main() {`)
      .replace("#include <premultiplied_alpha_fragment>", "gl_FragColor.a *= revela(gl_FragCoord.xy, uFaixa.x);\n#include <premultiplied_alpha_fragment>");
  };
  return m;
}

/** Sombra de contato da bancada no papel: conta pura, vale em qualquer aparelho. */
export function materialContato(u: UniformesPeca, meia: [number, number]) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uLente: cena.uLente,
      uInverte: cena.uInverte,
      uDpr: cena.uDpr,
      uReal: u.uReal,
      uFaixa: u.uFaixa,
      uMeia: { value: new Vector3(meia[0], meia[1], 0) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        vP = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uMeia;
      varying vec2 vP;
      ${REVELA}
      void main() {
        vec2 q = abs(vP) - uMeia.xy;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float a = 0.34 * exp(-max(d, 0.0) * 14.0) + 0.09 * exp(-max(d, 0.0) * 3.2);
        gl_FragColor = vec4(0.07, 0.11, 0.1, a * smoothstep(1.1, 0.5, d) * revela(gl_FragCoord.xy, uFaixa.x));
      }
    `,
  });
}

/** Halo da lâmpada acesa. */
export function materialHalo(u: UniformesPeca) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uLente: cena.uLente,
      uInverte: cena.uInverte,
      uDpr: cena.uDpr,
      uReal: u.uReal,
      uFaixa: u.uFaixa,
      uEnergia: cena.uEnergia,
    },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        vP = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uEnergia;
      varying vec2 vP;
      ${REVELA}
      void main() {
        float d = length(vP);
        float a = 0.34 * exp(-d * d * 9.0) * smoothstep(1.0, 0.55, d);
        gl_FragColor = vec4(0.25, 0.95, 0.6, a * uEnergia * revela(gl_FragCoord.xy, uFaixa.x));
      }
    `,
  });
}

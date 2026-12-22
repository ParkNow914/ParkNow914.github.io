// Auditoria visual e de GPU: o mesmo roteiro para o "antes" e o "depois".
//   node scripts/auditoria.mjs <url> <pasta-de-saida> [fotos|gpu|movimento|estresse|tudo]
// fotos    : 6 telas x 5 momentos, erros de console, requests falhos, vazamento lateral
// gpu      : draw calls, triângulos, texturas e quadros por segundo na GPU real
// movimento: rolagem contínua pela montagem, regulador sob carga e memória em sessão longa
// estresse : CPU 4x/6x, rede lenta, movimento reduzido, sem WebGL, contexto perdido
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [, , URL_ = "http://localhost:3100/", OUT = "auditoria", MODE = "tudo"] = process.argv;
mkdirSync(OUT, { recursive: true });

const TELAS = [
  ["ultrawide-2560x1440", 2560, 1440, false],
  ["desktop-1440x900", 1440, 900, false],
  ["laptop-1280x720", 1280, 720, false],
  ["tablet-768x1024", 768, 1024, true],
  ["mobile-390x844", 390, 844, true],
  ["mobile-360x740", 360, 740, true],
];

// Conta o que chega à GPU sem depender do Three.js: serve para qualquer versão do site.
const espiaoGL = () => {
  const g = (window.__gl = { calls: 0, tris: 0, tex: 0, ctx: 0, lost: 0, frames: 0 });
  const P = WebGL2RenderingContext.prototype;
  const tri = (mode, n) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0);
  const wrap = (name, count) => {
    const f = P[name];
    P[name] = function (...a) {
      g.calls++;
      g.tris += count(a);
      return f.apply(this, a);
    };
  };
  wrap("drawArrays", (a) => tri(a[0], a[2]));
  wrap("drawElements", (a) => tri(a[0], a[1]));
  wrap("drawArraysInstanced", (a) => tri(a[0], a[2]) * a[3]);
  wrap("drawElementsInstanced", (a) => tri(a[0], a[1]) * a[4]);
  for (const [n, d] of [["createTexture", 1], ["deleteTexture", -1]]) {
    const f = P[n];
    P[n] = function (...a) {
      g.tex += d;
      return f.apply(this, a);
    };
  }
};

const gpu = () => chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
// Mexe o cursor até a página responder: um movimento só, antes da hidratação, se perde.
async function pronto(page, ms = 9000) {
  const { width, height } = page.viewportSize();
  const t0 = Date.now();
  for (let i = 0; Date.now() - t0 < ms; i++) {
    await page.mouse.move(width * 0.3 + (i % 5) * 4, height * 0.4);
    const estado = await page.evaluate(() => {
      const r = document.documentElement;
      return r.classList.contains("fig-ready") ? "viva" : r.dataset.gfx === "seguro" ? "2d" : "";
    });
    if (estado) return estado;
    await page.waitForTimeout(120);
  }
  return "";
}
const irPara = (page, sel, block = "center") =>
  page.evaluate(([s, b]) => document.querySelector(s)?.scrollIntoView({ block: b, behavior: "instant" }), [sel, block]);

function vigiar(page) {
  const log = { console: [], falhas: [] };
  page.on("pageerror", (e) => log.console.push(`pageerror: ${e.message}`));
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && log.console.push(`${m.type()}: ${m.text()}`));
  page.on("requestfailed", (r) => log.falhas.push(r.url()));
  page.on("response", (r) => r.status() >= 400 && log.falhas.push(`${r.status()} ${r.url()}`));
  return log;
}

const saida = {};

async function fotos() {
  const b = await gpu();
  const uma = async ([nome, width, height, toque]) => {
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: toque, isMobile: toque, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const log = vigiar(page);
    const foto = (m) => page.screenshot({ path: join(OUT, `${nome}_${m}.png`) });
    await page.goto(URL_, { waitUntil: "load" });
    await foto("1-carregando");
    const vivo = await pronto(page);
    await page.waitForTimeout(1300);
    await foto("2-capa");
    await irPara(page, '[data-step="2"]');
    await page.waitForTimeout(1900);
    await foto("3-montagem");
    await irPara(page, '[data-step="5"]');
    await page.waitForTimeout(2300);
    await foto("4-operando");
    await irPara(page, "#sistemas", "start");
    await page.waitForTimeout(500);
    await foto("5-sistemas");
    await irPara(page, "#assistencia", "start");
    await page.waitForTimeout(500);
    await foto("6-contato");
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await page.waitForTimeout(400);
    await foto("7-rodape");
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    await ctx.close();
    return { tela: nome, vivo, scrollWidth: sw, vaza: sw > width, ...log };
  };
  saida.fotos = [];
  for (let i = 0; i < TELAS.length; i += 3) saida.fotos.push(...(await Promise.all(TELAS.slice(i, i + 3).map(uma))));
  await b.close();
}

// Média de draw calls, triângulos e FPS numa janela de tempo. Uma tela por vez:
// medir em paralelo faria uma aba roubar quadro da outra.
async function medir(page, ms = 2500) {
  return page.evaluate(
    (dur) =>
      new Promise((res) => {
        const g = window.__gl;
        const c0 = g.calls;
        const t0 = g.tris;
        const ts = [];
        const ini = performance.now();
        const loop = (t) => {
          ts.push(t);
          if (performance.now() - ini < dur) return requestAnimationFrame(loop);
          const d = ts.slice(1).map((x, i) => x - ts[i]).sort((a, b) => a - b);
          const n = d.length || 1;
          res({
            fps: +(1000 / (d.reduce((a, b) => a + b, 0) / n)).toFixed(1),
            p95ms: +(d[Math.floor(n * 0.95)] ?? 0).toFixed(1),
            chamadas: Math.round((g.calls - c0) / n),
            triangulos: Math.round((g.tris - t0) / n),
            texturas: g.tex,
          });
        };
        requestAnimationFrame(loop);
      }),
    ms,
  );
}

async function medirGPU() {
  const b = await gpu();
  saida.gpu = {};
  for (const [nome, width, height, toque] of [TELAS[0], TELAS[1], TELAS[4]]) {
    const ctx = await b.newContext({ viewport: { width, height }, hasTouch: toque, isMobile: toque, deviceScaleFactor: toque ? 3 : 1 });
    const page = await ctx.newPage();
    await page.addInitScript(espiaoGL);
    await page.goto(URL_, { waitUntil: "load" });
    await pronto(page);
    await page.waitForTimeout(3200);
    const r = { capa: await medir(page) };
    await irPara(page, '[data-step="5"]');
    await page.waitForTimeout(2200);
    r.operando = await medir(page);
    r.motor = await page.evaluate(() => document.documentElement.dataset.gfx ?? null);
    await irPara(page, "#assistencia", "start");
    await page.waitForTimeout(900);
    r.foraDaTela = await medir(page, 1500);
    r.gpu = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      const e = gl?.getExtension("WEBGL_debug_renderer_info");
      return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?";
    });
    saida.gpu[nome] = r;
    await ctx.close();
  }
  await b.close();
}

async function estresse() {
  const b = await gpu();
  const semGL = await chromium.launch({ channel: "chromium", args: ["--disable-gpu", "--disable-3d-apis"] });
  const cena = async (nome, nav, opt, preparar, depois) => {
    const { width = 390, height = 844, ...resto } = opt;
    const ctx = await nav.newContext({ viewport: { width, height }, ...resto });
    const page = await ctx.newPage();
    const log = vigiar(page);
    await page.addInitScript(espiaoGL);
    const cdp = await ctx.newCDPSession(page);
    await preparar?.(cdp, page);
    const t0 = Date.now();
    await page.goto(URL_, { waitUntil: "load", timeout: 60000 });
    const load = Date.now() - t0;
    const vivo = await pronto(page, 12000);
    await page.waitForTimeout(700);
    const extra = (await depois?.(page, cdp)) ?? {};
    await page.screenshot({ path: join(OUT, `estresse_${nome}.png`) });
    const r = { load, vivo, gfx: await page.evaluate(() => document.documentElement.dataset.gfx ?? null), ...extra, ...log };
    await ctx.close();
    return [nome, r];
  };
  const rolar = async (page) => {
    await irPara(page, '[data-step="5"]');
    await page.waitForTimeout(3500);
    return { ...(await medir(page, 3000)), fig: await page.evaluate(() => document.querySelector(".fig--main")?.dataset.fig) };
  };
  const cel = { hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  const pares = [];
  for (const taxa of [4, 6]) pares.push(await cena(`cpu-${taxa}x`, b, cel, (c) => c.send("Emulation.setCPUThrottlingRate", { rate: taxa }), rolar));
  pares.push(
    ...(await Promise.all([
      cena("rede-lenta", b, cel, async (c) => {
        await c.send("Network.enable");
        await c.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 90000 });
      }),
      cena("movimento-reduzido", b, { width: 1440, height: 900, reducedMotion: "reduce" }, null, async (page) => {
        await page.waitForTimeout(800);
        return { parado: await medir(page, 1200) };
      }),
      cena("sem-webgl", semGL, { width: 1440, height: 900 }),
      cena("sem-webgl-celular", semGL, cel),
      cena("contexto-perdido", b, { width: 1440, height: 900 }, null, async (page) => {
        const perdeu = await page.evaluate(() => {
          const c = document.querySelector(".fig-layer canvas");
          const e = c?.getContext("webgl2")?.getExtension("WEBGL_lose_context");
          e?.loseContext();
          return !!e;
        });
        await page.waitForTimeout(1200);
        // O usuário precisa ver a figura (pôster ou cena), nunca um buraco.
        return {
          perdeu,
          posterVisivel: await page.evaluate(() => Number(getComputedStyle(document.querySelector(".fig--main .fig__poster")).opacity) > 0.9),
          cenaViva: await page.evaluate(() => document.documentElement.classList.contains("fig-ready")),
        };
      }),
    ])),
  );
  saida.estresse = Object.fromEntries(pares);
  await b.close();
  await semGL.close();
}

// Parada, a cena não prova nada: aqui a página rola pela montagem inteira
// enquanto os quadros são contados.
const rolarMedindo = (page, ms = 3000) =>
  page.evaluate(
    (dur) =>
      new Promise((res) => {
        const passos = document.querySelector("[data-steps]").getBoundingClientRect();
        const de = scrollY + passos.top - innerHeight / 2;
        const g = window.__gl;
        const [c0, t0] = [g.calls, g.tris];
        const ts = [];
        const ini = performance.now();
        const loop = (t) => {
          ts.push(t);
          const k = (performance.now() - ini) / dur;
          if (k < 1) {
            scrollTo({ top: de + passos.height * k, behavior: "instant" });
            return requestAnimationFrame(loop);
          }
          const d = ts.slice(1).map((x, i) => x - ts[i]).sort((a, b) => a - b);
          const n = d.length;
          res({
            fps: +(1000 / (d.reduce((a, b) => a + b, 0) / n)).toFixed(1),
            p95ms: +d[Math.floor(n * 0.95)].toFixed(1),
            piorMs: +d[n - 1].toFixed(1),
            chamadas: Math.round((g.calls - c0) / n),
            triangulos: Math.round((g.tris - t0) / n),
          });
        };
        requestAnimationFrame(loop);
      }),
    ms,
  );

async function movimento() {
  const b = await gpu();
  const cel = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };
  const abrir = async (opt, cpu = 1) => {
    const ctx = await b.newContext(opt);
    const page = await ctx.newPage();
    await page.addInitScript(espiaoGL);
    const cdp = await ctx.newCDPSession(page);
    await page.goto(URL_, { waitUntil: "load" });
    await pronto(page);
    await page.waitForTimeout(800);
    if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    return { ctx, page, cdp };
  };
  saida.movimento = {};
  for (const [nome, opt, cpu] of [
    ["desktop-1440", { viewport: { width: 1440, height: 900 } }, 1],
    ["ultrawide-2560", { viewport: { width: 2560, height: 1440 } }, 1],
    ["celular-3x", cel, 1],
    ["celular-3x-cpu-4x", cel, 4],
    ["celular-3x-cpu-6x", cel, 6],
  ]) {
    const { ctx, page } = await abrir(opt, cpu);
    saida.movimento[nome] = { ...(await rolarMedindo(page)), nivel: await page.evaluate(() => document.documentElement.dataset.gfx ?? null) };
    await ctx.close();
  }
  // Regulador: a thread fica ocupada 45 ms por quadro, como num aparelho que não aguenta.
  {
    const { ctx, page } = await abrir({ viewport: { width: 1440, height: 900 } });
    const de = await page.evaluate(() => document.documentElement.dataset.gfx ?? null);
    await page.evaluate(() => {
      const pesar = () => {
        const t = performance.now();
        while (performance.now() - t < 45);
        requestAnimationFrame(pesar);
      };
      requestAnimationFrame(pesar);
    });
    await rolarMedindo(page, 6000);
    saida.regulador = { de, para: await page.evaluate(() => document.documentElement.dataset.gfx ?? null) };
    await ctx.close();
  }
  // Sessão longa: 12 idas e voltas e trocas de largura. Memória e texturas não podem subir.
  {
    const { ctx, page, cdp } = await abrir({ viewport: { width: 1440, height: 900 } });
    const heap = async () => {
      await cdp.send("HeapProfiler.collectGarbage");
      const { usedSize } = await cdp.send("Runtime.getHeapUsage");
      return { mb: +(usedSize / 1048576).toFixed(1), texturas: await page.evaluate(() => window.__gl.tex) };
    };
    const ciclo = async (n) => {
      for (let i = 0; i < n; i++) {
        await rolarMedindo(page, 500);
        await page.setViewportSize({ width: i % 2 ? 1440 : 800, height: 900 });
        await page.waitForTimeout(350);
      }
    };
    await ciclo(4);
    const antes = await heap();
    await ciclo(12);
    saida.memoria = { antes, depois: await heap() };
    await ctx.close();
  }
  await b.close();
}

if (MODE === "fotos" || MODE === "tudo") await fotos();
if (MODE === "gpu" || MODE === "tudo") await medirGPU();
if (MODE === "movimento" || MODE === "tudo") await movimento();
if (MODE === "estresse" || MODE === "tudo") await estresse();
writeFileSync(join(OUT, `medidas-${MODE}.json`), JSON.stringify(saida, null, 2));
console.log(JSON.stringify(saida, null, 1));

// Fotografa a peça montada na própria cena 3D e grava a imagem da versão 2D
// (public/figs/cerebro-real.webp): é o que vê quem não tem placa de vídeo.
// Rode de novo sempre que o modelo, a luz ou os materiais mudarem:
//
//   npm run build && npm run start        (em outro terminal)
//   node scripts/cerebro-real.mjs [url]
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const url = process.argv[2] || "http://localhost:3100/";
const W = 1200;
const H = 824; // proporção da vista montada em poster-bounds.json
const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=default", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
await page.goto(`${url}?grafico=ultra`, { waitUntil: "load" });
for (let i = 0; i < 80; i++) {
  await page.mouse.move(20 + (i % 3), 400);
  if (await page.evaluate(() => document.documentElement.classList.contains("fig-ready"))) break;
  await page.waitForTimeout(120);
}
// Só o canvas, sobre fundo transparente, numa moldura com a proporção da foto.
await page.addStyleTag({
  content: `
    html, body, body * { background: transparent !important; border-color: transparent !important; box-shadow: none !important; }
    body * { visibility: hidden !important; }
    .fig-canvas { visibility: visible !important; }
    .fig--main { position: fixed !important; left: 0 !important; top: 0 !important; width: ${W / 2}px !important; height: ${H / 2}px !important; }
    *::before, *::after { content: none !important; }`,
});
await page.evaluate(() => document.querySelector(".fig--main").setAttribute("data-pad", "0 0"));
await page.waitForTimeout(1500);
const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: W / 2, height: H / 2 } });
// O próprio navegador converte para WebP: dispensa biblioteca de imagem.
const webp = await page.evaluate(async (b64) => {
  const img = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]));
  const c = new OffscreenCanvas(img.width, img.height);
  c.getContext("2d").drawImage(img, 0, 0);
  const blob = await c.convertToBlob({ type: "image/webp", quality: 0.82 });
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}, png.toString("base64"));
writeFileSync("public/figs/cerebro-real.webp", Buffer.from(webp));
console.log(`cerebro-real.webp: ${W}x${H}, ${(webp.length / 1024).toFixed(0)} KB`);
await b.close();

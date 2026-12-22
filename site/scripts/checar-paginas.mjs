// Confere TODAS as páginas do site montado, uma a uma, no navegador:
//   - <meta charset> dentro dos primeiros 1024 bytes
//   - uma CSP só, no arquivo e depois que o React assume a página
//   - nenhum script, estilo, fonte ou imagem barrado pela CSP; nenhum evento on*=
//   - todo link, âncora, imagem e fonte interna existe
//
//   node scripts/checar-paginas.mjs ../_site http://localhost:3100/ [saida.json]
import { chromium } from "playwright";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [, , RAIZ = "../_site", URL_ = "http://localhost:3100/", SAIDA] = process.argv;
// Moram em outros repositórios, no mesmo domínio: não estão nesta pasta.
const VIZINHOS = /^\/(lab|configurador-camadas|pdv-lio-demo)(\/|$)/;
const arquivos = readdirSync(RAIZ, { recursive: true })
  .map((f) => String(f).replaceAll("\\", "/"))
  .filter((f) => f.endsWith(".html"));

const achados = [];
const erro = (pagina, regra, detalhe) => achados.push({ pagina, regra, detalhe: String(detalhe).slice(0, 220) });
const html = new Map(arquivos.map((f) => [f, readFileSync(join(RAIZ, f), "utf8")]));
const ids = new Map([...html].map(([f, t]) => [f, new Set([...t.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));

function alvo(caminho) {
  const p = decodeURIComponent(caminho).replace(/^\//, "");
  const cands = p === "" || p.endsWith("/") ? [`${p}index.html`] : [p, `${p}/index.html`, `${p}.html`];
  return cands.find((c) => existsSync(join(RAIZ, c)) && statSync(join(RAIZ, c)).isFile());
}

// 1. No arquivo
let links = 0;
const doApp = arquivos.filter((f) => !f.startsWith("lp/"));
for (const f of arquivos) {
  const t = html.get(f);
  const bytes = Buffer.from(t, "utf8").subarray(0, 1024).toString("latin1");
  if (!/<meta[^>]+charset=/i.test(bytes)) erro(f, "charset", "fora dos primeiros 1024 bytes");
  const csps = t.match(/<meta[^>]+http-equiv="Content-Security-Policy"/gi) || [];
  if (csps.length !== 1) erro(f, "csp-no-arquivo", `${csps.length} políticas`);
  const eventos = t.match(/<[a-z][^>]*\son[a-z]+="/gi) || [];
  if (eventos.length) erro(f, "evento-embutido", eventos[0]);
  const base = `https://x/${f.replace(/index\.html$/, "")}`;
  for (const [, attr, ref] of t.matchAll(/\s(href|src|srcset|content)="([^"]+)"/gi)) {
    const refs = attr.toLowerCase() === "srcset" ? ref.split(",").map((r) => r.trim().split(/\s+/)[0]) : [ref];
    for (let r of refs) {
      r = r.replaceAll("&amp;", "&");
      if (attr.toLowerCase() === "content" && !/^https:\/\/autarktech\.com\.br\/.+\.(png|jpg|webp)/.test(r)) continue;
      if (/^(data|mailto|tel|blob):/.test(r)) continue;
      const u = new URL(r.replace(/^https:\/\/autarktech\.com\.br/, "https://x"), base);
      if (u.host !== "x" || VIZINHOS.test(u.pathname)) continue;
      links++;
      const a = alvo(u.pathname);
      if (!a) erro(f, "link-quebrado", r);
      else if (u.hash.length > 1 && a.endsWith(".html") && !ids.get(a).has(decodeURIComponent(u.hash.slice(1)))) erro(f, "ancora-inexistente", r);
    }
  }
}
// Arquivos que só o CSS conhece (fontes, fundos).
for (const f of readdirSync(RAIZ, { recursive: true }).map((x) => String(x).replaceAll("\\", "/")).filter((x) => x.endsWith(".css"))) {
  for (const [, r] of readFileSync(join(RAIZ, f), "utf8").matchAll(/url\(["']?(?!data:|#|%23)([^"')]+)["']?\)/g)) {
    const u = new URL(r, `https://x/${f}`);
    if (u.host === "x" && !alvo(u.pathname)) erro(f, "arquivo-do-css", r);
  }
}

// 2. No navegador, depois da hidratação
const b = await chromium.launch();
const fila = [...arquivos];
let abertas = 0;
await Promise.all(
  Array.from({ length: 6 }, async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    for (let f = fila.shift(); f; f = fila.shift()) {
      const page = await ctx.newPage();
      await page.addInitScript(() => {
        window.__barrado = [];
        document.addEventListener("securitypolicyviolation", (e) => window.__barrado.push(`${e.effectiveDirective} ${e.blockedURI} ${e.sample}`));
      });
      page.on("pageerror", (e) => erro(f, "erro-de-script", e.message));
      page.on("console", (m) => m.type() === "error" && !(f === "404.html" && /404/.test(m.text())) && erro(f, "console", m.text()));
      page.on("requestfailed", (r) => erro(f, "requisicao", `${r.url()} ${r.failure()?.errorText}`));
      page.on("response", (r) => r.status() >= 400 && f !== "404.html" && erro(f, "requisicao", `${r.status()} ${r.url()}`));
      await page.goto(new URL(f.replace(/index\.html$/, ""), URL_).href, { waitUntil: "load" });
      await page.evaluate(async () => {
        for (const i of document.images) i.loading = "eager";
        await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
        await document.fonts.ready;
        await new Promise((r) => setTimeout(r, 350));
      });
      const r = await page.evaluate(() => ({
        csp: document.querySelectorAll('meta[http-equiv="Content-Security-Policy"]').length,
        barrado: window.__barrado,
        imagens: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.currentSrc || i.src),
        fontes: [...document.fonts].filter((x) => x.status === "error").map((x) => x.family),
        charset: document.characterSet,
      }));
      if (r.csp !== 1) erro(f, "csp-apos-hidratar", `${r.csp} políticas`);
      r.barrado.forEach((x) => erro(f, "barrado-pela-csp", x));
      r.imagens.forEach((x) => erro(f, "imagem-quebrada", x));
      r.fontes.forEach((x) => erro(f, "fonte-quebrada", x));
      if (r.charset !== "UTF-8") erro(f, "charset-lido", r.charset);
      abertas++;
      await page.close();
    }
    await ctx.close();
  }),
);
await b.close();

const resumo = { paginas: arquivos.length, doApp: doApp.length, landings: arquivos.length - doApp.length, abertas, linksInternos: links, achados };
if (SAIDA) writeFileSync(SAIDA, JSON.stringify(resumo, null, 2));
const porRegra = {};
for (const a of achados) (porRegra[a.regra] ??= []).push(a);
console.log(`${abertas}/${arquivos.length} páginas abertas (${doApp.length} do app + ${arquivos.length - doApp.length} landings), ${links} referências internas`);
for (const [r, l] of Object.entries(porRegra)) console.log(`  ${r}: ${l.length}  ex.: ${l.slice(0, 3).map((a) => `${a.pagina} -> ${a.detalhe}`).join(" | ")}`);
console.log(achados.length ? `${achados.length} problemas` : "nenhum problema");
process.exit(achados.length ? 1 : 0);

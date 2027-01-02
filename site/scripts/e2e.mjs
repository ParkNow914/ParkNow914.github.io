// Testes de ponta a ponta dos fluxos que vendem: rode contra o build de produção.
//   npm run build && npm run start      (em outro terminal)
//   node scripts/e2e.mjs [url] [saida.json] [--landings]
// --landings confere também as páginas que moram fora deste app, no mesmo
// domínio (lp/ e assets/ na raiz do repositório): use no site montado ou em produção.
// Cobre o que a CI do site anterior cobria e o que é novo aqui: ilhas estáticas
// funcionando sem hidratação, montagem da Fig. 1, WhatsApp com origem e sem JS.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { regressoes } from "./regressoes.mjs";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const URL = args[0] || "http://localhost:3100/";
const OUT = args[1];
const LANDINGS = process.argv.includes("--landings");
// A mesma chave de site/public/<chave>.txt, que o workflow Publicar usa para
// avisar Bing e cia. (IndexNow) a cada publicação.
const INDEXNOW_KEY = "d4eae759f4b20e14de2f8920e2e65853";
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "ok  " : "FALHOU"}  ${name}${detail ? `  (${detail})` : ""}`);
};

// Espera a rolagem (suave ou não) parar: três leituras iguais seguidas.
async function settle(page, max = 6000) {
  let last = -1;
  let same = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < max) {
    await page.waitForTimeout(150);
    const y = await page.evaluate(() => Math.round(window.scrollY));
    same = y === last ? same + 1 : 0;
    if (same >= 3) return;
    last = y;
  }
}

// "Rede quieta" não quer dizer que a página já ligou: em máquina ocupada (o CI)
// o React assume depois. Espera a condição e, se ela não vier, quem reprova é o check.
const ate = (page, fn, arg = null) => page.waitForFunction(fn, arg, { timeout: 8000 }).catch(() => {});
const comOrigem = (m) =>
  [...document.querySelectorAll('a[href*="wa.me"]:not([data-no-origin])')].every((a) => decodeURIComponent(a.href).includes(m));

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

// 1. Estrutura, SEO e erros de console (desktop)
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const failed = [];
  page.on("requestfailed", (r) => failed.push(r.url()));
  page.on("response", (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`));
  await page.goto(URL, { waitUntil: "networkidle" });

  check("exatamente um h1", (await page.locator("h1").count()) === 1);
  const ld = await page.$$eval('script[type="application/ld+json"]', (els) => els.map((e) => e.textContent));
  let parsed = [];
  try {
    parsed = ld.flatMap((t) => JSON.parse(t));
  } catch {
    parsed = [];
  }
  const types = parsed.map((x) => x["@type"]).sort().join(",");
  check("JSON-LD com Person, ProfessionalService, WebSite e FAQPage", types === "FAQPage,Person,ProfessionalService,WebSite", types);
  check("sem aggregateRating no JSON-LD", !JSON.stringify(parsed).includes("aggregateRating"));
  const icones = await page.$$eval('link[rel="icon"]', (els) => els.map((e) => e.getAttribute("href").split("?")[0]));
  check("favicon .ico e SVG declarados no <head>", icones.includes("/favicon.ico") && icones.includes("/icon.svg"), icones.join(", "));
  check("12 seções endereçadas", (await page.locator("[data-section]").count()) === 12);
  check("10 fichas de sistema", (await page.locator("article.sheet").count()) === 10);
  check("6 depoimentos", (await page.locator(".field__row").count()) === 6);
  check("relatório de campo com 13 avaliações", (await page.locator(".field-sum__figs dd").first().textContent()).trim() === "13");

  // Ilhas estáticas: HTML sem hidratação ainda funciona
  const faq = page.locator(".trouble__row").first();
  await faq.locator("summary").click();
  check("FAQ abre (details nativo na ilha estática)", await faq.evaluate((d) => d.open));
  await page.locator('a[href="#sys-05"]').first().click();
  await settle(page);
  const sheetTop = await page.locator("#sys-05").evaluate((el) => el.getBoundingClientRect().top);
  check("link interno do registro leva à ficha", sheetTop > -20 && sheetTop < 400, `top=${Math.round(sheetTop)}`);

  // Calculadora (§6)
  const readout = page.locator(".readout__v");
  const before = await readout.textContent();
  const slider = page.locator(".scale input").first();
  await slider.evaluate((el) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(el, "8");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(200);
  const after = await readout.textContent();
  check("calculadora recalcula ao mover a escala", before !== after && after.includes("73.920"), `${before} -> ${after}`);
  const cta = await page.locator(".readout .btn").getAttribute("href");
  check("CTA da calculadora leva o valor ao WhatsApp", decodeURIComponent(cta).includes("73.920"));

  // Ordem de serviço (§11): abre o WhatsApp com a mensagem montada
  await page.evaluate(() => {
    window.__opened = [];
    window.open = (u) => {
      window.__opened.push(u);
      return null;
    };
  });
  await page.locator(".os input").first().fill("Marina");
  await page.locator(".os input").nth(1).fill("salão em Lorena");
  await page.locator(".os textarea").fill("agenda no WhatsApp");
  await page.locator(".os .btn").click();
  const opened = decodeURIComponent((await page.evaluate(() => window.__opened[0])) || "");
  check("ordem de serviço monta a mensagem do WhatsApp", opened.includes("Sou Marina") && opened.includes("salão em Lorena") && opened.includes("agenda no WhatsApp"));

  // O botão que fecha a venda precisa continuar legível com o mouse em cima dele.
  await page.locator(".os .btn").hover();
  await page.waitForTimeout(400);
  const contraste = await page.locator(".os .btn").evaluate((el) => {
    const luz = (c) => {
      const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const st = getComputedStyle(el);
    const [a, b] = [luz(st.color), luz(st.backgroundColor)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  check("botão Enviar legível com o mouse em cima", contraste >= 4.5, `contraste ${contraste.toFixed(2)}`);

  // Índice (TOC): abre, fecha com Esc e devolve o foco
  await page.locator(".rh__index").click();
  const tocOpen = await page.locator("#indice").isVisible();
  await page.keyboard.press("Escape");
  const tocClosed = !(await page.locator("#indice").isVisible());
  const focusBack = await page.evaluate(() => document.activeElement?.classList.contains("rh__index"));
  check("índice abre, fecha com Esc e devolve o foco", tocOpen && tocClosed && focusBack);

  // Imagens: todo arquivo carregou
  await page.evaluate(async () => {
    for (const img of document.images) img.loading = "eager";
    await Promise.all([...document.images].map((i) => (i.complete ? 1 : new Promise((r) => (i.onload = i.onerror = r)))));
  });
  const broken = await page.$$eval("img", (imgs) => imgs.filter((i) => !i.naturalWidth).map((i) => i.src));
  check("todas as imagens carregam", broken.length === 0, broken.join(" "));
  check("nenhum request falhou", failed.length === 0, failed.slice(0, 3).join(" "));
  check("nenhum erro no console", errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
}

// 1b. Fig. 1: qualidade conforme a placa, versão 2D, placa perdida e celular.
// Aqui a placa é simulada por software, então o 3D é pedido por ?grafico=.
{
  const figura = async (query, opt = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opt });
    const page = await ctx.newPage();
    const pedidos = [];
    page.on("request", (r) => pedidos.push(r.url()));
    await page.addInitScript(() => {
      window.__desenhos = 0;
      for (const n of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
        const f = WebGL2RenderingContext.prototype[n];
        WebGL2RenderingContext.prototype[n] = function (...a) {
          window.__desenhos++;
          return f.apply(this, a);
        };
      }
    });
    await page.goto(`${URL}${query}`, { waitUntil: "networkidle" });
    const antes = pedidos.length;
    await page.mouse.move(700, 400);
    await page.mouse.move(705, 400);
    await page
      .waitForFunction(() => document.documentElement.classList.contains("fig-ready") || document.documentElement.dataset.gfx === "seguro", null, { timeout: 45000 })
      .catch(() => {});
    return { ctx, page, antes, pedidos };
  };
  const ultimoPasso = async (page) => {
    await page.evaluate(() => document.querySelector('[data-step="5"]').scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForFunction(() => document.querySelector(".fig--main")?.getAttribute("data-fig") === "running", null, { timeout: 15000 }).catch(() => {});
    return page.locator(".fig--main").getAttribute("data-fig");
  };
  const opacidade = (page, sel) => page.locator(sel).evaluate((el) => Number(getComputedStyle(el).opacity));

  await Promise.all([
    (async () => {
      const { ctx, page, antes, pedidos } = await figura("");
      const js = pedidos.slice(antes).filter((u) => u.endsWith(".js"));
      check("sem placa de vídeo: versão 2D, sem baixar o motor 3D", (await page.evaluate(() => document.documentElement.dataset.gfx)) === "seguro" && js.length === 0, js.join(" "));
      const fig = await ultimoPasso(page);
      await ate(page, () => document.querySelector(".fig--main .fig__still")?.naturalWidth > 0);
      await page.waitForTimeout(700);
      const foto = await page.locator(".fig--main .fig__still").evaluate((i) => i.naturalWidth);
      check("versão 2D: a foto da peça montada aparece no último passo", fig === "running" && foto > 0 && (await opacidade(page, ".fig--main .fig__still")) > 0.9, `${fig} ${foto}px`);
      await ctx.close();
    })(),
    (async () => {
      const { ctx, page } = await figura("?grafico=economia");
      check("3D carrega na primeira interação", await page.evaluate(() => document.documentElement.classList.contains("fig-ready")));
      // As anotações são SVG por cima do canvas: sem elas a figura perde a leitura.
      const anotado = (sel) => page.waitForFunction((s) => [...document.querySelectorAll(s)].filter((g) => Number(g.getAttribute("opacity")) > 0.9).length, sel, { timeout: 15000 }).then((h) => h.jsonValue(), () => 0);
      await page.waitForFunction(() => [...document.querySelectorAll(".fig-overlay > g:has(> .fig-balloon)")].every((g) => Number(g.getAttribute("opacity")) > 0.9), null, { timeout: 15000 }).catch(() => {});
      const baloes = await anotado(".fig-overlay > g:has(> .fig-balloon)");
      await page.mouse.move(1080, 400);
      check("capa com os 9 balões e a lente de detalhe", baloes === 9 && (await anotado(".fig-lente")) === 1, `${baloes} balões`);
      const troca = page.locator(".fig--main .fig__troca");
      await troca.click();
      check("botão troca desenho por peça real", (await troca.textContent()) === "Ver o desenho", await troca.textContent());
      const fig = await ultimoPasso(page);
      check("montagem chega a OPERANDO no último passo", fig === "running" && (await anotado(".fig-overlay > g:has(.fig-tag)")) === 1, fig);
      // Parada, a cena não desenha: é a bateria do visitante.
      // Placa emulada demora a assentar: vale o primeiro segundo inteiro sem desenho.
      let gasto = -1;
      for (let i = 0; i < 20 && gasto !== 0; i++) {
        const n0 = await page.evaluate(() => window.__desenhos);
        await page.waitForTimeout(1000);
        gasto = (await page.evaluate(() => window.__desenhos)) - n0;
      }
      check("cena parada não gasta placa de vídeo", gasto === 0, `${gasto} chamadas em 1 s`);
      await page.evaluate(() => document.querySelector(".fig-canvas").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext());
      await page.waitForTimeout(700);
      const visivel = Math.max(await opacidade(page, ".fig--main .fig__poster"), await opacidade(page, ".fig--main .fig__still").catch(() => 0));
      check("placa perdida no meio da visita: a figura 2D assume", visivel > 0.9, `opacidade ${visivel}`);
      await ctx.close();
    })(),
    (async () => {
      const ruins = [];
      for (const [width, height] of [[360, 740], [768, 1024]]) {
        const { ctx, page } = await figura("", { viewport: { width, height } });
        for (const passo of [1, 2, 4]) {
          // O texto do passo cruza a figura presa: ele tem de passar por baixo.
          const por = await page.evaluate((n) => {
            const t = document.querySelector(`[data-step="${n}"] .step__title`);
            const f = document.querySelector(".fig--main").getBoundingClientRect();
            window.scrollBy({ top: t.getBoundingClientRect().top - (f.height * 0.5 + 56), behavior: "instant" });
            const r = t.getBoundingClientRect();
            const fig = document.querySelector(".fig--main");
            fig.style.pointerEvents = "auto";
            const el = document.elementFromPoint(r.left + 20, r.top + 12);
            fig.style.pointerEvents = "";
            return Boolean(el?.closest(".fig--main"));
          }, passo);
          if (!por) ruins.push(`${width}px passo ${passo + 1}`);
        }
        await ctx.close();
      }
      check("celular e tablet: o texto dos passos passa por baixo da figura", ruins.length === 0, ruins.join(", "));
    })(),
    (async () => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await page.goto(URL, { waitUntil: "load" });
      const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
      const scripts = csp.split(";").find((d) => d.trim().startsWith("script-src")) || "";
      const rodou = await page.evaluate(() => {
        const s = document.createElement("script");
        s.textContent = "window.__invadiu = 1";
        document.body.append(s);
        return Boolean(window.__invadiu);
      });
      check("CSP barra script injetado na página", !scripts.includes("unsafe-inline") && scripts.includes("sha256-") && !rodou);
      await ctx.close();
    })(),
  ]);
}

// 2. Origem da conversa: UTM carimbada nos links do WhatsApp
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${URL}?utm_source=instagram&utm_medium=bio`, { waitUntil: "networkidle" });
  await ate(page, comOrigem, "[instagram/bio]");
  const hrefs = await page.$$eval('a[href*="wa.me"]:not([data-no-origin])', (as) => as.map((a) => decodeURIComponent(a.href)));
  check("todo link de WhatsApp carrega a origem", hrefs.length > 5 && hrefs.every((h) => h.includes("[instagram/bio]")), `${hrefs.length} links`);
  // Outra visita (aba nova): a origem da anterior não pode vazar para ela.
  const limpa = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await limpa.goto(URL, { waitUntil: "networkidle" });
  const clean = await limpa.$$eval('a[href*="wa.me"]:not([data-no-origin])', (as) => as.every((a) => !decodeURIComponent(a.href).includes("[")));
  check("sem UTM, a mensagem fica intacta", clean);
  await ctx.close();
}

// 3. Sem JavaScript: conteúdo e WhatsApp continuam
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: "load" });
  const wa = await page.locator('.cover a[href*="wa.me"]').count();
  const visible = await page.locator("#sys-01").isVisible();
  check("sem JS: CTA do WhatsApp e fichas continuam", wa > 0 && visible);
  await ctx.close();
}

// 3b. Endereços da home anterior e página 404
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const legacy = { projetos: "sistemas", contato: "assistencia", faq: "problemas", calculadora: "dimensionamento" };
  const wrong = [];
  for (const [old, now] of Object.entries(legacy)) {
    await page.goto(`${URL}#${old}`, { waitUntil: "networkidle" });
    await settle(page);
    const top = await page.locator(`#${now}`).evaluate((el) => el.getBoundingClientRect().top);
    if (top < -400 || top > 400) wrong.push(`#${old} -> top ${Math.round(top)}`);
  }
  check("links antigos (#projetos, #contato, #faq, #calculadora) caem na seção certa", wrong.length === 0, wrong.join(", "));
  const res = await page.goto(new globalThis.URL("pagina-que-nao-existe", URL).href);
  const home = await page.locator('a[href="/"]').count();
  check("endereço inexistente responde 404 com caminho de volta", res.status() === 404 && home > 0, `status ${res.status()}`);
  if (LANDINGS) {
    const paths = ["lp/agenda/", "lp/atendimento/", "lp/juridico/", "lp/delivery/", "lp/lp.css", "assets/logo-mark.svg", "assets/foto-240.webp", "assets/fonts/fonts.css", "sw.js", ".well-known/security.txt"];
    const bad = [];
    for (const p of paths) {
      const r = await page.request.get(new globalThis.URL(p, URL).href);
      if (r.status() !== 200) bad.push(`${p} ${r.status()}`);
    }
    check("landings e assets das landings respondem 200", bad.length === 0, bad.join(", "));
  }
  await ctx.close();
}

// 3c. Notas de campo, RSS, llms.txt e IndexNow: o que leva o site para fora dele
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const abs = (p) => new globalThis.URL(p, URL).href;

  await page.goto(URL, { waitUntil: "networkidle" });
  check("home mostra as 3 notas mais recentes", (await page.locator(".notas-home .notas__item").count()) === 3);

  await page.goto(abs("notas/"), { waitUntil: "networkidle" });
  const links = await page.$$eval(".notas__t a", (as) => as.map((a) => a.getAttribute("href")));
  check("índice das notas lista as notas publicadas", links.length >= 12, `${links.length} notas`);

  await page.goto(abs(`${links[0].replace(/^\//, "")}`), { waitUntil: "networkidle" });
  const h1 = await page.locator("h1").count();
  const ld = await page.$$eval('script[type="application/ld+json"]', (els) => els.map((e) => JSON.parse(e.textContent)));
  const tipos = ld.flat().map((x) => x["@type"]).sort().join(",");
  check("nota tem um h1 e JSON-LD de artigo com trilha", h1 === 1 && tipos === "BlogPosting,BreadcrumbList", tipos);
  const titulo = (await page.locator("h1").textContent()).trim();
  const cta = decodeURIComponent((await page.locator(".nota__cta a.btn").getAttribute("href")) || "");
  check("CTA da nota leva o título dela para o WhatsApp", cta.includes(titulo));
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  const canon = await page.locator('link[rel="canonical"]').getAttribute("href");
  const ogOk = (await page.request.get(abs(new globalThis.URL(og).pathname.slice(1)))).status() === 200;
  check("nota tem canonical e imagem de compartilhamento própria", ogOk && canon.endsWith(links[0]), `${canon}`);

  await page.goto(`${abs(links[0].slice(1))}?utm_source=instagram&utm_medium=bio`, { waitUntil: "networkidle" });
  await ate(page, comOrigem, "[instagram/bio]");
  const zap = decodeURIComponent((await page.locator(".partilha__zap").getAttribute("href")) || "");
  const ctaUtm = decodeURIComponent((await page.locator(".nota__cta a.btn").getAttribute("href")) || "");
  check("origem vai para a conversa com a Autark, não para o link de mandar a um amigo", ctaUtm.includes("[instagram/bio]") && !zap.includes("["));

  // A origem de entrada acompanha a visita: entra pela home com UTM, abre uma nota.
  await page.goto(`${URL}?utm_source=linkedin&utm_medium=post`, { waitUntil: "networkidle" });
  await page.goto(abs(links[1].slice(1)), { waitUntil: "networkidle" });
  await ate(page, comOrigem, "[linkedin/post]");
  const ctaDepois = decodeURIComponent((await page.locator(".nota__cta a.btn").getAttribute("href")) || "");
  check("origem da entrada segue na nota aberta depois", ctaDepois.includes("[linkedin/post]"));

  const feed = await (await page.request.get(abs("notas/feed.xml"))).text();
  check("RSS lista todas as notas", (feed.match(/<item>/g) || []).length === links.length, `${(feed.match(/<item>/g) || []).length} itens`);
  const llms = await page.request.get(abs("llms.txt"));
  check("llms.txt responde para assistentes de IA", llms.status() === 200 && (await llms.text()).startsWith("# Autark"));
  const mapa = await (await page.request.get(abs("sitemap.xml"))).text();
  check("sitemap inclui as notas", mapa.includes("/notas/") && (mapa.match(/\/notas\/[a-z0-9-]+\//g) || []).length === links.length);
  const chave = (await (await page.request.get(abs(`${INDEXNOW_KEY}.txt`))).text()).trim();
  check("chave do IndexNow publicada", chave === INDEXNOW_KEY);
  check("notas sem erro no console", errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
}

// 3d. Páginas avulsas: uma por sistema, Vale do Paraíba e privacidade
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const abs = (p) => new globalThis.URL(p, URL).href;
  const tiposLd = async () =>
    (await page.$$eval('script[type="application/ld+json"]', (els) => els.map((e) => JSON.parse(e.textContent))))
      .flat()
      .map((x) => x["@type"])
      .sort()
      .join(",");

  await page.goto(URL, { waitUntil: "networkidle" });
  check("cada ficha da home leva à página do sistema", (await page.locator('.sheet a[href^="/sistemas/"]').count()) === 10);
  check("rodapé leva à política de privacidade", (await page.locator('.colophon a[href="/privacidade/"]').count()) === 1);

  await page.goto(abs("sistemas/"), { waitUntil: "networkidle" });
  const sis = await page.$$eval(".notas__t a", (as) => as.map((a) => a.getAttribute("href")));
  check("registro lista os 10 sistemas com página própria", sis.length === 10 && sis.every((h) => /^\/sistemas\/[a-z0-9-]+\/$/.test(h)), `${sis.length}`);

  await page.goto(abs("sistemas/bia/"), { waitUntil: "networkidle" });
  const h1 = (await page.locator("h1").textContent()).trim();
  const tipos = await tiposLd();
  check("página do sistema tem h1 e JSON-LD com trilha", h1 === "Bia" && tipos === "BreadcrumbList,CreativeWork", `${h1} ${tipos}`);
  const cta = decodeURIComponent((await page.locator(".nota__cta a.btn").getAttribute("href")) || "");
  check("CTA do sistema leva o nome dele para o WhatsApp", cta.includes("Bia"));
  check("página do sistema lista as notas sobre ele", (await page.locator(".bloco .notas__item").count()) > 0);
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  check("página do sistema tem imagem de compartilhamento própria", (await page.request.get(abs(new globalThis.URL(og).pathname.slice(1)))).status() === 200, og);

  await page.goto(abs("vale-do-paraiba/"), { waitUntil: "networkidle" });
  const cidades = await page.locator(".cidades li").count();
  const ld = (await page.$$eval('script[type="application/ld+json"]', (els) => els.map((e) => JSON.parse(e.textContent)))).flat();
  const servico = ld.find((x) => x["@type"] === "Service");
  check("Vale do Paraíba: 7 cidades na página e no JSON-LD", cidades === 7 && servico?.areaServed?.length === 8, `${cidades} cidades`);

  await page.goto(abs("pacotes/"), { waitUntil: "networkidle" });
  const precos = await page.locator(".pacote__preco").allTextContents();
  check("pacotes mostram os 3 preços fechados", precos.length === 3 && precos[0].includes("R$ 1.490"), precos.join(" | "));
  const cadastro = await page.locator(".produto a.btn").first().getAttribute("href");
  check("produto pronto leva ao cadastro grátis", (cadastro || "").includes("agendazap-three.vercel.app/signup"), cadastro);
  await page.evaluate(() => {
    window.__opened = [];
    window.open = (u) => {
      window.__opened.push(u);
      return null;
    };
  });
  await page.locator(".briefing select").selectOption({ index: 1 });
  await page.locator(".briefing input[type=text]").first().fill("Rafael");
  await page.locator(".briefing .btn").click();
  const briefing = decodeURIComponent((await page.evaluate(() => window.__opened[0])) || "");
  check("briefing monta o pedido no WhatsApp", briefing.includes("Briefing do pacote") && briefing.includes("Rafael"));

  await page.goto(abs("privacidade/"), { waitUntil: "networkidle" });
  check("política de privacidade publicada", (await page.locator("h1").textContent()).includes("privacidade"));

  const mapa = await (await page.request.get(abs("sitemap.xml"))).text();
  check("sitemap inclui sistemas, Vale, pacotes e privacidade", ["/sistemas/", "/sistemas/bia/", "/vale-do-paraiba/", "/pacotes/", "/privacidade/"].every((p) => mapa.includes(`${p}</loc>`)));
  if (LANDINGS) {
    const lp = await (await page.request.get(abs("lp/agenda/"))).text();
    const ogLp = (await page.request.get(abs("lp/og/agenda.png"))).status();
    check("landing leva à privacidade e tem imagem nova", lp.includes('href="/privacidade/"') && lp.includes("/lp/og/agenda.png") && ogLp === 200, `og ${ogLp}`);
  }
  check("páginas avulsas sem erro no console", errors.length === 0, errors.slice(0, 2).join(" | "));
  await ctx.close();
}

// 4. Sem rolagem horizontal em 8 larguras
await Promise.all([320, 360, 390, 414, 768, 1024, 1440, 2560].map(async (w) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: "networkidle" });
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check(`sem rolagem horizontal em ${w}px`, sw <= w, `scrollWidth=${sw}`);
  await ctx.close();
}));
{
  const largos = [];
  for (const w of [320, 390]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    const page = await ctx.newPage();
    for (const p of ["sistemas/", "sistemas/acerto/", "vale-do-paraiba/", "pacotes/", "privacidade/"]) {
      await page.goto(new globalThis.URL(p, URL).href, { waitUntil: "networkidle" });
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      if (sw > w) largos.push(`${p} ${w}px=${sw}`);
    }
    await ctx.close();
  }
  check("páginas avulsas sem rolagem horizontal em 320 e 390px", largos.length === 0, largos.join(", "));
}

// 5. Movimento reduzido: máquina montada e estática, com opção de animar
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: "networkidle" });
  await ate(page, () => document.getElementById("stage")?.dataset.motion);
  const motion = await page.locator("#stage").getAttribute("data-motion");
  const toggle = await page.locator(".fig__motion").isVisible();
  check("movimento reduzido: montagem estática com botão para animar", motion === "static" && toggle, motion);
  await ctx.close();
}

// 6. Falhas que já foram ao ar: 3D que não baixa, foco invisível, origem perdida
await regressoes({ browser, url: URL, check, landings: LANDINGS });

await browser.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} verificações passaram`);
if (OUT) writeFileSync(OUT, JSON.stringify({ url: URL, date: new Date().toISOString(), passed, total: results.length, results }, null, 2));
process.exit(passed === results.length ? 0 : 1);

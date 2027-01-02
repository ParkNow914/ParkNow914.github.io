// Falhas que já foram ao ar uma vez e não podem voltar: o 3D que não baixa e
// derrubava a página, o foco do teclado da cor do fundo e o anúncio que perdia a
// origem ao passar por "ver o preço". Roda dentro do e2e.mjs, e também sozinho:
//   node scripts/regressoes.mjs [url] [--landings]
import { pathToFileURL } from "node:url";

const LPS = ["agenda", "atendimento", "delivery", "juridico"];
const TELAS = [
  { nome: "desktop", viewport: { width: 1440, height: 900 } },
  { nome: "celular", viewport: { width: 390, height: 844 }, hasTouch: true },
];

// Percorre a página com Tab e devolve os focos que não se enxergam: contorno
// ausente ou com menos de 3:1 contra o fundo em volta (WCAG 1.4.11 e 2.4.7).
async function focosApagados(page) {
  const ruins = [];
  let vistos = 0;
  for (; vistos < 400; vistos++) {
    await page.keyboard.press("Tab");
    const foco = await page.evaluate(async () => {
      // A cor do contorno entra por transição, mesmo com movimento reduzido:
      // lida no mesmo quadro, ainda é a antiga e o teste mente.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await Promise.all(document.activeElement?.getAnimations().map((a) => a.finished.catch(() => {})) ?? []);
      const el = document.activeElement;
      if (!el || el === document.body || el.dataset.jaFocado) return null;
      el.dataset.jaFocado = "1";
      const tinta = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const rgba = (cor) => {
        tinta.clearRect(0, 0, 1, 1);
        tinta.fillStyle = cor;
        tinta.fillRect(0, 0, 1, 1);
        return [...tinta.getImageData(0, 0, 1, 1).data];
      };
      const luz = (c) => {
        const [r, g, b] = c.map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      // O contorno pode estar no próprio elemento ou na caixa que o contém (:has).
      let dono = el;
      const contorno = (n) => {
        const s = getComputedStyle(n);
        return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 1;
      };
      while (dono && !contorno(dono)) dono = dono.parentElement;
      const nome = `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || el.id).trim().slice(0, 32)}"`;
      if (!dono) return { nome, razao: 0 };
      let fundo = dono.parentElement;
      while (fundo && rgba(getComputedStyle(fundo).backgroundColor)[3] < 250) fundo = fundo.parentElement;
      const a = luz(rgba(getComputedStyle(dono).outlineColor).slice(0, 3));
      const b = luz((fundo ? rgba(getComputedStyle(fundo).backgroundColor) : [255, 255, 255]).slice(0, 3));
      return { nome, razao: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
    if (!foco) break;
    if (foco.razao < 3) ruins.push(`${foco.nome} ${foco.razao.toFixed(2)}:1`);
  }
  return { ruins, vistos };
}

// Quatro janelas por vez: com todas juntas, uma máquina ocupada (o CI) deixa de
// desenhar alguma delas e o clique espera para sempre.
async function emFila(tarefas, fazer, vagas = 4) {
  const fila = [...tarefas];
  await Promise.all(Array.from({ length: vagas }, async () => {
    while (fila.length) await fazer(fila.shift());
  }));
}

export async function regressoes({ browser, url, check, landings }) {
  const abs = (p) => new URL(p, url).href;
  const ler = (href) => decodeURIComponent(href || "");

  // O arquivo do 3D não chega: rede que cai, ou deploy novo com a aba aberta.
  const semMotor = TELAS.flatMap((t) => ["rede caiu", "404"].map((falha) => ({ ...t, falha })));
  await emFila(semMotor, async ({ nome, falha, ...tela }) => {
    const ctx = await browser.newContext(tela);
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(abs("?grafico=economia"), { waitUntil: "networkidle" });
    let barrados = 0;
    await page.route("**/*.js", (r) => {
      barrados++;
      return falha === "404" ? r.fulfill({ status: 404, contentType: "text/html", body: "404" }) : r.abort();
    });
    await page.mouse.move(200, 300);
    await page.mouse.move(210, 300);
    await page.waitForFunction(() => document.documentElement.dataset.gfx === "seguro" || !document.querySelector("article.sheet"), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(500);
    const estado = await page.evaluate(() => ({
      fichas: document.querySelectorAll("article.sheet").length,
      foto: document.querySelectorAll(".fig__still").length,
      zap: document.querySelectorAll('a[href*="wa.me"]').length,
      ingles: /couldn.t load|went wrong|application error/i.test(document.body.innerText),
    }));
    const ok = barrados > 0 && estado.fichas === 10 && estado.foto > 0 && estado.zap > 5 && !estado.ingles && !erros.length;
    check(`3D não baixou (${falha}, ${nome}): a página continua inteira, em 2D`, ok, `${barrados} barrados, ${JSON.stringify(estado)} ${erros.slice(0, 1).join("")}`);
    await ctx.close();
  });

  // Foco do teclado visível em cada parada do Tab.
  const paginas = ["", "pacotes/", "sistemas/bia/", "notas/", "privacidade/", ...(landings ? ["lp/agenda/"] : [])];
  // Uma janela por página: o foco do teclado é de quem está na frente.
  await emFila(TELAS.flatMap((t) => paginas.map((p) => ({ ...t, p }))), async ({ nome, p, ...tela }) => {
    const ctx = await browser.newContext({ ...tela, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(abs(p), { waitUntil: "networkidle" });
    const { ruins, vistos } = await focosApagados(page);
    check(`foco do teclado visível em /${p} (${nome})`, vistos > 3 && !ruins.length, `${vistos} paradas${ruins.length ? `; apagados: ${ruins.join(", ")}` : ""}`);
    await ctx.close();
  });

  // Do anúncio ao WhatsApp, passando pelo preço.
  if (!landings) return;
  await emFila(TELAS.flatMap((t) => LPS.map((lp) => ({ ...t, lp }))), async ({ nome, lp, ...tela }) => {
    const perdidos = [];
    const visita = async (query, marca) => {
      const ctx = await browser.newContext(tela);
      const page = await ctx.newPage();
      // Só a marca certa: nem faltando, nem com a da landing junto.
      const certo = (h) => h.includes(marca) && h.match(/\[[^\]]+\]/g).length === 1;
      const conferir = async (onde) => {
        await page.waitForFunction((m) => [...document.querySelectorAll('a[href*="wa.me"]:not([data-no-origin])')].some((a) => decodeURIComponent(a.href).includes(m)), marca, { timeout: 8000 }).catch(() => {});
        const hrefs = (await page.$$eval('a[href*="wa.me"]:not([data-no-origin])', (as) => as.map((a) => a.href))).map(ler);
        if (!hrefs.length || !hrefs.every(certo)) perdidos.push(`${query || "sem UTM"} em ${onde}: ${hrefs.find((h) => !certo(h))?.slice(-40)}`);
      };
      await page.goto(abs(`lp/${lp}/${query}`), { waitUntil: "networkidle" });
      if (query) await conferir("landing");
      await page.locator('a[href*="/pacotes/"]').first().click();
      await page.waitForURL("**/pacotes/**");
      await conferir("pacotes");
      await page.evaluate(() => {
        window.__opened = [];
        window.open = (u) => (window.__opened.push(u), null);
      });
      await page.locator(".briefing input[type=text]").first().fill("Rafael");
      await page.locator(".briefing .btn").click();
      const pedido = ler(await page.evaluate(() => window.__opened[0]));
      if (!certo(pedido)) perdidos.push(`${query || "sem UTM"} no briefing: ${pedido.slice(-40)}`);
      // A marca da landing leva à home: a origem continua a do anúncio.
      if (query) {
        await page.goto(abs(`lp/${lp}/${query}`), { waitUntil: "networkidle" });
        await page.locator("a.marca").click();
        await page.waitForURL(abs(""));
        await conferir("home");
      }
      await ctx.close();
    };
    await visita("?utm_source=teste&utm_campaign=c1", "[teste/c1]");
    await visita("?utm_source=instagram&utm_medium=cpc&utm_campaign=c1&utm_content=video-2", "[instagram/cpc/c1/video-2]");
    await visita("", `[lp/${lp}]`);
    check(`/lp/${lp}/ leva a origem do anúncio até o WhatsApp (${nome})`, !perdidos.length, perdidos.join(" | "));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = await import("playwright");
  const url = process.argv.slice(2).find((a) => !a.startsWith("--")) || "http://localhost:3100/";
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  let falhas = 0;
  let total = 0;
  const check = (nome, ok, detalhe = "") => {
    total++;
    if (!ok) falhas++;
    console.log(`${ok ? "ok  " : "FALHOU"}  ${nome}${detalhe ? `  (${detalhe})` : ""}`);
  };
  await regressoes({ browser, url, check, landings: process.argv.includes("--landings") });
  await browser.close();
  console.log(`\n${total - falhas}/${total} verificações passaram`);
  process.exit(falhas ? 1 : 0);
}

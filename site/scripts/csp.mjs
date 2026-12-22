// Escreve a política de segurança (CSP) em cada página, depois do build. Só roda
// o que tem o hash dela ou mora no próprio domínio: um script injetado (falha
// futura, proxy, extensão) não tem hash e o navegador não executa.
//
// Vai em <meta> porque o GitHub Pages não deixa configurar cabeçalhos. Nenhuma
// origem de terceiros aparece de propósito: o site vende LGPD, então fonte,
// imagem e 3D saem todos do próprio domínio. `frame-ancestors` fica de fora
// porque o navegador ignora essa diretiva quando ela vem por <meta>.
//
// Roda sozinho no fim de `npm run build` (postbuild).
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const raiz = process.argv[2] || "out";
const politica = (hashes) =>
  [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "img-src 'self' data:",
    "font-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `script-src 'self' ${hashes.join(" ")}`,
    "connect-src 'self'",
    "worker-src 'none'",
    "manifest-src 'self'",
    "form-action 'none'",
    "upgrade-insecure-requests",
  ].join("; ");

const paginas = readdirSync(raiz, { recursive: true }).map(String).filter((f) => f.endsWith(".html"));
let total = 0;
for (const rel of paginas) {
  const arq = join(raiz, rel);
  const html = readFileSync(arq, "utf8").replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, "");
  const hashes = new Set();
  for (const [, attrs, corpo] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    // Arquivo externo cai em 'self'; bloco de dados (JSON-LD) não é executado.
    if (/\bsrc=/.test(attrs) || /type="application\/(ld\+)?json"/.test(attrs)) continue;
    hashes.add(`'sha256-${createHash("sha256").update(corpo, "utf8").digest("base64")}'`);
  }
  // Logo no começo do <head>, porque a política só vale para o que vem depois
  // dela. O charset fica na frente: o navegador só o procura nos primeiros 1024 bytes.
  const pronto = html.replace(
    /<head>(<meta charset="utf-8"\/?>)?/i,
    (inicio) => `${inicio}<meta http-equiv="Content-Security-Policy" content="${politica([...hashes])}"/>`,
  );
  // Página sem política é erro de build, não aviso: iria ao ar desprotegida.
  if (pronto === html) throw new Error(`${rel}: não achei o <head> para escrever a CSP`);
  total += hashes.size;
  writeFileSync(arq, pronto);
}
console.log(`csp: ${paginas.length} páginas, ${total} scripts por hash`);

<a href="https://autarktech.com.br/">
  <img src=".github/readme/banner.png" alt="Autark, Prancha Técnica. Sistemas que trabalham sozinhos enquanto você cresce. Ao lado, a Fig. 1: o Cérebro Autark em vista explodida, em traço isométrico sobre papel quadriculado." width="100%" />
</a>

<p align="center">
  <a href="https://autarktech.com.br/"><img src="https://img.shields.io/badge/no_ar-autarktech.com.br-0d7050?style=flat-square&labelColor=1b1f22" alt="No ar em autarktech.com.br" /></a>
  <a href="https://github.com/ParkNow914/ParkNow914.github.io/actions/workflows/publicar.yml"><img src="https://img.shields.io/github/actions/workflow/status/ParkNow914/ParkNow914.github.io/publicar.yml?branch=main&style=flat-square&label=publicar&labelColor=1b1f22" alt="Workflow Publicar" /></a>
  <a href="https://github.com/ParkNow914/ParkNow914.github.io/actions/workflows/quality.yml"><img src="https://img.shields.io/github/actions/workflow/status/ParkNow914/ParkNow914.github.io/quality.yml?branch=main&style=flat-square&label=qualidade&labelColor=1b1f22" alt="Workflow Qualidade" /></a>
  <a href="https://github.com/ParkNow914/ParkNow914.github.io/actions/workflows/disponibilidade.yml"><img src="https://img.shields.io/github/actions/workflow/status/ParkNow914/ParkNow914.github.io/disponibilidade.yml?branch=main&style=flat-square&label=disponibilidade&labelColor=1b1f22" alt="Workflow Disponibilidade" /></a>
  <img src="https://img.shields.io/badge/Lighthouse-100_desktop_·_95_celular-0d7050?style=flat-square&labelColor=1b1f22" alt="Lighthouse: 100 no desktop, 95 no celular" />
  <img src="https://img.shields.io/badge/requests_a_terceiros-0-e4e8e6?style=flat-square&labelColor=1b1f22" alt="Nenhum request a terceiros" />
</p>

Este repositório é tudo o que vai ao ar em **[autarktech.com.br](https://autarktech.com.br/)**, o domínio da Autark, estúdio de automação com IA de Alisson Santos.

A home é a **Prancha Técnica**: um jogo de pranchas de projeto executivo. Cada seção é uma folha de papel vegetal com moldura, régua e legenda, assinada pelo responsável técnico. Quem chega pelo Instagram ou por um anúncio lê o que a Autark faz no formato de um projeto, e cada afirmação vem com prova: sistema em produção, demo aberta, avaliação copiada como o cliente escreveu.

<table>
<tr>
<td width="46%" valign="top">
<picture>
  <source srcset=".github/readme/fig1-montagem.webp" type="image/webp" />
  <img src=".github/readme/fig1-montagem.gif" alt="A Fig. 1 se montando: a máquina sai do desenho em traço, as nove peças ganham volume e se encaixam, e a lâmpada acende com a etiqueta OPERANDO." width="100%" />
</picture>
</td>
<td valign="top">

### Fig. 1: a máquina que se monta

A peça central da home é o **Cérebro Autark**, uma máquina 3D de nove peças que começa como desenho técnico em vista explodida e se monta enquanto a página rola.

- Cada passo da §1 encaixa as peças daquele passo, e a figura marca com balões numerados a peça da vez.
- A câmera é ortográfica e isométrica, o traço tem espessura fixa e as faces usam três tons do papel da página, a mesma conta do pôster. É isso que faz o 3D parecer desenho técnico. Quando a peça encaixa, uma hachura a 45° sobe por ela e o traço vira alumínio, latão e vidro, com luz e sombra.
- O mouse é uma lente de detalhe: onde passa, mostra a peça real. Um botão faz o mesmo por teclado e toque.
- No último passo a lâmpada acende e aparece a etiqueta **OPERANDO**.
- O Three.js só carrega na primeira interação. A qualidade se ajusta sozinha pelo tempo real de cada quadro e, parada, a cena não gasta a placa. Sem WebGL, ou se a placa cair, a figura segue em 2D com um pôster e uma foto da peça, ambos tirados da própria cena.
- Com "reduzir movimento" ligado no sistema, a máquina aparece montada e parada, com um botão para ver a montagem.

A cena é procedural: sem modelo baixado, sem HDRI de CDN, sem nenhuma requisição fora do domínio.

</td>
</tr>
</table>

<table>
<tr>
<td width="72%"><img src=".github/readme/desktop.png" alt="Capa da Prancha Técnica no desktop: título à esquerda, a Fig. 1 em vista explodida à direita, e os números do 99freelas (5.0, 13 recomendações, 14 projetos) em leituras cotadas." /></td>
<td width="28%"><img src=".github/readme/celular.png" alt="A mesma capa no celular: título, botão para pedir instalação no WhatsApp e a Fig. 1 logo abaixo." /></td>
</tr>
</table>

## §1 O que mora aqui

```
site/                  a home: Next.js exportado como arquivos estáticos (ver site/README.md)
lp/                    landings de tráfego pago: agenda, atendimento, juridico, delivery
assets/                arquivos das landings (fontes do site, logo, foto). Também servem a quem
                       mora fora deste repositório: o /lab/ puxa assets/fonts/ e o README
                       do perfil no GitHub mostra os prints de assets/*.webp
tools/
  montar-site.sh       junta site/out, lp/ e assets/ em _site/, o que vai ao ar
  check-assets.py      referências locais das landings e assets órfãos
  fetch-fonts.py       regenera as fontes antigas de assets/fonts/, que o /lab/ ainda usa
lighthouserc*.json     metas de Lighthouse da CI (desktop e mobile)
_headers               cabeçalhos HTTP ideais; o GitHub Pages ignora (ver o próprio arquivo)
CNAME                  registro do domínio; quem manda é Settings > Pages
.github/workflows/     publicação, qualidade e disponibilidade
.github/readme/        imagens deste README
```

Três outros endereços do domínio são repositórios próprios, servidos pelo GitHub Pages em `autarktech.com.br/<repo>/`: [`/lab/`](https://autarktech.com.br/lab/), [`/pdv-lio-demo/`](https://autarktech.com.br/pdv-lio-demo/) e [`/configurador-camadas/`](https://autarktech.com.br/configurador-camadas/). Nada aqui os publica, mas o monitor de disponibilidade vigia os três.

## §2 Como vai ao ar

Push na `main` publica. Nada chega ao domínio sem passar pelos testes no site já montado, com as landings junto.

<img src=".github/readme/como-vai-ao-ar.png" alt="Caminho até o ar: 1, push na main; 2, build do site em site/out; 3, montagem do domínio em _site com as landings; 4, 61 testes de ponta a ponta; 5, GitHub Pages em autarktech.com.br. Se os testes falham, nada vai ao ar e o site segue na versão anterior. Em pull request, os passos 2 a 4 rodam e param antes de publicar." width="100%" />

2. `npm ci && npm run build` em `site/` gera o export estático em `site/out/`.
3. `tools/montar-site.sh` põe o site na raiz e `lp/` e `assets/` ao lado, em `_site/`. Se o site e as pastas antigas disputarem o mesmo caminho, a montagem falha.
4. `site/scripts/e2e.mjs --landings` roda os testes de ponta a ponta no domínio montado.
5. `actions/deploy-pages` publica.

Em pull request o workflow faz os passos 2 a 4 e para. Se um teste falha, nada vai ao ar e o site continua na versão anterior. Para voltar uma versão, reverta o commit na `main`: o workflow publica o estado anterior em poucos minutos.

O Pages está com a fonte **GitHub Actions** (Settings > Pages). O DNS no Registro.br aponta os registros A para o GitHub Pages, e o HTTPS é do próprio GitHub.

## §3 Qualidade

| | Performance | Acessibilidade | Boas práticas | SEO |
|---|:-:|:-:|:-:|:-:|
| Desktop, todas as páginas | 100 | 100 | 100 | 100 |
| Celular, 4G lenta e CPU 4x: home | 95 | 100 | 100 | 100 |
| Celular: notas, sistemas, Vale | 97 | 100 | 100 | 100 |
| Celular: landings | 100 | 100 | 100 | 100 |

Medido pela CI em 26/11/2026. No celular, o LCP simulado da home é 2,8 s; num navegador de verdade, o título aparece entre 0,4 e 0,8 s.

| Workflow | Quando | O que garante |
|---|---|---|
| Publicar | push, PR | build, 71 testes de ponta a ponta no site montado, publicação e aviso aos buscadores (IndexNow) |
| Qualidade | push, PR, segunda 09:00 UTC | HTML e CSS das landings, referências locais, links externos, Lighthouse desktop e mobile na home, no 404 e nas landings |
| Notas agendadas | 11:00 UTC (08:00 em Brasília) | copia do calendário privado a nota do dia, gera a imagem e chama o Publicar |
| Disponibilidade | 09:00 e 21:00 UTC | a home responde com a frase da marca, as 4 landings, o `security.txt` e as 3 demos respondem, o certificado não está vencendo. Se algo cair, abre uma issue, e ela fecha sozinha quando tudo volta |

Os testes de ponta a ponta cobrem:
- estrutura, JSON-LD e os dois favicons no `<head>`;
- ilhas estáticas funcionando sem hidratação;
- calculadora e ordem de serviço montando a mensagem do WhatsApp;
- índice pelo teclado;
- montagem 3D até OPERANDO;
- origem UTM nos links;
- página sem JavaScript;
- links da home anterior (`#projetos`, `#contato`, `#faq`, `#calculadora`) caindo na seção certa;
- notas de campo: índice, artigo com JSON-LD, imagem de compartilhamento, CTA com o título da nota, RSS, `llms.txt`, sitemap e chave do IndexNow;
- páginas avulsas: uma por sistema (com as notas sobre ele), Vale do Paraíba com as cidades no JSON-LD, política de privacidade e o link dela nas landings;
- 404;
- landings, `security.txt` e o retrato das landings respondendo;
- 7 larguras de tela sem rolagem horizontal;
- movimento reduzido.

## §4 Rodar localmente

```bash
cd site
npm install
npm run dev                      # http://localhost:3000, só o site
npm run build                    # gera site/out/
cd .. && bash tools/montar-site.sh
node site/scripts/serve.mjs _site 3100      # domínio montado, como no GitHub Pages
node site/scripts/e2e.mjs http://localhost:3100/ --landings
```

## §5 Como o site é encontrado

Tudo aqui é gratuito e não põe script de terceiros na página.

| Canal | Como funciona |
|---|---|
| Google | domínio verificado no Search Console (registro TXT no DNS do Registro.br: não apague), com `sitemap.xml` e o RSS das notas enviados. O `sitemap.xml` também está no `robots.txt` |
| Busca local | Perfil da Empresa no Google (área de atendimento, endereço oculto) e a página `/vale-do-paraiba/`. As cidades moram em `VALE`, no `site.ts`, e precisam bater com a área do Perfil |
| Bing, Yandex, Naver, Seznam, Yep | site importado no Bing Webmaster Tools. A cada publicação o workflow manda as URLs do sitemap pelo **IndexNow** (chave em `site/public/<chave>.txt`). O índice do Bing também alimenta a busca do ChatGPT |
| Assistentes de IA | `/llms.txt` (padrão llmstxt.org) com serviços, sistemas e notas, gerado do mesmo conteúdo do site |
| Resultado rico no Google | JSON-LD: `ProfessionalService` (com as cidades atendidas), `Person`, `FAQPage` na home; `BlogPosting` e `BreadcrumbList` em cada nota; `CreativeWork` em cada sistema; `Service` e `FAQPage` no Vale do Paraíba |
| Leitores de feed e automações | `/notas/feed.xml` (RSS 2.0) |
| Compartilhamento | cada nota, sistema, página avulsa e landing tem imagem própria 1200x630 (`npm run og:notas` e `npm run og:paginas`), e as notas têm botão de compartilhar nativo e link de mandar pelo WhatsApp |
| Origem do contato | UTM da URL vai no fim da mensagem do WhatsApp; o CTA de cada nota cita o título dela |

### Notas de campo

São os posts do Instagram (`autark-instagram/posts/`) publicados também como artigo em `/notas/`. Só entra no site post cuja data já chegou: o calendário é privado.

A publicação é sozinha. Todo dia às 08:00 (Brasília) o workflow **Notas agendadas** lê o calendário com uma chave só de leitura (segredo `INSTAGRAM_DEPLOY_KEY`), copia o post que venceu, gera a imagem de compartilhamento e chama o **Publicar**. Sem post novo, ele termina em segundos. Para adiantar, rode o workflow à mão em Actions.

Notas que existem só no site, feitas para a busca do Google, moram direto em `site/content/notas/` com `projeto:` apontando para o sistema, e aparecem também na página dele.

## §6 Decisões que valem para o domínio inteiro

- **Nenhum request a terceiros.** Fontes, imagens e 3D saem do próprio domínio; não há analytics nem cookies. A página vende LGPD e precisa ser coerente com isso.
- **CSP via `<meta>`.** O GitHub Pages não deixa configurar cabeçalhos, então cada página leva a política no HTML. `frame-ancestors` fica de fora porque o navegador ignora essa diretiva em `<meta>`.
- **O service worker da home anterior foi desligado.** `/sw.js` agora é um desinstalador: apaga os caches e se desregistra no navegador de quem visitou o site antigo. Não volte a registrar service worker sem pensar em como desligá-lo depois.
- **Links antigos continuam chegando.** As âncoras da home anterior existem no site novo como marcadores invisíveis na seção equivalente (`LEGACY_ANCHORS` em `site/src/content/site.ts`).
- **Sem `aggregateRating` no JSON-LD.** Nota da própria empresa sobre si viola a política de reviews do Google. As avaliações do 99freelas ficam visíveis na página.
- **Dependências vigiadas.** O dependabot abre um PR por mês para o site e outro para as actions, e todo PR passa pelo workflow Publicar antes do merge. O `@types/node` só sobe de major junto com o Node do build.

### Trocar de domínio

O domínio aparece em:
- `SITE_URL` em `site/src/content/site.ts`;
- canonical e Open Graph de cada landing em `lp/*/index.html`;
- `.github/workflows/disponibilidade.yml`;
- a exclusão do lychee em `.github/workflows/quality.yml`;
- `CNAME`.

Depois de trocar esses pontos, configure o domínio novo em Settings > Pages e aponte o DNS.

---

<p align="center"><sub><b>Autark</b> · Prancha Técnica · Rev. 2026.11 · por <a href="https://github.com/ParkNow914">Alisson Santos</a> · <a href="https://autarktech.com.br/">autarktech.com.br</a></sub></p>

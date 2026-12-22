# Arsenal de ferramentas · dezembro de 2026

Versões, licenças e datas consultadas em 22/12/2026 no npm e no GitHub. "Usado" quer dizer que rodou nesta auditoria. O que não rodei está dito.

## Decisão em uma linha

O ambiente já cobria tudo. Nenhum MCP nem skill nova foi instalado: o ganho está em ligar menos coisa.

## 1. MCP servers

| MCP | Versão · licença | Onde roda | Chave ou login | Situação aqui | Veredito |
|---|---|---|---|---|---|
| Playwright (`@playwright/mcp`, Microsoft) | 0.0.88 · Apache-2.0 | Local | Não | Já conectado; usei a biblioteca direto, que mede a GPU real | **Manter.** Único com Chrome, Firefox e Safari |
| Chrome DevTools (`chrome-devtools-mcp`, Google) | 1.17.0 · BSD-3 | Local | Não | Já conectado, não usei | **Manter.** Melhor para trace de performance. Envia estatística de uso por padrão; `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS=1` desliga |
| Context7 (`@upstash/context7-mcp`) | 4.9.19 · MIT | Remoto | Não para uso básico | **Usado** (Three.js) | **Manter um só:** está conectado duas vezes |
| Firecrawl (`firecrawl-mcp`) | 3.46.0 · MIT | Remoto | Sim, por créditos | **Usado** | Manter |
| Exa (`exa-mcp-server`) | 3.7.0 · MIT | Remoto | Sim | Conectado duas vezes, não usei | Redundante com o Firecrawl: escolha um |
| Blender (`ahujasid/mcp-for-blender`) | GPL-3.0, ativo | Local + Blender aberto | Não | Conectado, não usei: a peça é procedural | Ligar só em trabalho de modelagem. Executa Python no teu Blender |
| Figma (oficial) | — | Remoto | Login | Conector ativo; o plugin duplicado pede login | Ligar só com arquivo Figma na mão |
| GitHub (`github/github-mcp-server`) | MIT, ativo | Remoto ou local | Login | Não instalado; o `gh` já logado fez tudo | Não precisa |
| Serena (`oraios/serena`) | ativo | Local | Não | Não instalado | Só compensa em repositório bem maior que este |
| Sentry (`@sentry/mcp-server`) | 4.9.0 · FSL-1.1 | Remoto | Login | Não instalado | Só se decidir monitorar erro (ver NEXT_STEPS) |
| Vercel | — | Remoto | Login | Conectado, não usei | O site mora no GitHub Pages: dispensável aqui |

### Menos é mais

Cada servidor ligado ocupa contexto antes da primeira palavra. Para trabalho de site bastam **Playwright, Chrome DevTools, Context7 e uma ferramenta de busca** (Firecrawl ou Exa, não as duas).

## 2. Skills

As que cobrem este projeto, todas já instaladas:

| Área | Skill | Observação |
|---|---|---|
| Design e crítica | `impeccable`, `example-skills:frontend-design` (Anthropic) | O `DESIGN.md` do site segue o formato da `impeccable` |
| Anti-template | `audit-ai-design-slop`, `better-ui`, `better-typography` | Sobrepostas entre si: uma basta |
| Motion | `gsap`, `emil-design-eng`, `animation-vocabulary` | O site não usa GSAP, e não precisa |
| 3D | `three`, `web-3d-free`, `typegpu` | |
| Performance e acessibilidade | `chrome-devtools-mcp:debug-optimize-lcp`, `chrome-devtools-mcp:a11y-debugging`, `core-web-vitals` | |
| Segurança | `static-analysis:semgrep`, `insecure-defaults:audit` | |
| Texto e venda | `humanizer-pt-br`, `cro`, `entregar`, `proposta` | |

Não carreguei essas skills nesta rodada: a direção de arte já estava definida no `DESIGN.md` do projeto, e foi ele que segui.

## 3. CLIs e bibliotecas

| Ferramenta | Versão | Para quê | Aqui |
|---|---|---|---|
| Playwright | 1.66.1 | Testes e2e e auditoria visual | **Usado**, no projeto |
| Lighthouse | 13.9.1 | Performance, SEO, a11y | **Usado** fora do projeto; o CI usa o LHCI |
| `@lhci/cli` | 0.18.0 (o CI fixa 0.14.x) | Limites de qualidade no CI | Já no CI |
| axe-core | 4.14.1 | WCAG automático | **Usado** fora do projeto |
| Knip | 6.57.0 | Código e dependência sem uso | **Usado** via `npx`: achou o `drei` ocioso |
| `npm audit` | — | Vulnerabilidades | **Usado**: 1 crítica → 0 |
| `gltf-transform` | 4.5.1 | Comprimir GLB | Não se aplica: não há modelo baixado |
| KTX-Software | ativo | Textura KTX2 | Não se aplica: não há textura baixada |
| `detect-gpu` | 5.0.70, sem versão nova desde fev/2025 | Palpite de nível por placa | **Recusado:** parado, e consulta tabela externa que a CSP bloqueia. Fiz `perfil.ts`, que mede o quadro real |
| React Three Fiber / Drei | 9.8.2 / 10.7.9 | 3D em React | **Removidos** (−90 KB) |
| GSAP / Lenis | 3.15.1 / 1.3.32 | Scroll e timeline | **Não adotados:** a rolagem nativa já resolve, e o próprio código registra que a rolagem sequestrada quebrava âncoras |

## 4. APIs que pedem um passo teu

| API | Para quê | Passo único |
|---|---|---|
| PageSpeed Insights e CrUX | Dados reais de visitantes | Criar uma chave gratuita no Google Cloud com a "PageSpeed Insights API" ligada |
| Search Console | Ver buscas e indexação | Verificar o domínio por registro DNS |
| WebPageTest | Teste em aparelho físico | Criar conta e gerar a chave |

## 5. O que a pesquisa mudou no projeto

- **Nota do Awwwards:** Design 40%, Usabilidade 30%, Criatividade 20%, Conteúdo 10% ([avaliação oficial](https://www.awwwards.com/about-evaluation/)). Design e usabilidade valem 70%. Por isso o bug do celular veio antes de qualquer efeito. Não encontrei pesos publicados para o Developer Award.
- **Referência do ano:** entre os [portfólios premiados](https://www.awwwards.com/websites/winner_category_portfolio/), o de Bruno Simon foi Site do Mês em janeiro de 2026. Não achei um "Site do Ano 2026" confirmado, então não cito nenhum.
- **WebGPU:** fiquei no WebGL2. O mínimo de `three/webgpu` mediu 222 KB contra 134 KB (gzip), e há [relato no fórum do Three.js](https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904) de primeiro quadro de 5 a 10 vezes mais lento em cenas com muitas peças. Vale rever se a cena passar a usar cálculo na GPU.
- **Busca por IA:** o [guia do Google](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) diz que `llms.txt` e marcação especial não são necessários. O arquivo que já existe fica, mas não investi nele.
- **Core Web Vitals:** as metas seguem LCP ≤ 2,5 s, INP ≤ 200 ms e CLS ≤ 0,1 no percentil 75 ([web.dev](https://web.dev/articles/defining-core-web-vitals-thresholds)).

# Auditoria · autarktech.com.br

22/12/2026. Ponto de partida: `9970f32` (igual ao que está no ar). Trabalho na branch `audit/world-class-3d-upgrade`.

## Resumo para quem não é técnico

O site já era muito bom por baixo: rápido, seguro para o visitante, legível sem JavaScript e com 61 testes automáticos. Três coisas seguravam ele:

1. **No celular e no tablet, o texto atravessava a figura principal.** É por onde chega quem vem do Instagram.
2. **A máquina prometida nunca ficava pronta.** O 3D era um desenho do começo ao fim.
3. **Se a placa de vídeo falhasse, sobrava um buraco** no lugar da figura.

As três estão resolvidas. As notas abaixo são julgamento meu, apoiado nas medições. Só as do Lighthouse e do axe são de ferramenta.

## Notas por área (0 a 100)

| # | Área | Antes | Depois | Por quê |
|---|---|---:|---:|---|
| 1 | Arquitetura e código | 86 | 91 | Zero `any` e zero TODO já de saída; sai uma camada inteira. Segue a dívida de dois CSS empilhados |
| 2 | 3D e fotorrealismo | 52 | 88 | De três tons chapados para material, luz e sombra. Falta modelagem autoral para ir além |
| 3 | Adaptação ao aparelho | 38 | 91 | Antes, só dois tetos de resolução. Agora, cinco níveis corrigidos por medição |
| 4 | Performance | 94 | 95 | Lighthouse já era 100. Ganho no 3D e na bateria |
| 5 | Direção de arte e motion | 84 | 92 | Identidade autoral, sem cara de template. Agora a história tem final |
| 6 | Responsividade | 60 | 93 | Figura do celular quebrada; 2560 px ficava vazio |
| 7 | Acessibilidade | 95 | 97 | axe sem violação antes e depois; a lente ganhou botão equivalente |
| 8 | SEO e busca por IA | 93 | 95 | Base completa; datas reais e entidades ligadas |
| 9 | Segurança e privacidade | 80 | 94 | 1 falha crítica e `unsafe-inline` eliminados. Faltam cabeçalhos que o GitHub Pages não permite |
| 10 | Posicionamento e conversão | 85 | 85 | Não mexi no texto. Faltam resultados medidos nos cases, e isso só você tem |
| 11 | Confiabilidade entre navegadores | 74 | 92 | Chrome, Firefox e WebKit testados; falta aparelho físico |
| 12 | DevOps | 88 | 91 | Já barrava deploy quebrado; agora avisa vulnerabilidade |
| | **Média** | **77** | **92** | |

## Achados

`P0` quebrado · `P1` alto impacto · `P2` diferencial. As linhas são do commit `9970f32`.

| Sev. | Área | Onde | Problema | Impacto | Situação |
|---|---|---|---|---|---|
| P0 | 6 | `site/src/app/prancha.css:202` | `.stage > * { z-index: 1 }` anulou o `z-index: 2` da figura fixa (`globals.css:2568`) | Até 960 px, o texto dos passos passa por cima da figura | **Corrigido**, com teste |
| P0 | 3 | `MachineLayer.tsx:64` | Nada trata `webglcontextlost` | Placa cai e a figura some; nem o pôster volta | **Corrigido**, com teste |
| P0 | 9 | `package.json:21` | `cross-spawn` com injeção de comando no Windows, trazido pelo `drei`, que nem era usado | 1 vulnerabilidade crítica, no ambiente de desenvolvimento (não chega ao visitante) | **Corrigido** |
| P1 | 6 | `prancha.css:1372` | O carimbo da prancha aparecia no celular, por cima da legenda | Texto sobre texto | **Corrigido** |
| P1 | 3 | `MachineLayer.tsx:57` | `frameloop="always"` com a figura na tela | 58 desenhos por quadro com tudo parado, inclusive em movimento reduzido | **Corrigido:** zero parado |
| P1 | 3 | `MachineLayer.tsx:17`, `Montagem.tsx:294` | Qualidade decidida uma vez, por largura e núcleos; a opção `lite` nem era usada na cena | Aparelho fraco sem socorro | **Corrigido:** `perfil.ts` |
| P1 | 3 | `MachineMount.tsx:28` | Placa emulada por software recebia o 3D completo | Travamento em máquina virtual e acesso remoto | **Corrigido:** versão 2D |
| P1 | 4 | `package.json:21` | `drei` instalado sem uso; o Fiber importava o Three inteiro | 252 KB (gzip) de 3D | **Corrigido:** 162 KB |
| P1 | 9 | `layout.tsx:55` | `script-src 'unsafe-inline'` | A CSP não segurava script injetado | **Corrigido:** hash por página |
| P1 | 2 | `Montagem.tsx` | Sem material, luz ou sombra em nenhum momento | O clímax "Operando" não tinha recompensa | **Feito** |
| P1 | 6 | `globals.css:29` | Largura presa em 1440 px | Em 2560 px, 44% da tela vazia | **Corrigido** |
| P2 | 8 | `sitemap.ts:14` | Data da home fixa em 28/09, anterior a dois redesigns | Buscador acha que nada mudou | **Corrigido** |
| P2 | 8 | `jsonld.ts:41,55` | Pessoa e empresa sem `@id` | Entidades soltas para o buscador | **Corrigido** |
| P2 | 9 | `page.tsx:43` e mais 7 | JSON-LD sem escapar `<` | Uma nota com `</script>` quebraria a página | **Corrigido** |
| P2 | 12 | `scripts/serve.mjs:53` | Servidor local caía sem o `404.html` e não comprimia | Lighthouse local pessimista (92 em vez de 100) | **Corrigido** |
| P2 | 12 | `.github/workflows/quality.yml` | CI sem checar vulnerabilidade | A falha crítica estava lá sem aviso | **Corrigido** |
| P1 | 10 | `prancha.css` (`.sec--signal .btn--ink:hover`) | O botão "Enviar pelo WhatsApp" herdava o fundo branco da prancha verde com o mouse em cima, com texto quase branco: 1,08:1 | O botão que fecha a venda no computador sumia | **Corrigido**, com teste |
| P1 | 6 | `globals.css:2572` | Celular deitado: margens fixas deixavam cerca de 50 px para a máquina | Figura minúscula | **Corrigido** |
| P2 | 6 | `prancha.css` (`.rh__index` no celular) | Nas páginas sem índice, o botão do WhatsApp do topo ficava colado no logo no celular | Desalinhado em todas as páginas internas | **Corrigido** |
| P2 | 10 | `content/notas/` | Endereços do próprio site escritos nas notas não eram clicáveis; uma nota citava um canal que não foi ativado e outra prometia demo aberta | Leitor não chega à demo; texto contradiz o site | **Corrigido** |
| P2 | 5 | `prancha.css:107-125` | Regras de título em `:where()` têm peso zero e perdem para o CSS antigo | Títulos em 800 a 850, e não nos 620 do `DESIGN.md` | **Decidido:** ficam fortes; o `DESIGN.md` foi atualizado |
| P2 | 1 | `globals.css` + `prancha.css` | 5.400 linhas em duas camadas; a segunda corrige a primeira (ex.: `color-scheme: dark` na linha 56) | Foi a causa direta do P0 do celular | **Em aberto.** 84% do CSS é usado, então o custo é de manutenção |
| P2 | 9 | GitHub Pages | Não aceita HSTS, `X-Frame-Options` nem `Permissions-Policy`. O `_headers` da raiz não tem efeito ali | Site pode ser embutido em outra página | **Em aberto:** exige trocar ou pôr um CDN na frente |
| P2 | 10 | `content/site.ts` | Cases contam o que foi feito, não o que mudou para o cliente | Menos força para fechar projeto maior | **Depende de você** |
| P2 | 12 | — | Sem monitoramento de erro em produção | Falha no aparelho do visitante passa despercebida | **Em aberto:** decisão de privacidade |

## O que ainda pode nascer

Em ordem de retorno, sem tirar o site da identidade atual:

1. **Case com antes × depois**, com um número real por sistema.
2. **Inspetor da máquina:** tocar numa peça mostra em qual sistema real ela foi usada.
3. **Peça por sistema:** cada página de `/sistemas/` com a própria montagem, no mesmo motor.
4. **Versão em inglês**, já prevista no `PRODUCT.md`.
5. **Fundir os dois CSS** num só, com comparação de imagem antes e depois.

Recusei de propósito: som, partículas, rolagem controlada por biblioteca, bloom e Gaussian Splatting. Nenhum ajuda um dono de barbearia a chamar no WhatsApp, e todos pesam.

## Checklist

| Item | Resultado |
|---|---|
| WCAG 2.2 A e AA, automático (axe, 8 páginas × 2 larguras) | 0 violações |
| Teclado, foco visível, Esc no índice | Teste automático do índice; o resto não testei à mão |
| Leitor de tela real (NVDA, VoiceOver) | **Não testado** |
| `prefers-reduced-motion` | Cena montada, parada, zero gasto |
| Conteúdo fora do canvas | Tudo em HTML; o canvas é decorativo |
| LGPD | Site principal sem rastreador. As landings `/lp/` só rastreiam com consentimento |
| LCP, CLS | 1,05 s e 0 no celular simulado |
| INP | **Não medido:** exige visitante real. O TBT, que o aproxima, deu 3 ms |

## Cobertura e método

São 317 arquivos versionados. Li por inteiro o 3D, a capa, os testes, o CI, a segurança, os dados estruturados, os documentos de produto, os dois CSS (5.476 linhas) e as 46 notas. O restante passou por varredura automática: tipos, Knip, `any`, TODO, pontos de injeção, cobertura de CSS e a checagem de todas as páginas.

Uma suspeita que não se confirmou: a textura fixa que cobre a tela com mistura de cor não custa quadros no Chrome (163 contra 162 por segundo com CPU 6x mais lenta). Ficou como estava.

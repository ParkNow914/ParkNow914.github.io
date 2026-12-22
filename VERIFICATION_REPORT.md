# Verificação · antes × depois

22/12/2026, Windows 11, i5-12600KF, RTX 3050, 32 GB. "Antes" é o commit `9970f32`; "depois" é a branch `audit/world-class-3d-upgrade`. Mesma máquina e mesmo roteiro (`site/scripts/auditoria.mjs`).

## Números

| Medida | Antes | Depois |
|---|---:|---:|
| **Lighthouse celular** (perf / a11y / práticas / SEO) | 100 / 100 / 100 / 100 | 100 / 100 / 100 / 100 |
| **Lighthouse desktop** | 100 / 100 / 100 / 100 | 100 / 100 / 100 / 100 |
| LCP celular / desktop | 1,06 s / 0,37 s | 1,05 s / 0,36 s |
| TBT celular / desktop | 5 ms / 0 ms | 3 ms / 0 ms |
| CLS | 0 | 0 |
| JS + CSS da home (gzip) | 208 KB | 212 KB |
| **Motor 3D, baixado só na interação** (gzip) | 252 KB | **162 KB** |
| Desenhos por quadro, em movimento | 58 | 42 |
| **Desenhos por quadro, parado** | 58, sem parar | **0** |
| Triângulos por quadro (com a passada de sombra) | 8.620 | 34.258 |
| **Quadros/s rolando, CPU 4x mais lenta** (pior quadro) | 95 (33 ms) | **100 (17 ms)** |
| **Quadros/s rolando, CPU 6x mais lenta** (pior quadro) | 44 (39 ms) | **60 (39 ms)** |
| Quadros/s rolando, sem limite | 179 | 179 |
| Contextos de vídeo vivos após 8 trocas de tamanho | não medido | 1 |
| Erros e avisos no console (6 telas) | 1 aviso em cada | **0** |
| Requisições com falha | 0 | 0 |
| **Vulnerabilidades** (`npm audit`) | 1 crítica | **0** |
| CSP aceita script injetado | sim | **não** |
| Violações do axe (16 combinações de página e tela) | 0 | 0 |
| Contraste do botão "Enviar" com o mouse em cima | 1,08:1 | **6,99:1** |
| Testes ponta a ponta | 61 de 61 | 71 de 71 |

Lighthouse: mediana de 3 rodadas, com compressão como a do GitHub Pages. As duas versões empatam na carga inicial. **O ganho não está aí:** está no que acontece depois que a página abre.

## Estresse

| Situação | Antes | Depois |
|---|---|---|
| Sem WebGL, desktop e celular | Pôster parado até o fim | Pôster e, no último passo, a foto da peça pronta. O Three.js nem é baixado |
| Placa perdida no meio da visita | **Figura vazia** | Versão 2D na hora, e uma nova tentativa depois |
| Aparelho sobrecarregado (45 ms por quadro) | Sem reação | Desce de `ultra` para `economia` sozinho |
| Movimento reduzido | Montada, mas redesenhando sem parar | Montada, zero desenho |
| Rede lenta (200 KB/s, 150 ms) | Carrega e monta | Carrega e monta |

## Página por página

`site/scripts/checar-paginas.mjs` abre todas as páginas do site montado no navegador: 65 do app e 4 landings.

| Regra | Resultado |
|---|---|
| `<meta charset>` nos primeiros 1024 bytes | 69 de 69 (nas do app, no byte 80 ou antes) |
| Uma CSP só, no arquivo e depois da hidratação | 69 de 69 |
| Script, estilo, fonte ou imagem barrados pela CSP | 0 |
| Evento embutido (`onclick` e afins) | 0 |
| Links, âncoras, imagens e fontes internas (2.421 referências) | 0 quebrados |

Para provar que o verificador enxerga, ele rodou também numa cópia sabotada em 4 páginas e acusou todas. Fora do alcance dele: `/lab/`, `/configurador-camadas/` e `/pdv-lio-demo/`, que são publicados por outros repositórios.

## Telas inspecionadas

Capturas em `audit-artifacts/before/` e `audit-artifacts/after/`: 2560×1440, 1440×900, 1280×720, 768×1024, 390×844 e 360×740, em 7 momentos cada, mais estresse e navegadores. Sem rolagem lateral de 320 a 2560 px.

- **Celular e tablet:** compare `mobile-390x844_3-montagem` nas duas pastas. É o bug mais grave que existia.
- **Ultrawide:** `ultrawide-2560x1440_2-capa`.
- **Final da montagem:** `desktop-1440x900_4-operando`.
- **Lente e vista explodida real:** `after/extra_*`.
- O círculo sobre a figura em algumas capturas de celular é a lente reagindo ao mouse simulado do teste. No toque ela só passeia uma vez, na abertura.

| Navegador | Resultado |
|---|---|
| Chromium 161 | Completo |
| Firefox 162 | Completo, nível `ultra` |
| WebKit 27.2 (motor do Safari), desktop e perfil de iPhone 15 | Completo, nível `alto` |

## O que eu errei no caminho

Uma otimização minha apagou os balões numerados, o aro da lente e a etiqueta OPERANDO. Os testes da época não perceberam; vi na inspeção visual. Corrigi, criei o teste que faltava e **refiz todas as medições**, porque a versão quebrada parecia mais rápida do que era.

## O que não foi verificado

- **Aparelho físico.** Celulares foram simulados, com processador limitado mas a placa desta máquina. iPhone e Android de verdade ainda precisam de uma olhada.
- **INP e dados de campo:** só com visitantes reais.
- **Leitor de tela real.**
- **iOS real:** o WebKit do teste usa o motor do Safari, mas não é um iPhone.

## Repetir

```powershell
cd site; npm ci; npm run build; npm run start
```

Em outro terminal:

```powershell
cd site; npm run e2e
```

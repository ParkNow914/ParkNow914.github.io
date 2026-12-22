// Que qualidade de 3D este aparelho aguenta. Dois passos:
//  1. um palpite inicial pela placa e pela memória, antes do primeiro quadro;
//  2. o Regulador, que mede o tempo real de cada quadro e corrige o palpite.
// O palpite só evita um começo ruim. Quem decide é a medição.
//
// Para testar à mão: ?grafico=ultra | alto | medio | economia | seguro

export type Nivel = "seguro" | "economia" | "medio" | "alto" | "ultra";

export type Ajuste = {
  /** Teto de pixels por ponto de tela. */
  dpr: number;
  /** Lado do mapa de sombra; 0 desliga a sombra projetada. */
  sombra: number;
  /** Verniz por cima do metal e do vidro (material físico completo). */
  verniz: boolean;
  /** Intervalo mínimo entre quadros, em ms (0 = na taxa da tela). */
  intervalo: number;
};

const ORDEM: readonly Nivel[] = ["seguro", "economia", "medio", "alto", "ultra"];

export const AJUSTES: Record<Exclude<Nivel, "seguro">, Ajuste> = {
  ultra: { dpr: 2, sombra: 2048, verniz: true, intervalo: 0 },
  alto: { dpr: 1.75, sombra: 1024, verniz: true, intervalo: 0 },
  medio: { dpr: 1.5, sombra: 1024, verniz: false, intervalo: 0 },
  economia: { dpr: 1, sombra: 0, verniz: false, intervalo: 30 },
};

type Navegador = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

export function economizarDados() {
  return Boolean((navigator as Navegador).connection?.saveData);
}

function pedido(): Nivel | null {
  const q = new URLSearchParams(window.location.search).get("grafico") as Nivel | null;
  return q && ORDEM.includes(q) ? q : null;
}

/** Nome da placa de vídeo, ou null quando não há WebGL2 utilizável. */
function placa(): string | null {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return null;
  // O Firefox já responde a placa direto; o Chrome e o Safari escondem atrás da extensão.
  let nome = String(gl.getParameter(gl.RENDERER) || "?");
  if (/^WebKit WebGL$/i.test(nome)) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    if (info) nome = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || nome);
  }
  // Celular tem poucos contextos de GPU: a sondagem devolve o dela na hora.
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return nome;
}

export function detectarNivel(): Nivel {
  const gpu = placa();
  if (!gpu) return "seguro";
  const forcado = pedido();
  if (forcado) return forcado;
  // Desenhar 3D no processador (máquina virtual, acesso remoto, driver quebrado)
  // trava a página inteira: fica a versão 2D.
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return "seguro";

  const nav = navigator as Navegador;
  const memoria = nav.deviceMemory ?? 8;
  const nucleos = nav.hardwareConcurrency ?? 8;
  if (economizarDados() || memoria <= 2 || nucleos <= 2) return "economia";
  if (/Mali-(4|T)|Adreno \(TM\) [2-5]\d\d|PowerVR|SGX|HD Graphics( [2-5]\d{3})?\b(?! 6)/i.test(gpu)) return "economia";
  if (window.matchMedia("(pointer: coarse)").matches) {
    return /Apple GPU|Adreno \(TM\) [78]\d\d|Mali-G7[1-9]\d|Immortalis|Xclipse/i.test(gpu) && memoria >= 4 ? "alto" : "medio";
  }
  if (/RTX|GTX 1[06]|Radeon (RX|Pro)|Apple M\d|Arc\b/i.test(gpu)) return "ultra";
  return memoria <= 4 || nucleos <= 4 ? "medio" : "alto";
}

/**
 * Mede o tempo entre quadros seguidos e pede para descer (ou subir) um nível.
 * Desce depressa, sobe devagar e só uma vez: um aparelho no limite ficaria
 * trocando de qualidade na frente do visitante.
 */
export class Regulador {
  private quadros: number[] = [];
  private folga = 0;
  private podeSubir = true;
  /** Os primeiros quadros pagam a subida de texturas e programas: não contam. */
  private aquecer = 30;

  constructor(
    public nivel: Exclude<Nivel, "seguro">,
    private aoMudar: (nivel: Exclude<Nivel, "seguro">) => void,
    private fixo = pedido() !== null,
  ) {}

  /** `dt` em ms. Só recebe quadros consecutivos: depois de uma pausa, chame `pausa()`. */
  medir(dt: number) {
    if (this.fixo || this.aquecer-- > 0) return;
    this.quadros.push(dt);
    if (this.quadros.length < 24) return;
    const m = [...this.quadros].sort((a, b) => a - b)[12];
    this.quadros.length = 0;
    // Em "economia" os quadros já saem de 30 em 30 ms de propósito.
    const limite = this.nivel === "economia" ? Infinity : 25;
    if (m > limite) {
      this.podeSubir = false;
      this.folga = 0;
      // Muito abaixo do aceitável, não adianta descer um degrau por vez.
      this.mudar(m > 60 ? -3 : -1);
    } else if (m < 14 && this.podeSubir && ++this.folga >= 5) {
      this.podeSubir = false;
      this.mudar(1);
    }
  }

  pausa() {
    this.quadros.length = 0;
  }

  private mudar(passo: number) {
    const i = Math.min(ORDEM.length - 1, Math.max(1, ORDEM.indexOf(this.nivel) + passo));
    const novo = ORDEM[i] as Exclude<Nivel, "seguro">;
    if (novo === this.nivel) return;
    this.nivel = novo;
    this.aquecer = 12;
    this.aoMudar(novo);
  }
}

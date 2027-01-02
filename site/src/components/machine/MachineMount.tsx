"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { detectarNivel, economizarDados, type Nivel } from "./perfil";

// Se o arquivo do 3D não chegar (rede caiu, ou saiu versão nova com a aba
// aberta), a figura segue em 2D. Sem esta captura o erro subia até a raiz e o
// site inteiro dava lugar à tela de erro do framework, em inglês.
const MachineLayer = dynamic(
  () =>
    import("./MachineLayer").catch((erro) => {
      console.warn("O 3D da Fig. 1 não baixou, fica a versão desenhada.", erro);
      return { default: SemMotor };
    }),
  { ssr: false },
);
const LARGO = "(min-width: 961px)";

// O 3D chega depois do conteúdo. Até lá, a moldura mostra o pôster da vista
// explodida (gerado da própria cena). O Three.js só carrega na primeira
// interação (mexer o mouse, tocar, rolar a roda, teclar) ou depois de alguns
// segundos parado. Até a checagem da placa espera: criar um contexto de GPU é
// caro e não pode disputar a thread com o primeiro paint.
//
// Sem placa utilizável o Three.js nem é baixado: a figura troca o desenho pela
// foto da peça montada quando a leitura chega ao último passo.
export function MachineMount() {
  const [nivel, setNivel] = useState<Nivel | null>(null);
  const [largo, setLargo] = useState(true);
  const [vez, setVez] = useState(0);

  useEffect(() => {
    // Sem "scroll": a rolagem suave emite um na inicialização e acordaria o 3D
    // antes da hora. Roda, toque, clique e tecla cobrem toda rolagem de verdade.
    const events = ["pointermove", "pointerdown", "wheel", "touchstart", "keydown"] as const;
    let timer = 0;
    const cleanup = () => {
      events.forEach((e) => window.removeEventListener(e, start));
      window.clearTimeout(timer);
    };
    function start() {
      cleanup();
      setNivel(detectarNivel());
    }
    events.forEach((e) => window.addEventListener(e, start, { passive: true }));
    // Quem pediu economia de dados só baixa o 3D se mexer na página.
    if (!economizarDados()) timer = window.setTimeout(start, 12000);

    const mq = window.matchMedia(LARGO);
    const ajustar = () => setLargo(mq.matches);
    ajustar();
    mq.addEventListener("change", ajustar);
    return () => {
      cleanup();
      mq.removeEventListener("change", ajustar);
    };
  }, []);

  useEffect(() => {
    if (nivel === "seguro") document.documentElement.dataset.gfx = "seguro";
  }, [nivel]);

  // Placa perdida: pôster na hora, uma nova tentativa depois, e na segunda
  // perda a visita segue em 2D.
  const aoPerder = useCallback(() => {
    setVez((v) => v + 1);
    setNivel("seguro");
  }, []);
  useEffect(() => {
    if (vez !== 1) return;
    const t = window.setTimeout(() => {
      const n = detectarNivel();
      setNivel(n === "ultra" || n === "alto" ? "medio" : n);
    }, 2500);
    return () => window.clearTimeout(t);
  }, [vez]);

  if (!nivel) return null;
  if (nivel === "seguro") return <Retrato />;
  const alvo = largo ? document.querySelector<HTMLElement>(".fig--main") : null;
  return <MachineLayer key={`${vez}-${largo}`} nivel={nivel} alvo={alvo} aoPerder={aoPerder} />;
}

/** No lugar do motor que não baixou: a mesma versão 2D de quem não tem placa. */
function SemMotor() {
  useEffect(() => {
    document.documentElement.dataset.gfx = "seguro";
  }, []);
  return <Retrato />;
}

/** A versão 2D: a foto da peça montada, renderizada pela própria cena (scripts/cerebro-real.mjs). */
function Retrato() {
  const molduras = Array.from(document.querySelectorAll<HTMLElement>("[data-machine-slot]"));
  return molduras.map((el, i) =>
    createPortal(
      // eslint-disable-next-line @next/next/no-img-element
      <img className="fig__still" src="/figs/cerebro-real.webp" alt="" aria-hidden="true" decoding="async" width={1200} height={824} />,
      el,
      `retrato-${i}`,
    ),
  );
}

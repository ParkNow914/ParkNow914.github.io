"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { PARTS } from "@/content/site";
import { reducedMotion } from "@/lib/motion";
import { Motor } from "./motor";
import type { Nivel } from "./perfil";
import { machine } from "./store";

type Props = {
  nivel: Exclude<Nivel, "seguro">;
  /** No desktop a figura é uma só e fica presa: o canvas mora dentro dela. */
  alvo: HTMLElement | null;
  aoPerder: () => void;
};

// O canvas e as anotações em SVG por cima dele. No desktop os dois ocupam só a
// moldura da Fig. 1 (metade da tela, metade da memória de vídeo). No celular
// ocupam a janela, porque a peça desliza da capa para a figura fixa sem trocar
// de cena. Nunca capturam toque nem clique.
export default function MachineLayer({ nivel, alvo, aoPerder }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const baloes = useRef<(SVGGElement | null)[]>([]);
  const etiqueta = useRef<SVGGElement>(null);
  const lente = useRef<SVGGElement>(null);

  useEffect(() => {
    if (!caixa.current || !svg.current) return;
    // Um canvas novo por motor: ao sair, o contexto de vídeo é destruído, e um
    // canvas não ganha outro.
    const c = document.createElement("canvas");
    c.className = "fig-canvas";
    caixa.current.prepend(c);
    const raiz = document.documentElement;
    machine.reduced = reducedMotion();

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const aoMudar = () => {
      machine.reduced = reducedMotion();
      window.dispatchEvent(new Event("autark:figura"));
    };
    const aoMover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      machine.mouse = true;
      machine.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      machine.pointerY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const aoSair = () => {
      machine.mouse = false;
      window.dispatchEvent(new Event("autark:figura"));
    };
    // A placa pode sumir no meio da visita (driver reiniciou, celular apertado
    // de memória). Volta o pôster na hora; quem decide religar é o MachineMount.
    const perdeu = (e: Event) => {
      e.preventDefault();
      aoPerder();
    };
    mq.addEventListener("change", aoMudar);
    window.addEventListener("pointermove", aoMover, { passive: true });
    document.documentElement.addEventListener("mouseleave", aoSair);
    c.addEventListener("webglcontextlost", perdeu);

    let motor: Motor | null = null;
    try {
      motor = new Motor(
        c,
        { svg: svg.current, baloes: baloes.current, etiqueta: etiqueta.current, lente: lente.current },
        nivel,
        () => {
          machine.live = true;
          raiz.classList.add("fig-ready");
        },
      );
    } catch (erro) {
      console.warn("Fig. 1 em 3D indisponível, fica a versão desenhada.", erro);
      aoPerder();
    }

    return () => {
      mq.removeEventListener("change", aoMudar);
      window.removeEventListener("pointermove", aoMover);
      document.documentElement.removeEventListener("mouseleave", aoSair);
      c.removeEventListener("webglcontextlost", perdeu);
      machine.live = false;
      raiz.classList.remove("fig-ready");
      motor?.destruir();
      c.remove();
    };
  }, [nivel, aoPerder]);

  const camada = (
    <div className={`fig-layer ${alvo ? "fig-layer--presa" : ""}`} aria-hidden="true" ref={caixa}>
      <svg className="fig-overlay" ref={svg}>
        <g ref={lente} opacity="0" className="fig-lente">
          <circle r="100" />
          <path d="M-100 0h-13M100 0h13M0-100v-13M0 100v13" />
        </g>
        {PARTS.map((p) => (
          <g
            key={p.n}
            opacity="0"
            ref={(el) => {
              baloes.current[p.n] = el;
            }}
          >
            <line className="fig-leader" x1="0" y1="0" x2="0" y2="0" />
            <circle className="fig-balloon" r="12" />
            <text className="fig-balloon-n" textAnchor="middle" dy="0.36em">
              {p.n}
            </text>
          </g>
        ))}
        <g opacity="0" ref={etiqueta}>
          <line className="fig-leader" x1="4" y1="-4" x2="30" y2="-30" />
          <g transform="translate(30 -46)">
            <rect className="fig-tag" x="0" y="0" width="104" height="24" />
            <circle className="fig-tag-dot" cx="13" cy="12" r="4" />
            <text className="fig-tag-t" x="24" y="16">
              OPERANDO
            </text>
          </g>
        </g>
      </svg>
    </div>
  );
  return alvo ? createPortal(camada, alvo) : camada;
}

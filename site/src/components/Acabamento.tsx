"use client";

import { useEffect, useState } from "react";
import { STEP_COUNT, machine, onAssembly } from "./machine/store";

// O que a lente faz com o mouse, este botão faz para teclado, toque e leitor de
// tela: troca a máquina inteira entre desenho técnico e peça real. O CSS só o
// mostra quando a cena 3D está no ar.
export function Acabamento() {
  const [real, setReal] = useState(false);

  useEffect(() => {
    const ler = () => setReal(machine.current > STEP_COUNT / 2 !== machine.invert);
    ler();
    window.addEventListener("autark:figura", ler);
    const off = onAssembly(ler);
    return () => {
      window.removeEventListener("autark:figura", ler);
      off();
    };
  }, []);

  return (
    <button
      type="button"
      className="fig__troca"
      onClick={() => {
        machine.invert = !machine.invert;
        window.dispatchEvent(new Event("autark:figura"));
      }}
    >
      {real ? "Ver o desenho" : "Ver a peça real"}
    </button>
  );
}

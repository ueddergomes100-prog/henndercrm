"use client";

import { DotLottie } from "@lottiefiles/dotlottie-web";
import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

// Momentos gerados por scripts/gerar-lotties.mjs. Lottie fica centralizado aqui:
// nenhuma tela monta player proprio.
export type LottieMomentName = "sucesso" | "erro" | "aviso" | "vazio" | "excluir";

const LOOPING: Record<LottieMomentName, boolean> = {
  sucesso: false,
  erro: false,
  aviso: false,
  vazio: true,
  excluir: true,
};

export function LottieMoment({
  name,
  size = 96,
  className = "",
}: {
  name: LottieMomentName;
  size?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reduceMotion = useReducedMotion();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const loop = LOOPING[name];
    const player = new DotLottie({
      canvas,
      src: `/lottie/${name}.json`,
      autoplay: !reduceMotion,
      loop: loop && !reduceMotion,
      useFrameInterpolation: true,
      renderConfig: { autoResize: true, freezeOnOffscreen: true },
    });

    // Movimento reduzido: mostra o desenho pronto, sem animar.
    const showRestFrame = () => {
      if (!reduceMotion) return;
      player.setFrame(loop ? Math.round(player.totalFrames * 0.3) : Math.max(0, player.totalFrames - 1));
    };
    const handleError = () => setFailed(true);
    player.addEventListener("load", showRestFrame);
    player.addEventListener("loadError", handleError);
    return () => {
      player.removeEventListener("load", showRestFrame);
      player.removeEventListener("loadError", handleError);
      player.destroy();
    };
  }, [name, reduceMotion]);

  if (failed) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
      style={{ width: size, height: size }}
    />
  );
}

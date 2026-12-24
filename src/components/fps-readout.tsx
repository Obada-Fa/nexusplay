"use client";

import { useEffect, useRef } from "react";
import { FpsMeter } from "@/lib/fps";

/** Shown on the host page with `?fps=1`. Mounted anew for every game, so the numbers start over. */
export function FpsReadout({ paused, zoom }: { paused: boolean; zoom: number }) {
  const box = useRef<HTMLDivElement>(null), stopped = useRef(paused);
  useEffect(() => { stopped.current = paused; }, [paused]);
  useEffect(() => {
    const meter = new FpsMeter();
    let raf = 0, shown = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (stopped.current) { meter.pause(); return; }
      meter.frame(now);
      // Written straight to the page twice a second, so measuring costs next to nothing.
      if (now - shown > 500 && box.current) {
        shown = now;
        box.current.textContent = meter.worst ? `FPS now ${meter.current.toFixed(0)} · avg ${meter.average.toFixed(1)} · worst ${meter.worst.toFixed(0)} · longest frame ${meter.longest.toFixed(0)} ms` : "FPS measuring…";
      }
    };
    raf = requestAnimationFrame(frame);
    const hidden = () => meter.pause();
    document.addEventListener("visibilitychange", hidden);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", hidden); };
  }, []);
  return <div ref={box} className="fps-readout" style={{ zoom }}>FPS measuring…</div>;
}

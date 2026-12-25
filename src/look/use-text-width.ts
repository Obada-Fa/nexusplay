import { useCallback, useSyncExternalStore } from "react";

const FACE = '800 100px "Ubuntu Sans derivative Nexus Play"', OTHERWISE = '"Ubuntu Sans", system-ui, sans-serif';
const watch = (changed: () => void) => {
  document.fonts.load(FACE).then(changed, () => {}); // not there: the next font in the list is measured
  document.fonts.addEventListener("loadingdone", changed);
  return () => document.fonts.removeEventListener("loadingdone", changed);
};
let pen: CanvasRenderingContext2D | null = null;

/** Measures text in the console's font, at size 1. Changes once the font has arrived, so what was fitted is fitted again. */
export function useTextWidth() {
  const loaded = useSyncExternalStore(watch, () => document.fonts.check(FACE), () => false);
  return useCallback((text: string) => {
    if (typeof document === "undefined") return text.length * 0.6;
    pen ??= document.createElement("canvas").getContext("2d");
    if (!pen) return text.length * 0.6;
    pen.font = loaded ? `${FACE}, ${OTHERWISE}` : `800 100px ${OTHERWISE}`;
    return pen.measureText(text).width / 100;
  }, [loaded]);
}

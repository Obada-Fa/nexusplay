import { useCallback, useEffect, useRef, useState } from "react";

/** `elsewhere`: Tower Tumble only believes a TV page on its own computer, opened as localhost. */
export type TowerState = "checking" | "ready" | "missing" | "other" | "elsewhere";
export interface Tower { state: TowerState; port: number }
const THIS_COMPUTER = ["localhost", "127.0.0.1", "[::1]"];

export async function askTower(): Promise<Tower> {
  try {
    const { state, port } = await (await fetch("/api/tower", { cache: "no-store" })).json();
    return { state: state === "ready" || state === "other" ? state : "missing", port: Number.isInteger(port) ? port : 8090 };
  } catch { return { state: "missing", port: 8090 }; }
}
export const WHY: Partial<Record<TowerState, string>> = {
  missing: "Tower Tumble isn't running on this computer. The other games work without it.",
  other: "Another program, or an older Tower Tumble, is using its port. Close it and start Nexus Play again.",
  elsewhere: "Tower Tumble needs this page opened as http://localhost on the computer that runs it.",
};

/** For the TV: is Tower Tumble there? Looked at again every few seconds while the menu is shown. */
export function useTower(shown: boolean) {
  const [tower, setTower] = useState<Tower>({ state: "checking", port: 8090 });
  const now = useRef(tower);
  const look = useCallback(async () => {
    const found = await askTower();
    now.current = found.state === "ready" && !THIS_COMPUTER.includes(window.location.hostname) ? { ...found, state: "elsewhere" } : found;
    setTower(old => old.state === now.current.state && old.port === now.current.port ? old : now.current);
  }, []);
  useEffect(() => {
    if (!shown) return;
    const first = setTimeout(look, 0), again = setInterval(look, 4000);
    return () => { clearTimeout(first); clearInterval(again); };
  }, [shown, look]);
  return { tower, now };
}

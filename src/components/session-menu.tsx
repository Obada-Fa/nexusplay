"use client";
import { useEffect, useRef } from "react";
import type { RemoteCommand, SessionState } from "@/types/socket";
import type { VolumeAction } from "@/lib/sound/level";
import { VolumeRow } from "@/components/volume";

export function SessionMenu({ state, enabled, command, turn, zoom = 1 }: { turn: (action: VolumeAction) => void; zoom?: number; state: SessionState; enabled: boolean; command: (action: RemoteCommand) => void }) {
  // Arrows go between Cancel and Confirm, so a remote without Tab can say yes; Enter presses the button that has the focus.
  const cancel = useRef<HTMLButtonElement>(null), confirm = useRef<HTMLButtonElement>(null), asking = enabled && state.paused && state.confirm !== null;
  useEffect(() => {
    if (!asking) return;
    const key = (e: KeyboardEvent) => {
      if (!e.key.startsWith("Arrow") || e.repeat) return;
      e.preventDefault();
      (document.activeElement === cancel.current ? confirm : cancel).current?.focus();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [asking]);
  // The focus goes along with the choice, or two buttons look chosen.
  const chosen = useRef<HTMLButtonElement>(null), choosing = state.paused && enabled && state.confirm === null;
  useEffect(() => { if (choosing) chosen.current?.focus(); }, [choosing, state.menuIndex]);
  if (!state.paused) return null;
  return <div className="session-overlay" role="dialog" aria-modal="true" aria-label="Game paused">
    <div className="session-panel" style={{ zoom }}>
      <p className="text-xs uppercase tracking-widest text-violet-300">{state.gameName} · Paused</p>
      <h2 className="text-2xl font-bold">{state.confirm ? `${state.confirm === "restart" ? "Restart game" : "Return to lobby"}?` : "Game menu"}</h2>
      {!enabled ? <p>{state.controllerName || "The host"} controls this menu.</p> : state.confirm ? <>
        <p>This ends the current game for everyone.</p>
        <button ref={cancel} autoFocus onClick={() => command("cancel")}>Cancel</button>
        <button ref={confirm} onClick={() => command("confirm")}>Confirm {state.confirm === "restart" ? "restart" : "return to lobby"}</button>
      </> : <>
        {(["resume", "restart", "lobby"] as const).map((action, i) => <button ref={state.menuIndex === i ? chosen : undefined} className={state.menuIndex === i ? "selected" : ""} key={action} onClick={() => command(action)}>{["Resume", "Restart game", "Return to lobby"][i]}</button>)}
        <div className="flex gap-2"><button aria-label="Previous menu item" onClick={() => command("up")}>↑</button><button onClick={() => command("select")}>Select</button><button aria-label="Next menu item" onClick={() => command("down")}>↓</button></div>
        <VolumeRow sound={state.sound} turn={turn} />
      </>}
    </div>
  </div>;
}

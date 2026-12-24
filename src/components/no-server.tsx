"use client";

import { useEffect, useState } from "react";
import { KIT } from "@/lib/kit/flag";
import { getSocket } from "@/lib/socket";
import styles from "./no-server.module.css";

const PATIENCE_MS = 6000;

/** True once the game server has been out of reach for a few seconds; short hiccups and a phone that just woke up don't count. */
export function useUnreachable(online: boolean) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (online) return;
    let timer = setTimeout(() => setLate(true), PATIENCE_MS);
    const again = () => { clearTimeout(timer); timer = setTimeout(() => setLate(true), PATIENCE_MS); };
    document.addEventListener("visibilitychange", again);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", again); setLate(false); };
  }, [online]);
  return late && !online;
}

/** The phone opened the page but gets no answer from the game: what that means and what to try. `seated`: it was playing already. */
export function NoServer({ seated }: { seated: boolean }) {
  const [trying, setTrying] = useState(false);
  useEffect(() => {
    if (!trying) return;
    const timer = setTimeout(() => setTrying(false), 3000);
    return () => clearTimeout(timer);
  }, [trying]);
  return <section className={styles.box} role="alert">
    <h2>This phone can&apos;t reach the game</h2>
    <p>{seated ? "The connection is gone. This page keeps trying by itself, and you get your own place back." : "The page opened, but the game doesn't answer. This page keeps trying by itself."}</p>
    <ol>
      <li>Use the <b>same Wi-Fi as the TV</b>, not the guest Wi-Fi. Turn mobile data and VPN off.</li>
      <li>Still nothing? Ask the host to press <b>Phone can&apos;t connect?</b> on the TV, and scan the new code.</li>
      <li>For the host: is the game still running, and does the firewall let port {KIT ? window.location.port : 3001} through?</li>
    </ol>
    <button disabled={trying} onClick={() => { setTrying(true); getSocket().disconnect().connect(); }}>{trying ? "Trying…" : "Try again now"}</button>
  </section>;
}

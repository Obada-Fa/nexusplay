"use client";

import { useState } from "react";
import type { useJoinLink, JoinLink } from "@/lib/join-link";
import styles from "./join-card.module.css";

type Join = ReturnType<typeof useJoinLink>;

/** QR code, room code and address, for the corner of the shared screen while nobody is playing. `help`: only in the pause menu, other screens need the space. */
export function JoinCard({ join, link, help, roomCode, zoom }: { join: Join; link: JoinLink; help: boolean; roomCode: string; zoom: number }) {
  return <div className="join-card" style={{ zoom }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made here; next/image has nothing to optimise */}
    <img src={link.qr} alt={`QR code to join room ${roomCode}`} />
    <span>JOIN WITH YOUR PHONE</span>
    <strong>{roomCode}</strong>
    <small>{link.address}</small>
    {help && <JoinHelp join={join} />}
  </div>;
}

const KIND: Record<JoinLink["kind"], string> = { wifi: "Wi-Fi", cable: "cable", virtual: "VPN or virtual, rarely works", page: "this page's own", fixed: "", none: "" };

/** Under the QR code: the likely causes, and the next address of this computer. Only trying shows which one phones can reach. */
export function JoinHelp({ join: { link, next, refresh } }: { join: Join }) {
  const [open, setOpen] = useState(false);
  // A click leaves no focus behind, so ENTER keeps starting games; ENTER on the button itself (reached with Tab) doesn't start one.
  const press = (act: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => { if (e.detail) e.currentTarget.blur(); act(); };
  return <div className={styles.help} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); }}>
    <button aria-expanded={open} onClick={press(() => { setOpen(!open); if (!open) refresh(); })}>Phone can&apos;t connect?</button>
    {open && link && <div className={styles.panel} role="group" aria-label="Phone can't connect?">
      <p>Usually the phone is on <b>another Wi-Fi</b> or the <b>guest Wi-Fi</b>, or this computer&apos;s <b>firewall</b> stops it.</p>
      {link.kind === "none" ? <p>This computer has no network. Connect it to your Wi-Fi first.</p>
        : link.kind === "fixed" ? <p>The address was fixed with LAN_IP when the game was started.</p>
        : link.of === 1 ? <p>This computer has no other address to try.</p>
        : <>
          <button className={styles.next} onClick={press(next)}>Try the next address</button>
          <p role="status">Now <b>{link.at} of {link.of}</b>: {KIND[link.kind]}.<br />Scan the new code after every try.</p>
        </>}
      <button onClick={press(() => setOpen(false))}>Close</button>
    </div>}
  </div>;
}

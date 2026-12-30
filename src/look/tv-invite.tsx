"use client";

import type { JoinLink } from "@/lib/join-link";
import { Qr } from "./tv-parts";
import styles from "./tv.module.css";

/** The QR code as large as the screen, to scan from the sofa. The main remote opens it; that phone, a key or a click here puts it away. */
export function TvInvite({ link, roomCode, onClose }: { link: JoinLink | null; roomCode: string; onClose: () => void }) {
  return <div className={`${styles.home} ${styles.over} ${styles.invite}`} role="dialog" aria-modal="true" aria-label="Join the room" onClick={onClose}>
    <Qr link={link} roomCode={roomCode} size={940} />
    <div>
      <h2>Scan to join</h2>
      <p>Point your phone&apos;s camera at the code.</p>
      {link && <p>Or type this in your browser:<br />{link.address}</p>}
      <p><b>{roomCode}</b></p>
    </div>
  </div>;
}

"use client";

import { useEffect, useState } from "react";
import { drawQr } from "@/lib/qr";
import { Sheet } from "./phone-parts";
import styles from "./phone.module.css";

/** While the QR code is large on the TV, this phone shows it too, for a friend who stands next to it. */
export function PhoneInvite({ roomCode, onClose }: { roomCode: string; onClose: () => void }) {
  const [code, setCode] = useState("");
  useEffect(() => {
    let gone = false;
    // The address this phone itself came in with, so it works for other phones too.
    void drawQr(`${window.location.origin}/join?code=${roomCode}`).then(drawn => { if (!gone) setCode(drawn); });
    return () => { gone = true; };
  }, [roomCode]);
  return <Sheet title="Scan to join" onClose={onClose}>
    <div className={styles.scan}>
      <div>
        <p>The code is large on the TV now. Friends can also scan it here.</p>
        <button className={`${styles.button} ${styles.main}`} autoFocus onClick={onClose}>Done</button>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made here; next/image has nothing to optimise */}
      {code ? <img className={styles.qr} src={code} alt={`QR code to join room ${roomCode}`} /> : <i className={styles.qr} />}
    </div>
  </Sheet>;
}

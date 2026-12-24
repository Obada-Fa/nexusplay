import type { JoinLink } from "@/lib/join-link";

/** QR code, room code and address, for the corner of the shared screen while nobody is playing. */
export function JoinCard({ link, roomCode, zoom }: { link: JoinLink; roomCode: string; zoom: number }) {
  return <div className="join-card" style={{ zoom }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made here; next/image has nothing to optimise */}
    <img src={link.qr} alt={`QR code to join room ${roomCode}`} />
    <span>JOIN WITH YOUR PHONE</span>
    <strong>{roomCode}</strong>
    <small>{link.address}</small>
  </div>;
}

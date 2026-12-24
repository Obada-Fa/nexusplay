// The address the QR code and the join link use when the TV page was opened as "localhost".
import { networkInterfaces } from "os";
import { NextResponse } from "next/server";
import { lanIp } from "@/lib/lan";

export function GET() {
  return NextResponse.json({ ip: lanIp(networkInterfaces(), process.env.LAN_IP) });
}

// The addresses the QR code and the join link can use; the TV page picks one of them.
import { networkInterfaces } from "os";
import { NextResponse } from "next/server";
import type { LocalAddresses } from "@/lib/address";
import { lanAddresses } from "@/lib/lan";

// Read again at every request: the computer may get another address while the game runs.
export function GET() {
  return NextResponse.json({ fixed: process.env.LAN_IP?.trim() || null, all: lanAddresses(networkInterfaces()) } satisfies LocalAddresses);
}

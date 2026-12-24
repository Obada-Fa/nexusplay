// Is Tower Tumble running on this computer? The TV's tile and the phones' frames ask; nothing is passed on to it.
import { NextResponse } from "next/server";
import { towerPort, towerState } from "@/lib/tower/server";

export async function GET() {
  const port = towerPort();
  return NextResponse.json({ port, state: await towerState(port) });
}

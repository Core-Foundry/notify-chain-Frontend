import { NextResponse } from "next/server";

import { readDb } from "@/src/lib/server/db";
import { fetchSorobanEvents, isLiveMode } from "@/src/lib/server/soroban";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await readDb();
  if (!isLiveMode()) {
    return NextResponse.json({ source: "demo", events: db.events });
  }

  try {
    const events = await fetchSorobanEvents(db.rules, db.watchlist);
    return NextResponse.json({ source: "stellar", events });
  } catch (error) {
    console.error("Failed to load Soroban events", error);
    return NextResponse.json(
      { message: "Unable to load events from Stellar." },
      { status: 502 }
    );
  }
}

import { NextResponse } from "next/server";

import { readDb, updateDb } from "@/src/lib/server/db";
import { isResource, validate } from "@/src/lib/server/resources";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ resource: string }> };

const fail = (message: string, status: number) =>
  NextResponse.json({ message }, { status });

export async function GET(_request: Request, { params }: Context) {
  const { resource } = await params;
  if (!isResource(resource)) return fail("Not found.", 404);

  return NextResponse.json((await readDb())[resource]);
}

export async function POST(request: Request, { params }: Context) {
  const { resource } = await params;
  if (resource !== "rules" && resource !== "watchlist") return fail("Not found.", 404);

  const item = validate(resource, await request.json().catch(() => null), {
    partial: false,
  });
  if (!item) return fail("Invalid request body.", 400);

  const created = await updateDb((db) => {
    const items = db[resource] as unknown as Record<string, unknown>[];
    if (items.some((existing) => existing.id === item.id)) return false;
    items.push(item);
    return true;
  });

  return created
    ? NextResponse.json(item, { status: 201 })
    : fail("That id already exists.", 409);
}

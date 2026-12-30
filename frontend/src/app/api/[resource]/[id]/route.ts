import { NextResponse } from "next/server";

import { updateDb } from "@/src/lib/server/db";
import { isResource, validate } from "@/src/lib/server/resources";

type Context = { params: Promise<{ resource: string; id: string }> };

const fail = (message: string, status: number) =>
  NextResponse.json({ message }, { status });

export async function PATCH(request: Request, { params }: Context) {
  const { resource, id } = await params;
  if (!isResource(resource)) return fail("Not found.", 404);

  const changes = validate(resource, await request.json().catch(() => null), {
    partial: true,
  });
  if (!changes || "id" in changes) return fail("Invalid request body.", 400);

  const updated = await updateDb((db) => {
    const item = (db[resource] as { id: string }[]).find((i) => i.id === id);
    if (!item) return null;
    Object.assign(item, changes);
    if (resource === "events") delete (item as { failureReason?: string }).failureReason;
    return item;
  });

  return updated ? NextResponse.json(updated) : fail("Not found.", 404);
}

export async function DELETE(_request: Request, { params }: Context) {
  const { resource, id } = await params;
  if (!isResource(resource) || resource === "events") return fail("Not found.", 404);

  const removed = await updateDb((db) => {
    const items = db[resource] as { id: string }[];
    const index = items.findIndex((i) => i.id === id);
    if (index === -1) return false;
    items.splice(index, 1);
    return true;
  });

  return removed ? new NextResponse(null, { status: 204 }) : fail("Not found.", 404);
}

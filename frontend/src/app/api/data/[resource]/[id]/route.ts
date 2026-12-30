import { NextResponse } from "next/server";

import { deleteItem, isResource, updateItem } from "@/src/lib/server-store";

type Context = { params: Promise<{ resource: string; id: string }> };

const notFound = () => NextResponse.json({ message: "Not found." }, { status: 404 });

export async function PATCH(request: Request, { params }: Context) {
  const { resource, id } = await params;
  if (!isResource(resource)) return notFound();
  const item = updateItem(resource, id, await request.json().catch(() => null));
  if (item === undefined) return notFound();
  return item
    ? NextResponse.json(item)
    : NextResponse.json({ message: "Invalid update." }, { status: 400 });
}

export async function DELETE(_request: Request, { params }: Context) {
  const { resource, id } = await params;
  if (!isResource(resource) || !deleteItem(resource, id)) return notFound();
  return new NextResponse(null, { status: 204 });
}

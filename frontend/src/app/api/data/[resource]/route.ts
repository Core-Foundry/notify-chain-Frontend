import { NextResponse } from "next/server";

import { createItem, isResource, listItems } from "@/src/lib/server-store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ resource: string }> };

const notFound = () => NextResponse.json({ message: "Not found." }, { status: 404 });

export async function GET(_request: Request, { params }: Context) {
  const { resource } = await params;
  if (!isResource(resource)) return notFound();
  return NextResponse.json(listItems(resource));
}

export async function POST(request: Request, { params }: Context) {
  const { resource } = await params;
  if (!isResource(resource)) return notFound();
  const item = createItem(resource, await request.json().catch(() => null));
  return item
    ? NextResponse.json(item, { status: 201 })
    : NextResponse.json({ message: "Invalid or duplicate item." }, { status: 400 });
}

// Client for /api/data.
import { fetchJson } from "@/src/lib/api";
import type { Resource } from "@/src/lib/server-store";

let queue: Promise<unknown> = Promise.resolve();

// Runs tasks one at a time, in call order, so a slow response can never
// overwrite a newer change.
export function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}

export function request<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  resource: Resource,
  id?: string,
  body?: unknown
): Promise<T> {
  const url = `/api/data/${resource}${id ? `/${encodeURIComponent(id)}` : ""}`;
  return fetchJson<T>(url, {
    method,
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
}

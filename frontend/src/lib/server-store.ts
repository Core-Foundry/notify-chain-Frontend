// Server-side persistence for channels, rules and the watchlist.
// Data lives in a JSON file (seeded from the sample data until the first write),
// so it needs a writable, persistent disk. Swap in a database otherwise.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  channels,
  rules,
  watchlist,
  CHAINS,
  type NotificationChannel,
  type NotificationRule,
  type WatchedContract,
} from "@/src/lib/mock-data";

interface Database {
  channels: NotificationChannel[];
  rules: NotificationRule[];
  watchlist: WatchedContract[];
}

export type Resource = keyof Database;

type Item = Database[Resource][number];
type Check = (value: unknown) => boolean;

const isString: Check = (v) => typeof v === "string";
const isRequired: Check = (v) => typeof v === "string" && v.trim() !== "";
const isNumber: Check = (v) => typeof v === "number" && Number.isFinite(v);
const isBoolean: Check = (v) => typeof v === "boolean";
const isStringOrNull: Check = (v) => v === null || typeof v === "string";
const oneOf = (...options: string[]): Check => (v) => options.includes(v as string);
const listOf = (check: Check): Check => (v) => Array.isArray(v) && v.every(check);

const channelType = oneOf("webhook", "email", "telegram", "discord");

const schemas: Record<Resource, Record<string, Check>> = {
  channels: {
    id: isRequired,
    name: isRequired,
    type: channelType,
    destination: isRequired,
    connected: isBoolean,
    deliveries24h: isNumber,
    successRate: isNumber,
    lastDelivery: isStringOrNull,
  },
  rules: {
    id: isRequired,
    name: isRequired,
    description: isString,
    contract: isRequired,
    eventSignature: isRequired,
    chain: oneOf(...CHAINS),
    condition: isRequired,
    channels: listOf(channelType),
    status: oneOf("active", "paused"),
    triggered24h: isNumber,
    lastTriggered: isStringOrNull,
  },
  watchlist: {
    id: isRequired,
    name: isRequired,
    address: isRequired,
    chain: oneOf(...CHAINS),
    type: oneOf("ERC-20", "ERC-721", "DeFi", "Governance", "Custom"),
    events: listOf(isString),
    eventsToday: isNumber,
    addedAt: isString,
    active: isBoolean,
  },
};

export function isResource(value: string): value is Resource {
  return Object.hasOwn(schemas, value);
}

/** Returns the item limited to known fields, or null if any field is invalid. */
function parseItem(resource: Resource, input: unknown): Item | null {
  if (typeof input !== "object" || input === null) return null;
  const record = input as Record<string, unknown>;
  const fields = Object.entries(schemas[resource]);
  if (!fields.every(([key, check]) => check(record[key]))) return null;
  return Object.fromEntries(fields.map(([key]) => [key, record[key]])) as unknown as Item;
}

const dataFile = () =>
  process.env.DATA_FILE || path.join(process.cwd(), ".data", "store.json");

function read(): Database {
  try {
    return JSON.parse(readFileSync(dataFile(), "utf8")) as Database;
  } catch (error) {
    // Only seed when the file doesn't exist; never overwrite unreadable data.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return structuredClone({ channels, rules, watchlist });
  }
}

// Reads and writes are synchronous, so requests in one process can't interleave.
function write(db: Database) {
  const file = dataFile();
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, JSON.stringify(db, null, 2));
  renameSync(`${file}.tmp`, file);
}

export function listItems(resource: Resource): Item[] {
  return read()[resource];
}

/** Returns null if the item is invalid or its id is taken. */
export function createItem(resource: Resource, input: unknown): Item | null {
  const item = parseItem(resource, input);
  const db = read();
  const items = db[resource] as Item[];
  if (!item || items.some((existing) => existing.id === item.id)) return null;
  items.push(item);
  write(db);
  return item;
}

/** undefined: no such item; null: the update is invalid. */
export function updateItem(
  resource: Resource,
  id: string,
  updates: unknown
): Item | null | undefined {
  const db = read();
  const items = db[resource] as Item[];
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return undefined;
  if (typeof updates !== "object" || updates === null) return null;
  const item = parseItem(resource, { ...items[index], ...updates, id });
  if (!item) return null;
  items[index] = item;
  write(db);
  return item;
}

export function deleteItem(resource: Resource, id: string): boolean {
  const db = read();
  const items = db[resource] as Item[];
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return false;
  items.splice(index, 1);
  write(db);
  return true;
}

// JSON-file persistence for the API routes. Single server instance only.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  channels,
  events,
  rules,
  watchlist,
  type ChainEvent,
  type NotificationChannel,
  type NotificationRule,
  type WatchedContract,
} from "@/src/lib/mock-data";
import { isLiveMode } from "./soroban";

export interface Database {
  channels: NotificationChannel[];
  rules: NotificationRule[];
  watchlist: WatchedContract[];
  events: ChainEvent[];
}

const dataFile = () =>
  path.join(
    process.env.NOTIFY_CHAIN_DATA_DIR ?? path.join(process.cwd(), ".data"),
    "db.json"
  );

export async function readDb(): Promise<Database> {
  try {
    return JSON.parse(await readFile(dataFile(), "utf8")) as Database;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    // Demo mode starts from sample data; live mode starts empty.
    return isLiveMode()
      ? { channels: [], rules: [], watchlist: [], events: [] }
      : structuredClone({ channels, rules, watchlist, events });
  }
}

// Serialize writes so concurrent requests cannot overwrite each other.
let queue: Promise<unknown> = Promise.resolve();

export function updateDb<T>(mutate: (db: Database) => T): Promise<T> {
  const result = queue.then(async () => {
    const db = await readDb();
    const value = mutate(db);
    const file = dataFile();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(`${file}.tmp`, JSON.stringify(db));
    await rename(`${file}.tmp`, file);
    return value;
  });
  queue = result.catch(() => {});
  return result;
}

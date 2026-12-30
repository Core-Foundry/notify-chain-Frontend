// Reads contract events from Stellar Soroban RPC (JSON-RPC over HTTP).
// https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getEvents

import { fetchJson } from "./api";
import { AppError } from "./errors";
import type { ChainEvent, WatchedContract } from "./mock-data";

export const SOROBAN_RPC_URL =
  process.env.NEXT_PUBLIC_SOROBAN_RPC_URL ||
  "https://soroban-testnet.stellar.org";

export const STELLAR_CONTRACT_ID_PATTERN = "C[A-Z2-7]{55}";

const LOOKBACK_LEDGERS = 17_280; // ~24h at 5s per ledger
const IDS_PER_FILTER = 5; // RPC limit
const FILTERS_PER_REQUEST = 5; // RPC limit
const PAGE_SIZE = 1000; // results are oldest first, so page generously
const MAX_PAGES = 10;
const MAX_EVENTS = 100;

interface RpcEvent {
  id: string;
  ledger: number;
  ledgerClosedAt: string;
  contractId: string;
  txHash: string;
  topicJson?: unknown[];
  valueJson?: unknown;
}

interface EventsPage {
  events: RpcEvent[];
  latestLedger: number;
  cursor?: string;
}

/** Active watchlist entries that can be queried on Soroban. */
export function stellarContracts(watchlist: WatchedContract[]) {
  const pattern = new RegExp(`^${STELLAR_CONTRACT_ID_PATTERN}$`);
  return watchlist.filter(
    (c) => c.active && c.chain === "Stellar" && pattern.test(c.address)
  );
}

async function rpc<T>(
  method: string,
  params: unknown,
  signal?: AbortSignal
): Promise<T> {
  const body = await fetchJson<{ result?: T; error?: { message: string } }>(
    SOROBAN_RPC_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal,
    }
  );
  if (!body?.result) {
    throw new AppError(body?.error?.message ?? "Soroban RPC request failed.", {
      code: "soroban_rpc",
    });
  }
  return body.result;
}

// Turns the RPC's JSON form of an ScVal, e.g. {"symbol":"transfer"}, into text.
function formatScVal(value: unknown): string {
  if (value === null || typeof value !== "object") return String(value);
  const inner = Object.values(value)[0];
  return inner !== null && typeof inner === "object"
    ? JSON.stringify(inner)
    : String(inner);
}

function toChainEvent(event: RpcEvent, contract: WatchedContract): ChainEvent {
  const [name, ...topics] = event.topicJson ?? [];
  const args: Record<string, string> = {};
  topics.forEach((topic, i) => {
    args[`topic${i + 1}`] = formatScVal(topic);
  });
  args.value = formatScVal(event.valueJson ?? null);

  return {
    id: event.id,
    contract: contract.name,
    contractAddress: event.contractId,
    eventName: name === undefined ? "event" : formatScVal(name),
    chain: "Stellar",
    blockNumber: event.ledger,
    txHash: event.txHash,
    status: "captured",
    matchedRule: null,
    timestamp: event.ledgerClosedAt,
    args,
  };
}

// An event cursor starts with a TOID, whose upper 32 bits are the ledger.
function cursorLedger(cursor: string) {
  return Number(BigInt(cursor.split("-")[0]) >> BigInt(32));
}

/** Events from the last ~24h for the given contracts, newest first. */
export async function fetchContractEvents(
  contracts: WatchedContract[],
  signal?: AbortSignal
): Promise<ChainEvent[]> {
  if (contracts.length === 0) return [];

  const byAddress = new Map(contracts.map((c) => [c.address, c]));
  const ids = [...byAddress.keys()];
  const health = await rpc<{ latestLedger: number; oldestLedger: number }>(
    "getHealth",
    undefined,
    signal
  );
  // The margin keeps the start inside the retention window as it advances.
  const startLedger = Math.max(
    health.latestLedger - LOOKBACK_LEDGERS,
    health.oldestLedger + 10
  );

  const found: RpcEvent[] = [];
  const batchSize = IDS_PER_FILTER * FILTERS_PER_REQUEST;

  for (let start = 0; start < ids.length; start += batchSize) {
    const batch = ids.slice(start, start + batchSize);
    const filters = [];
    for (let i = 0; i < batch.length; i += IDS_PER_FILTER) {
      filters.push({
        type: "contract",
        contractIds: batch.slice(i, i + IDS_PER_FILTER),
      });
    }

    // The RPC scans a limited ledger range per call, so follow the cursor.
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const result: EventsPage = await rpc<EventsPage>(
        "getEvents",
        {
          ...(cursor ? {} : { startLedger }),
          filters,
          pagination: { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) },
          xdrFormat: "json",
        },
        signal
      );
      found.push(...result.events);
      if (!result.cursor || result.cursor === cursor) break;
      cursor = result.cursor;
      if (cursorLedger(cursor) >= result.latestLedger) break;
    }
  }

  return found
    .flatMap((event) => {
      const contract = byAddress.get(event.contractId);
      return contract ? [toChainEvent(event, contract)] : [];
    })
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, MAX_EVENTS);
}

// Reads the Notify Chain contract's events from Soroban RPC.
// https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/getEvents
import { fetchJson } from "@/src/lib/api";
import type { ChainEvent } from "@/src/lib/mock-data";

const RPC_URL = process.env.NEXT_PUBLIC_STELLAR_RPC_URL;
const CONTRACT_ID = process.env.NEXT_PUBLIC_NOTIFY_CHAIN_CONTRACT_ID;

export const isSorobanConfigured = Boolean(RPC_URL && CONTRACT_ID);

// About 12 hours of ledgers.
const LOOKBACK_LEDGERS = 9000;
const PAGE_SIZE = 100;
const MAX_PAGES = 10;

interface SorobanEvent {
  id: string;
  ledger: number;
  ledgerClosedAt: string;
  contractId: string;
  txHash: string;
  topicJson: unknown[];
  valueJson: unknown;
}

async function rpc<T>(method: string, params?: unknown): Promise<T> {
  const response = await fetchJson<{ result?: T; error?: { message: string } }>(RPC_URL!, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!response.result) {
    throw new Error(response.error?.message ?? `Soroban RPC ${method} failed.`);
  }
  return response.result;
}

// ScVal JSON is a single-key wrapper such as {"symbol":"x"} or {"address":"G..."}.
function formatScVal(value: unknown): string {
  if (typeof value !== "object" || value === null) return String(value);
  const entries = Object.values(value);
  const inner = entries.length === 1 ? entries[0] : value;
  return typeof inner === "object" && inner !== null ? JSON.stringify(inner) : String(inner);
}

function toChainEvent(event: SorobanEvent): ChainEvent {
  const [name, ...topics] = event.topicJson;
  const args = Object.fromEntries(topics.map((t, i) => [`topic${i + 1}`, formatScVal(t)]));
  args.value = formatScVal(event.valueJson);

  return {
    id: event.id,
    contract: "Notify Chain",
    contractAddress: event.contractId,
    eventName: formatScVal(name),
    chain: "Stellar",
    blockNumber: event.ledger,
    txHash: event.txHash,
    // Nothing delivers notifications for on-chain events yet.
    status: "pending",
    matchedRule: null,
    timestamp: event.ledgerClosedAt,
    args,
  };
}

/** Recent contract events, newest first. */
export async function fetchContractEvents(): Promise<ChainEvent[]> {
  const { sequence } = await rpc<{ sequence: number }>("getLatestLedger");
  const filters = [{ type: "contract", contractIds: [CONTRACT_ID] }];
  const events: SorobanEvent[] = [];
  let cursor: string | undefined;

  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await rpc<{ events: SorobanEvent[]; cursor?: string }>("getEvents", {
      // A cursor and startLedger are mutually exclusive.
      ...(cursor ? {} : { startLedger: Math.max(1, sequence - LOOKBACK_LEDGERS) }),
      filters,
      pagination: { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) },
      xdrFormat: "json",
    });
    events.push(...result.events);
    if (result.events.length < PAGE_SIZE || !result.cursor) break;
    cursor = result.cursor;
  }

  return events.map(toChainEvent).reverse();
}

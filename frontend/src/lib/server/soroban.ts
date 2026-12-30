import { rpc, scValToNative, StrKey } from "@stellar/stellar-sdk";

import type { ChainEvent, NotificationRule, WatchedContract } from "@/src/lib/mock-data";

// Roughly the largest ledger window a single getEvents scan covers (~14h).
const LEDGER_WINDOW = 9_999;
const PAGE_SIZE = 200;
const MAX_PAGES = 10;
const MAX_EVENTS = 100;

/** Live mode is on when a Notify-Chain contract id is configured. */
export function isLiveMode(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_NOTIFY_CHAIN_CONTRACT_ID);
}

function stringify(value: unknown): string {
  if (value instanceof Uint8Array) return Buffer.from(value).toString("hex");
  if (typeof value === "string") return value;
  return JSON.stringify(value, (_key, v) =>
    typeof v === "bigint" ? v.toString() : v
  );
}

// `#[contractevent]` topics are snake_case, signatures are often PascalCase.
function normalizeName(name: string): string {
  return name.split("(")[0].replace(/_/g, "").trim().toLowerCase();
}

export function toChainEvent(
  event: rpc.Api.EventResponse,
  rules: NotificationRule[],
  watchlist: WatchedContract[]
): ChainEvent {
  const address = event.contractId?.toString() ?? "";
  const name = watchlist.find((w) => w.address === address)?.name;
  const [first, ...topics] = event.topic.map((t) => scValToNative(t));
  const eventName = first === undefined ? "unknown" : stringify(first);

  const rule = rules.find(
    (r) =>
      r.status === "active" &&
      (r.contract === address || r.contract === name) &&
      normalizeName(r.eventSignature) === normalizeName(eventName)
  );

  const args: Record<string, string> = {};
  topics.forEach((topic, i) => (args[`topic${i + 1}`] = stringify(topic)));
  args.value = stringify(scValToNative(event.value));

  return {
    id: event.id,
    contract: name ?? `${address.slice(0, 4)}…${address.slice(-4)}`,
    contractAddress: address,
    eventName,
    chain: "Stellar",
    blockNumber: event.ledger,
    txHash: event.txHash,
    // Nothing delivers notifications yet, so no event can claim "delivered".
    status: "pending",
    matchedRule: rule?.name ?? null,
    timestamp: event.ledgerClosedAt,
    args,
  };
}

/** Recent events of the configured contract and watched Stellar contracts. */
export async function fetchSorobanEvents(
  rules: NotificationRule[],
  watchlist: WatchedContract[]
): Promise<ChainEvent[]> {
  const url =
    process.env.NEXT_PUBLIC_STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org";
  const server = new rpc.Server(url, { allowHttp: url.startsWith("http://") });

  const contractIds = [
    ...new Set([
      process.env.NEXT_PUBLIC_NOTIFY_CHAIN_CONTRACT_ID as string,
      ...watchlist.filter((w) => w.active).map((w) => w.address),
    ]),
  ].filter((id) => StrKey.isValidContract(id));

  if (contractIds.length === 0) {
    throw new Error("NEXT_PUBLIC_NOTIFY_CHAIN_CONTRACT_ID is not a valid contract id.");
  }

  // The RPC allows 5 filters of 5 contract ids each.
  const filters: rpc.Api.EventFilter[] = [];
  for (let i = 0; i < Math.min(contractIds.length, 25); i += 5) {
    filters.push({ type: "contract", contractIds: contractIds.slice(i, i + 5) });
  }

  const { sequence } = await server.getLatestLedger();
  let page = await server.getEvents({
    filters,
    startLedger: Math.max(1, sequence - LEDGER_WINDOW),
    limit: PAGE_SIZE,
  });
  let events = page.events;

  // Results are oldest first, so page forward to reach the newest ones.
  for (let i = 1; i < MAX_PAGES && page.events.length === PAGE_SIZE && page.cursor; i++) {
    page = await server.getEvents({ filters, cursor: page.cursor, limit: PAGE_SIZE });
    events = [...events, ...page.events].slice(-MAX_EVENTS);
  }

  return events
    .slice(-MAX_EVENTS)
    .reverse()
    .map((event) => toChainEvent(event, rules, watchlist));
}

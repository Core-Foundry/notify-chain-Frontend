// Field validation for the CRUD routes.
type Check = (value: unknown) => boolean;

const text: Check = (v) => typeof v === "string";
const required: Check = (v) => typeof v === "string" && v.trim() !== "";
const bool: Check = (v) => typeof v === "boolean";
const count: Check = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
const oneOf =
  (...values: string[]): Check =>
  (v) =>
    values.includes(v as string);
const listOf =
  (check: Check): Check =>
  (v) =>
    Array.isArray(v) && v.every(check);

const chain = oneOf("Stellar", "Ethereum", "Base", "Arbitrum", "Optimism", "Polygon");

export const schemas = {
  rules: {
    id: required,
    name: required,
    description: text,
    contract: required,
    eventSignature: required,
    chain,
    condition: required,
    channels: listOf(oneOf("webhook", "email", "telegram", "discord")),
    status: oneOf("active", "paused"),
    triggered24h: count,
    lastTriggered: (v) => v === null || text(v),
  },
  watchlist: {
    id: required,
    name: required,
    address: required,
    chain,
    type: oneOf("ERC-20", "ERC-721", "DeFi", "Governance", "Custom"),
    events: listOf(text),
    eventsToday: count,
    addedAt: text,
    active: bool,
  },
  // Channels are created through /api/channels; only updates are validated here.
  channels: { name: required, connected: bool },
  // Events are read-only apart from recording a successful retry.
  events: { status: oneOf("delivered") },
} satisfies Record<string, Record<string, Check>>;

export type Resource = keyof typeof schemas;

export function isResource(value: string): value is Resource {
  return Object.hasOwn(schemas, value);
}

/** Returns the body if every field is known and valid, otherwise null. */
export function validate(
  resource: Resource,
  body: unknown,
  { partial }: { partial: boolean }
): Record<string, unknown> | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;

  const schema: Record<string, Check> = schemas[resource];
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  const valid =
    keys.length > 0 &&
    keys.every((key) => Object.hasOwn(schema, key) && schema[key](record[key])) &&
    (partial || Object.keys(schema).every((key) => key in record));

  return valid ? record : null;
}

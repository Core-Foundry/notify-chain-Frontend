"use client";

import { useEffect, useMemo, useState } from "react";
import { useData } from "@/src/store";
import type { ChainEvent } from "./mock-data";
import { fetchContractEvents, stellarContracts } from "./soroban";

const POLL_MS = 30_000;

/**
 * Events to display. Once a Stellar contract is actively watched these are
 * polled from Soroban RPC; until then the store's sample events are returned.
 */
export function useEvents() {
  const watchlist = useData((state) => state.watchlist);
  const sampleEvents = useData((state) => state.events);
  const contracts = useMemo(() => stellarContracts(watchlist), [watchlist]);
  const key = contracts.map((c) => `${c.address}:${c.name}`).join(",");

  // Results are tagged with the watchlist they came from, so stale ones are ignored.
  const [result, setResult] = useState<{
    key: string;
    events: ChainEvent[];
    error: string | null;
  }>({ key: "", events: [], error: null });

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function load() {
      try {
        const events = await fetchContractEvents(contracts, controller.signal);
        if (controller.signal.aborted) return;
        setResult({ key, events, error: null });
      } catch (error) {
        if (controller.signal.aborted) return;
        const message =
          error instanceof Error ? error.message : "Unable to load events.";
        setResult((prev) => ({
          key,
          events: prev.key === key ? prev.events : [],
          error: message,
        }));
      }
      timer = setTimeout(load, POLL_MS);
    }

    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
    // `key` captures everything about `contracts` that affects the result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const isLive = key !== "";
  const current = result.key === key;

  return {
    events: isLive ? (current ? result.events : []) : sampleEvents,
    isLive,
    isLoading: isLive && !current,
    error: isLive && current ? result.error : null,
  };
}

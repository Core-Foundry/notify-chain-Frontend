"use client";

import { useEffect } from "react";
import { notifyError } from "@/src/lib/notify";
import { fetchContractEvents, isSorobanConfigured } from "@/src/lib/soroban";
import { useAppStore } from "@/src/store";

const EVENT_POLL_MS = 30_000;

/** Loads saved data from the API and, if configured, live Soroban events. */
export function DataLoader() {
  useEffect(() => {
    useAppStore.getState().loadData().catch((error) => notifyError(error));

    if (!isSorobanConfigured) return;

    // Don't show sample events while waiting for real ones.
    useAppStore.setState({ events: [] });
    let cancelled = false;
    let failed = false;
    const loadEvents = async () => {
      try {
        const events = await fetchContractEvents();
        failed = false;
        if (!cancelled) useAppStore.setState({ events });
      } catch (error) {
        // Report once per outage rather than on every poll.
        if (!failed && !cancelled) notifyError(error);
        failed = true;
      }
    };
    loadEvents();
    const timer = setInterval(loadEvents, EVENT_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return null;
}

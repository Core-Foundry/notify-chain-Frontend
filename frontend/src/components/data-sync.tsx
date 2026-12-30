"use client";

import { useEffect } from "react";
import { useAppStore } from "@/src/store";

const EVENT_POLL_MS = 10_000;

/** Loads server data for the app pages and keeps the event feed fresh. */
export function DataSync() {
  useEffect(() => {
    const { loadData, loadEvents } = useAppStore.getState();
    void loadData();
    const timer = setInterval(() => void loadEvents(), EVENT_POLL_MS);
    return () => clearInterval(timer);
  }, []);

  return null;
}

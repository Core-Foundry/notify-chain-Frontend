import type { StateCreator } from 'zustand';
import type { AppStore, DataState, DataActions } from '../types';
import type { ChainEvent, NotificationChannel, NotificationRule, WatchedContract } from '@/src/lib/mock-data';
import { fetchJson } from '@/src/lib/api';
import { notifyError } from '@/src/lib/notify';

const API = process.env.NEXT_PUBLIC_API_BASE_URL || '/api';

function send(path: string, method: string, body?: unknown) {
  return fetchJson(`${API}/${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export const dataSlice: StateCreator<AppStore, [], [], DataState & DataActions> = (set, get) => {
  // Changes are applied optimistically; on failure, resync with the server.
  const persist = (request: Promise<unknown>) => {
    request.catch((error) => {
      notifyError(error);
      void get().loadData();
    });
  };

  const patch = (resource: string, id: string, changes: object) =>
    persist(send(`${resource}/${encodeURIComponent(id)}`, 'PATCH', changes));

  const remove = (resource: string, id: string) =>
    persist(send(`${resource}/${encodeURIComponent(id)}`, 'DELETE'));

  return {
    // Initial state, filled from the API by loadData/loadEvents
    channels: [],
    rules: [],
    watchlist: [],
    events: [],
    eventSource: null,

    loadData: async () => {
      try {
        const [channels, rules, watchlist] = await Promise.all([
          fetchJson<NotificationChannel[]>(`${API}/channels`),
          fetchJson<NotificationRule[]>(`${API}/rules`),
          fetchJson<WatchedContract[]>(`${API}/watchlist`),
        ]);
        set({ channels, rules, watchlist });
      } catch (error) {
        notifyError(error);
      }
      await get().loadEvents();
    },

    loadEvents: async () => {
      try {
        const { events, source } = await fetchJson<{
          events: ChainEvent[];
          source: 'demo' | 'stellar';
        }>(`${API}/events`);
        set({ events, eventSource: source });
      } catch (error) {
        // Only report the first failure; this is polled.
        if (get().eventSource !== 'error') notifyError(error);
        set({ eventSource: 'error' });
      }
    },

    // Channels actions
    updateChannel: (id, updates) => {
      set((state) => ({
        channels: state.channels.map((c) =>
          c.id === id ? { ...c, ...updates } : c
        ),
      }));
      patch('channels', id, updates);
    },

    toggleChannel: (id) => {
      const channel = get().channels.find((c) => c.id === id);
      if (channel) get().updateChannel(id, { connected: !channel.connected });
    },

    // The channel was already saved by POST /api/channels.
    addChannel: (channel) =>
      set((state) => ({
        channels: [...state.channels.filter((c) => c.id !== channel.id), channel],
      })),

    removeChannel: (id) => {
      set((state) => ({
        channels: state.channels.filter((c) => c.id !== id),
      }));
      remove('channels', id);
    },

    // Rules actions
    updateRule: (id, updates) => {
      set((state) => ({
        rules: state.rules.map((r) =>
          r.id === id ? { ...r, ...updates } : r
        ),
      }));
      patch('rules', id, updates);
    },

    toggleRule: (id) => {
      const rule = get().rules.find((r) => r.id === id);
      if (rule) {
        get().updateRule(id, { status: rule.status === 'active' ? 'paused' : 'active' });
      }
    },

    addRule: (rule) => {
      set((state) => ({ rules: [...state.rules, rule] }));
      persist(send('rules', 'POST', rule));
    },

    removeRule: (id) => {
      set((state) => ({ rules: state.rules.filter((r) => r.id !== id) }));
      remove('rules', id);
    },

    // Watchlist actions
    updateWatchlistItem: (id, updates) => {
      set((state) => ({
        watchlist: state.watchlist.map((w) =>
          w.id === id ? { ...w, ...updates } : w
        ),
      }));
      patch('watchlist', id, updates);
    },

    toggleWatchlistItem: (id) => {
      const item = get().watchlist.find((w) => w.id === id);
      if (item) get().updateWatchlistItem(id, { active: !item.active });
    },

    addWatchlistItem: (item) => {
      set((state) => ({ watchlist: [...state.watchlist, item] }));
      persist(send('watchlist', 'POST', item));
    },

    removeWatchlistItem: (id) => {
      set((state) => ({
        watchlist: state.watchlist.filter((w) => w.id !== id),
      }));
      remove('watchlist', id);
    },

    // Events actions
    updateEvent: (id, updates) =>
      set((state) => ({
        events: state.events.map((e) =>
          e.id === id ? { ...e, ...updates } : e
        ),
      })),

    // Mark a previously failed notification as re-delivered and clear its
    // failure reason. Used by the retry-notification modal once a retry succeeds.
    retryNotification: (id) => {
      get().updateEvent(id, { status: 'delivered', failureReason: undefined });
      patch('events', id, { status: 'delivered' });
    },

    // Discard local state and reload what the server has.
    resetData: () => {
      void get().loadData();
    },
  };
};

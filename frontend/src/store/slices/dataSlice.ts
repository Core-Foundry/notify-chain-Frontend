import type { StateCreator } from 'zustand';
import type { AppStore, DataState, DataActions } from '../types';
import type { ChainEvent, NotificationChannel, NotificationRule, WatchedContract } from '@/src/lib/mock-data';
import { channels as initialChannels, rules as initialRules, watchlist as initialWatchlist, events as initialEvents } from '@/src/lib/mock-data';
import { enqueue, request } from '@/src/lib/data-api';
import { notifyError } from '@/src/lib/notify';

export const dataSlice: StateCreator<AppStore, [], [], DataState & DataActions> = (set, get) => {
  const loadData = () =>
    enqueue(async () => {
      const [channels, rules, watchlist] = await Promise.all([
        request<NotificationChannel[]>('GET', 'channels'),
        request<NotificationRule[]>('GET', 'rules'),
        request<WatchedContract[]>('GET', 'watchlist'),
      ]);
      set({ channels, rules, watchlist });
    });

  // Changes are applied locally first; if saving fails, reload the saved data.
  const save = (...args: Parameters<typeof request>) => {
    enqueue(() => request(...args)).catch((error) => {
      notifyError(error);
      loadData().catch(() => undefined);
    });
  };

  return {
    // Initial state
    channels: initialChannels,
    rules: initialRules,
    watchlist: initialWatchlist,
    events: initialEvents,

    loadData,

    // Channels actions
    updateChannel: (id: string, updates: Partial<NotificationChannel>) => {
      set((state) => ({
        channels: state.channels.map((c) =>
          c.id === id ? { ...c, ...updates } : c
        ),
      }));
      save('PATCH', 'channels', id, updates);
    },

    toggleChannel: (id: string) => {
      set((state) => ({
        channels: state.channels.map((c) =>
          c.id === id ? { ...c, connected: !c.connected } : c
        ),
      }));
      const channel = get().channels.find((c) => c.id === id);
      if (channel) save('PATCH', 'channels', id, { connected: channel.connected });
    },

    // No save here: POST /api/channels has already stored the new channel.
    addChannel: (channel: NotificationChannel) =>
      set((state) => ({
        channels: [...state.channels, channel],
      })),

    removeChannel: (id: string) => {
      set((state) => ({
        channels: state.channels.filter((c) => c.id !== id),
      }));
      save('DELETE', 'channels', id);
    },

    // Rules actions
    updateRule: (id: string, updates: Partial<NotificationRule>) => {
      set((state) => ({
        rules: state.rules.map((r) =>
          r.id === id ? { ...r, ...updates } : r
        ),
      }));
      save('PATCH', 'rules', id, updates);
    },

    toggleRule: (id: string) => {
      set((state) => ({
        rules: state.rules.map((r) =>
          r.id === id
            ? { ...r, status: r.status === 'active' ? 'paused' : 'active' }
            : r
        ),
      }));
      const rule = get().rules.find((r) => r.id === id);
      if (rule) save('PATCH', 'rules', id, { status: rule.status });
    },

    addRule: (rule: NotificationRule) => {
      set((state) => ({
        rules: [...state.rules, rule],
      }));
      save('POST', 'rules', undefined, rule);
    },

    removeRule: (id: string) => {
      set((state) => ({
        rules: state.rules.filter((r) => r.id !== id),
      }));
      save('DELETE', 'rules', id);
    },

    // Watchlist actions
    updateWatchlistItem: (id: string, updates: Partial<WatchedContract>) => {
      set((state) => ({
        watchlist: state.watchlist.map((w) =>
          w.id === id ? { ...w, ...updates } : w
        ),
      }));
      save('PATCH', 'watchlist', id, updates);
    },

    toggleWatchlistItem: (id: string) => {
      set((state) => ({
        watchlist: state.watchlist.map((w) =>
          w.id === id ? { ...w, active: !w.active } : w
        ),
      }));
      const item = get().watchlist.find((w) => w.id === id);
      if (item) save('PATCH', 'watchlist', id, { active: item.active });
    },

    addWatchlistItem: (item: WatchedContract) => {
      set((state) => ({
        watchlist: [...state.watchlist, item],
      }));
      save('POST', 'watchlist', undefined, item);
    },

    removeWatchlistItem: (id: string) => {
      set((state) => ({
        watchlist: state.watchlist.filter((w) => w.id !== id),
      }));
      save('DELETE', 'watchlist', id);
    },

    // Events actions
    updateEvent: (id: string, updates: Partial<ChainEvent>) =>
      set((state) => ({
        events: state.events.map((e) =>
          e.id === id ? { ...e, ...updates } : e
        ),
      })),

    // Mark a previously failed notification as re-delivered and clear its
    // failure reason. Used by the retry-notification modal once a retry succeeds.
    retryNotification: (id: string) =>
      set((state) => ({
        events: state.events.map((e) =>
          e.id === id
            ? { ...e, status: 'delivered', failureReason: undefined }
            : e
        ),
      })),

    resetData: () =>
      set(() => ({
        channels: initialChannels,
        rules: initialRules,
        watchlist: initialWatchlist,
        events: initialEvents,
      })),
  };
};

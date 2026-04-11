// Global state management for AgriFarm Enterprise Suite
import { useState, useCallback, useEffect } from 'react';

// Safe AsyncStorage wrapper — falls back to in-memory when native module
// is unavailable (e.g. Expo Go). Production builds use real persistence.
const memoryFallback: Record<string, string> = {};

const storage = {
  async getItem(key: string): Promise<string | null> {
    try {
      const AS = require('@react-native-async-storage/async-storage').default;
      return await AS.getItem(key);
    } catch {
      return memoryFallback[key] ?? null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      const AS = require('@react-native-async-storage/async-storage').default;
      await AS.setItem(key, value);
    } catch {
      memoryFallback[key] = value;
    }
  },
};

type Listener = () => void;

const STORAGE_KEY = 'agrifarm-app-state';

class Store<T> {
  private state: T;
  private listeners: Set<Listener> = new Set();

  constructor(initialState: T) {
    this.state = initialState;
  }

  getState(): T {
    return this.state;
  }

  setState(partial: Partial<T>) {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach(listener => listener());
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export interface AppState {
  currentOrg: { id: string; name: string; slug: string } | null;
  currentFarm: { id: string; name: string; location: string } | null;
  currentUser: { id: string; name: string; role: string; email: string } | null;
  sidebarOpen: boolean;
  activePage: string;
  notifications: number;
  isHydrated: boolean;
  darkMode: boolean;
}

const defaultState: AppState = {
  currentOrg: {
    id: 'a0000000-0000-0000-0000-000000000001',
    name: 'GreenValley Agri Corp',
    slug: 'greenvalley',
  },
  currentFarm: {
    id: 'b0000000-0000-0000-0000-000000000001',
    name: 'Riverside Ranch',
    location: 'Springfield, IL',
  },
  currentUser: null,
  sidebarOpen: false,
  activePage: 'dashboard',
  notifications: 0,
  isHydrated: false,
  darkMode: false,
};

export const appStore = new Store<AppState>(defaultState);

const getPersistedSlice = (state: AppState) => ({
  currentOrg: state.currentOrg,
  currentFarm: state.currentFarm,
  currentUser: state.currentUser,
  notifications: state.notifications,
  darkMode: state.darkMode,
});

export async function hydrateAppStore() {
  try {
    const raw = await storage.getItem(STORAGE_KEY);
    if (raw) {
      const persisted = JSON.parse(raw);
      appStore.setState({ ...persisted, isHydrated: true });
      return;
    }
  } catch {
    // silently ignored — defaults used
  }
  appStore.setState({ isHydrated: true });
}

export async function persistAppState(state: AppState = appStore.getState()) {
  try {
    await storage.setItem(STORAGE_KEY, JSON.stringify(getPersistedSlice(state)));
  } catch {
    // silently ignored — in-memory fallback already handled inside storage wrapper
  }
}

export function useAppStore(): [AppState, (partial: Partial<AppState>) => void] {
  const [snapshot, setSnapshot] = useState(appStore.getState());

  const update = useCallback((partial: Partial<AppState>) => {
    appStore.setState(partial);
    void persistAppState(appStore.getState());
  }, []);

  useEffect(() => {
    const unsub = appStore.subscribe(() => {
      setSnapshot(appStore.getState());
    });
    return () => {
      unsub();
    };
  }, []);

  return [snapshot, update];
}

export const farmOptions = [
  { id: 'b0000000-0000-0000-0000-000000000001', name: 'Riverside Ranch', location: 'Springfield, IL' },
  { id: 'b0000000-0000-0000-0000-000000000002', name: 'Hilltop Poultry Farm', location: 'Decatur, IL' },
  { id: 'b0000000-0000-0000-0000-000000000003', name: 'Prairie Croplands', location: 'Champaign, IL' },
];

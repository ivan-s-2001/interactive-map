export function createBrowserStorage(getStorage: () => Storage) {
  const memory = new Map<string, string>();
  const listeners = new Set<() => void>();
  let backing: Storage | undefined, initialized = false, temporary = false;
  const fail = () => {
    if (temporary) return;
    temporary = true;
    for (const listener of listeners) listener();
  };
  const init = () => {
    if (initialized) return;
    initialized = true;
    try {
      backing = getStorage();
      for (let i = 0; i < backing.length; i++) {
        const key = backing.key(i);
        if (key !== null) {
          const value = backing.getItem(key);
          if (value !== null) memory.set(key, value);
        }
      }
    } catch { fail(); }
  };
  const storage: Storage = {
    get length() {
      init();
      try { if (!temporary) return backing!.length; } catch { fail(); }
      return memory.size;
    },
    key(index) {
      init();
      try { if (!temporary) return backing!.key(index); } catch { fail(); }
      return [...memory.keys()][index] ?? null;
    },
    getItem(key) {
      init();
      try {
        if (!temporary) {
          const value = backing!.getItem(key);
          if (value === null) memory.delete(key); else memory.set(key, value);
          return value;
        }
      } catch { fail(); }
      return memory.get(key) ?? null;
    },
    setItem(key, value) {
      init(); memory.set(key, value);
      try { if (!temporary) backing!.setItem(key, value); } catch { fail(); }
    },
    removeItem(key) {
      init(); memory.delete(key);
      try { if (!temporary) backing!.removeItem(key); } catch { fail(); }
    },
    clear() {
      init(); memory.clear();
      try { if (!temporary) backing!.clear(); } catch { fail(); }
    },
  };
  return {
    storage,
    isTemporary: () => { init(); return temporary; },
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
const browserStorage = createBrowserStorage(() => localStorage);
export const persistentStorage = browserStorage.storage;
export const isStorageTemporary = browserStorage.isTemporary;
export const subscribeStorage = browserStorage.subscribe;

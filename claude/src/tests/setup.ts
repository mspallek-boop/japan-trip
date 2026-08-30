/**
 * jsdom in dieser Version stellt kein `localStorage` bereit. Die App greift an
 * mehreren Stellen darauf zu und fängt Fehler zwar ab, für die Tests brauchen
 * wir aber echtes Verhalten. Deshalb ein minimaler In-Memory-Ersatz.
 */
if (typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  const shim: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k) => (store.has(k) ? store.get(k)! : null),
    key: (i) => [...store.keys()][i] ?? null,
    removeItem: (k) => void store.delete(k),
    setItem: (k, v) => void store.set(k, String(v)),
  };
  Object.defineProperty(globalThis, "localStorage", { value: shim, configurable: true });
  Object.defineProperty(globalThis, "sessionStorage", { value: shim, configurable: true });
}

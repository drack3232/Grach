/**
 * Every persisted zustand store registers here, so cloud sync can make a store
 * re-read localStorage after newer data arrived from another device.
 */
type Rehydratable = {
  persist: { rehydrate: () => Promise<void> | void; getOptions: () => { name?: string } };
  getInitialState: () => unknown;
  setState: (s: never, replace: true) => void;
};

const stores = new Map<string, Rehydratable>();

export function registerPersist<T extends Rehydratable>(store: T) {
  const name = store.persist.getOptions().name;
  if (name) stores.set(name, store);
  return store;
}

export const syncedKeys = () => [...stores.keys()];

export async function rehydrate(key: string) {
  await stores.get(key)?.persist.rehydrate();
}

/** Back to the store's defaults (used when another account signs in on this device). */
export function resetStore(key: string) {
  const s = stores.get(key);
  if (s) s.setState(s.getInitialState() as never, true);
}

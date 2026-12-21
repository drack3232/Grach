/**
 * Every persisted zustand store registers here, so cloud sync can make a store
 * re-read localStorage after newer data arrived from another device.
 */
type Rehydratable = { persist: { rehydrate: () => Promise<void> | void; getOptions: () => { name?: string } } };

const stores = new Map<string, Rehydratable>();

export function registerPersist(store: Rehydratable) {
  const name = store.persist.getOptions().name;
  if (name) stores.set(name, store);
  return store;
}

export const syncedKeys = () => [...stores.keys()];

export async function rehydrate(key: string) {
  await stores.get(key)?.persist.rehydrate();
}

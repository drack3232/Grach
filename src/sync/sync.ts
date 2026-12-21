import type { Session } from "@supabase/supabase-js";
import { create } from "zustand";
import { supabase } from "./supabase";
import { rehydrate, syncedKeys } from "./registry";

/**
 * Cloud sync: each persisted store (one localStorage key) is one row in `user_state`.
 * - Local edits are pushed ~1.5 s after they happen.
 * - Remote changes are pulled on sign-in, when the window regains focus and every 60 s.
 * - Conflicts: the newer write wins, per store.
 */

type Status = "local" | "signed-out" | "syncing" | "synced" | "error";

type SyncState = {
  session: Session | null;
  status: Status;
  lastSync: number | null;
  error: string | null;
};

export const useSync = create<SyncState>(() => ({
  session: null,
  status: supabase ? "signed-out" : "local",
  lastSync: null,
  error: null,
}));

// Per store: the last value this device knows the server has.
const META = "grach-sync-meta";
type Meta = Record<string, { value: string; at: number }>;
const readMeta = (): Meta => {
  try {
    return JSON.parse(localStorage.getItem(META) ?? "{}");
  } catch {
    return {};
  }
};
const writeMeta = (m: Meta) => localStorage.setItem(META, JSON.stringify(m));

let pushTimer: ReturnType<typeof setTimeout> | undefined;
let busy = false;

async function pull() {
  const s = useSync.getState().session;
  if (!supabase || !s) return;
  const { data, error } = await supabase.from("user_state").select("key,data,updated_at");
  if (error) throw error;
  const meta = readMeta();
  for (const row of data ?? []) {
    const remote = JSON.stringify(row.data);
    const remoteAt = Date.parse(row.updated_at);
    const local = localStorage.getItem(row.key);
    // A store this device never synced (e.g. fresh install with demo data) never overrides the cloud.
    const neverSynced = !meta[row.key];
    const localDirty = !neverSynced && local !== null && local !== meta[row.key]?.value;
    if (local === remote) {
      meta[row.key] = { value: remote, at: remoteAt };
    } else if (!localDirty) {
      // Nothing unsynced here: take the server copy.
      localStorage.setItem(row.key, remote);
      meta[row.key] = { value: remote, at: remoteAt };
      await rehydrate(row.key);
    }
    // else: this device has a newer unsynced edit; push() sends it and it wins.
  }
  writeMeta(meta);
}

async function push() {
  const s = useSync.getState().session;
  if (!supabase || !s) return;
  const meta = readMeta();
  const rows = [];
  for (const key of syncedKeys()) {
    const value = localStorage.getItem(key);
    if (value === null || value === meta[key]?.value) continue;
    try {
      rows.push({ user_id: s.user.id, key, data: JSON.parse(value), updated_at: new Date().toISOString() });
    } catch {
      /* not JSON: skip */
    }
  }
  if (!rows.length) return;
  const { error } = await supabase.from("user_state").upsert(rows);
  if (error) throw error;
  const now = Date.now();
  for (const r of rows) meta[r.key] = { value: JSON.stringify(r.data), at: now };
  writeMeta(meta);
}

export async function syncNow() {
  if (busy || !useSync.getState().session) return;
  busy = true;
  useSync.setState({ status: "syncing", error: null });
  try {
    await pull();
    await push();
    useSync.setState({ status: "synced", lastSync: Date.now() });
  } catch (e) {
    useSync.setState({ status: "error", error: e instanceof Error ? e.message : String(e) });
  } finally {
    busy = false;
  }
}

function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    if (!useSync.getState().session || busy) return;
    push()
      .then(() => useSync.setState({ status: "synced", lastSync: Date.now(), error: null }))
      .catch((e) => useSync.setState({ status: "error", error: e instanceof Error ? e.message : String(e) }));
  }, 1500);
}

let started = false;

/** Call once at startup. */
export function startSync() {
  if (started || !supabase) return;
  started = true;

  supabase.auth.getSession().then(({ data }) => {
    useSync.setState({ session: data.session, status: data.session ? "syncing" : "signed-out" });
    if (data.session) void syncNow();
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    const was = useSync.getState().session?.user.id;
    useSync.setState({ session, status: session ? useSync.getState().status : "signed-out" });
    if (session && session.user.id !== was) {
      // New sign-in on this device: forget what was synced for another user.
      if (was) localStorage.removeItem(META);
      void syncNow();
    }
  });

  // Detect local edits cheaply: compare each store's localStorage value every second.
  let last = new Map<string, string | null>();
  setInterval(() => {
    let changed = false;
    const next = new Map<string, string | null>();
    for (const key of syncedKeys()) {
      const v = localStorage.getItem(key);
      next.set(key, v);
      if (last.has(key) && last.get(key) !== v) changed = true;
    }
    last = next;
    if (changed) schedulePush();
  }, 1000);

  window.addEventListener("focus", () => void syncNow());
  setInterval(() => void syncNow(), 60_000);
}

export async function signIn(email: string, password: string) {
  if (!supabase) throw new Error("Cloud sync is not configured in this build.");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUp(email: string, password: string) {
  if (!supabase) throw new Error("Cloud sync is not configured in this build.");
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return { needsConfirmation: !data.session };
}

export async function signOut() {
  await supabase?.auth.signOut();
  localStorage.removeItem(META);
}

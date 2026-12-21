import type { Session } from "@supabase/supabase-js";
import { create } from "zustand";
import { supabase } from "./supabase";
import { rehydrate, resetStore, syncedKeys } from "./registry";

/**
 * Cloud sync: each persisted store (one localStorage key) is one row in `user_state`.
 * - Local edits are pushed ~1.5 s after they happen.
 * - Remote changes are pulled on sign-in, when the window regains focus and every 60 s.
 * - If both sides changed the same store since the last sync, the later edit wins.
 * - A device's first sync for an account takes the cloud copy (so demo data never overwrites it).
 * - Local data belongs to the account that last synced it; another account signing in starts clean.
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

/* ---------- bookkeeping kept on this device ---------- */

const META = "grach-sync-meta";
type Meta = {
  owner?: string; // user id the local data belongs to
  synced: Record<string, { value: string; at: number }>; // last value known to be on the server, and its server time
  edited: Record<string, number>; // when this device last changed each store
};
const readMeta = (): Meta => {
  try {
    const m = JSON.parse(localStorage.getItem(META) ?? "{}");
    return { owner: m.owner, synced: m.synced ?? {}, edited: m.edited ?? {} };
  } catch {
    return { synced: {}, edited: {} };
  }
};
const writeMeta = (m: Meta) => localStorage.setItem(META, JSON.stringify(m));

/** JSON with sorted keys, so the same data always compares equal (Postgres jsonb reorders keys). */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v);
}
const canonicalOf = (raw: string | null) => {
  if (raw === null) return null;
  try {
    return canonical(JSON.parse(raw));
  } catch {
    return raw;
  }
};

/** Supabase errors are plain objects, not Error instances. */
export function errorText(e: unknown): string {
  if (e && typeof e === "object") {
    const o = e as { message?: string; code?: string };
    if (o.code === "PGRST205" || o.code === "42P01") return "Cloud table is missing: run supabase/schema.sql in Supabase.";
    if (o.code === "42501") return "No access to the cloud table: run the grant line from supabase/schema.sql.";
    if (o.message) return o.message;
  }
  return String(e);
}

/* ---------- pull / push ---------- */

let pushTimer: ReturnType<typeof setTimeout> | undefined;
let busy = false;

async function claimDevice(userId: string) {
  const meta = readMeta();
  if (meta.owner && meta.owner !== userId) {
    // Data on this device belongs to another account: don't mix it into this one.
    for (const key of syncedKeys()) resetStore(key);
    writeMeta({ owner: userId, synced: {}, edited: {} });
  } else if (!meta.owner) {
    writeMeta({ ...meta, owner: userId });
  }
}

async function pull() {
  const s = useSync.getState().session;
  if (!supabase || !s) return;
  const { data, error } = await supabase.from("user_state").select("key,data,updated_at");
  if (error) throw error;
  const meta = readMeta();
  for (const row of data ?? []) {
    const remote = canonical(row.data);
    const remoteAt = Date.parse(row.updated_at);
    const local = canonicalOf(localStorage.getItem(row.key));
    const known = meta.synced[row.key];

    if (local === remote) {
      meta.synced[row.key] = { value: remote, at: remoteAt };
      continue;
    }
    const localChanged = known !== undefined && local !== null && local !== known.value;
    const remoteChanged = !known || remoteAt > known.at;
    const takeRemote = !known || !localChanged || (remoteChanged && remoteAt > (meta.edited[row.key] ?? 0));
    if (takeRemote) {
      localStorage.setItem(row.key, JSON.stringify(row.data));
      meta.synced[row.key] = { value: remote, at: remoteAt };
      await rehydrate(row.key);
    }
    // else: this device's edit is newer; push() sends it.
  }
  writeMeta(meta);
}

async function push() {
  const s = useSync.getState().session;
  if (!supabase || !s) return;
  const meta = readMeta();
  const rows: { user_id: string; key: string; data: unknown; updated_at: string }[] = [];
  for (const key of syncedKeys()) {
    const raw = localStorage.getItem(key);
    const value = canonicalOf(raw);
    if (raw === null || value === meta.synced[key]?.value) continue;
    try {
      rows.push({ user_id: s.user.id, key, data: JSON.parse(raw), updated_at: new Date().toISOString() });
    } catch {
      /* not JSON: skip */
    }
  }
  if (!rows.length) return;
  const { error } = await supabase.from("user_state").upsert(rows);
  if (error) throw error;
  for (const r of rows) meta.synced[r.key] = { value: canonical(r.data), at: Date.parse(r.updated_at) };
  writeMeta(meta);
}

export async function syncNow() {
  const s = useSync.getState().session;
  if (busy || !s) return;
  busy = true;
  useSync.setState({ status: "syncing", error: null });
  try {
    await claimDevice(s.user.id);
    await pull();
    await push();
    useSync.setState({ status: "synced", lastSync: Date.now() });
  } catch (e) {
    useSync.setState({ status: "error", error: errorText(e) });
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
      .catch((e) => useSync.setState({ status: "error", error: errorText(e) }));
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
    if (session && session.user.id !== was) void syncNow();
  });

  // Detect local edits cheaply: compare each store's localStorage value every second.
  let last = new Map<string, string | null>();
  setInterval(() => {
    const changed: string[] = [];
    const next = new Map<string, string | null>();
    for (const key of syncedKeys()) {
      const v = localStorage.getItem(key);
      next.set(key, v);
      if (last.has(key) && last.get(key) !== v) changed.push(key);
    }
    last = next;
    if (!changed.length) return;
    const meta = readMeta();
    const now = Date.now();
    for (const k of changed) meta.edited[k] = now;
    writeMeta(meta);
    schedulePush();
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

/** Signs out but keeps the data and its owner, so edits made while signed out sync on the next sign-in. */
export async function signOut() {
  await supabase?.auth.signOut();
}

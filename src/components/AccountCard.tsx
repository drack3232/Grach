import { useState, type FormEvent } from "react";
import { Cloud, CloudOff, LogOut, RefreshCw } from "lucide-react";
import { Card } from "./Card";
import { signIn, signOut, signUp, syncNow, useSync } from "../sync/sync";

const STATUS: Record<string, string> = {
  local: "this device only",
  "signed-out": "not signed in",
  syncing: "syncing…",
  synced: "synced",
  error: "sync error",
};

export function AccountCard({ className = "" }: { className?: string }) {
  const { session, status, lastSync, error } = useSync();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === "in") await signIn(email.trim(), password);
      else {
        const { needsConfirmation } = await signUp(email.trim(), password);
        if (needsConfirmation) setMsg("Check your email to confirm the account, then sign in.");
      }
      setPassword("");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Account" icon={status === "local" ? CloudOff : Cloud} meta={STATUS[status]} className={className}>
      {status === "local" ? (
        <p className="text-[13px] text-muted">
          Cloud sync is not set up in this build, so your data stays on this device. Add the Supabase keys to
          <span className="meta"> .env.local</span> and rebuild to enable accounts.
        </p>
      ) : session ? (
        <div className="space-y-3">
          <div>
            <div className="text-[13px] font-semibold">{session.user.email}</div>
            <div className="meta">
              {lastSync ? `last sync ${new Date(lastSync).toLocaleTimeString()}` : "not synced yet"}
            </div>
            {error && <div className="meta mt-1 text-[#f2a0a0]">{error}</div>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="pill-btn flex items-center gap-1.5 px-3 py-1.5" onClick={() => void syncNow()}>
              <RefreshCw size={12} /> Sync now
            </button>
            <button className="pill-btn flex items-center gap-1.5 px-3 py-1.5" onClick={() => void signOut()}>
              <LogOut size={12} /> Sign out
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-2">
          <p className="meta">Sign in to keep your planner in sync on all your devices.</p>
          <input className="input" type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input
            className="input"
            type="password"
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            placeholder="Password (min 6 characters)"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <div className="flex items-center gap-2 pt-1">
            <button type="submit" disabled={busy} className="pill-btn primary px-4 py-1.5">
              {mode === "in" ? "Sign in" : "Create account"}
            </button>
            <button type="button" className="meta underline-offset-2 hover:underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>
              {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
            </button>
          </div>
          {msg && <p className="meta text-text">{msg}</p>}
        </form>
      )}
    </Card>
  );
}

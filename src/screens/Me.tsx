import { useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Check, Download, Info, Minus, Moon, Plus, RotateCcw, Settings as SettingsIcon, Target, TrendingUp, User,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Card } from "../components/Card";
import { dayOf, localIso, useStore, weekStart } from "../state/store";
import { registerPersist } from "../sync/registry";
import { AccountCard } from "../components/AccountCard";

type Me = {
  name: string;
  motto: string;
  joined: number;
  waterGoal: number;
  moveGoal: number;
  mondayStart: boolean;
  hour24: boolean;
  reduceMotion: boolean;
  set: (patch: Partial<Omit<Me, "set">>) => void;
};

const useMe = create<Me>()(
  persist(
    (set) => ({
      name: "You",
      motto: "Plan the year you want.",
      joined: Date.now(),
      waterGoal: 8,
      moveGoal: 30,
      mondayStart: true,
      hour24: true,
      reduceMotion: false,
      set: (patch) => set(patch),
    }),
    { name: "grach-me" },
  ),
);
registerPersist(useMe);

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
};

export function Me() {
  return (
    <main className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
      <Hero />
      <ThisWeek />
      <AccountCard className="lg:col-span-4" />
      <Goals />
      <SettingsCard />
      <About />
    </main>
  );
}

function Hero() {
  const name = useMe((s) => s.name);
  const motto = useMe((s) => s.motto);
  const joined = useMe((s) => s.joined);
  const set = useMe((s) => s.set);
  const day = Math.max(1, Math.floor((Date.now() - joined) / 86_400_000) + 1);

  return (
    <section className="card md:col-span-2 lg:col-span-7">
      <div className="flex items-center gap-5">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="grid size-20 shrink-0 place-items-center rounded-full border border-accent bg-accent/15 shadow-glow"
        >
          <span className="num text-4xl text-accent-soft">{initials(name)}</span>
        </motion.div>
        <div className="min-w-0 flex-1">
          <div className="label mb-1 text-muted">Profile</div>
          <input
            className="input !px-0 !py-1 !text-lg font-bold !border-transparent !bg-transparent focus:!border-transparent"
            value={name}
            placeholder="Your name"
            onChange={(e) => set({ name: e.target.value })}
          />
          <input
            className="input mt-1"
            value={motto}
            placeholder="A short motto"
            maxLength={80}
            onChange={(e) => set({ motto: e.target.value })}
          />
        </div>
        <div className="hidden text-right sm:block">
          <div className="num text-[72px] text-text">
            <span className="text-3xl text-muted">Day </span>
            {day}
          </div>
          <div className="meta mt-1">with Grach</div>
        </div>
      </div>
      <div className="mt-3 sm:hidden">
        <div className="num text-5xl">
          <span className="text-2xl text-muted">Day </span>
          {day}
        </div>
      </div>
    </section>
  );
}

function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className="rounded-2xl border border-line bg-black/20 p-3">
      <div className="num text-5xl">
        {value}
        {unit && <span className="ml-1 text-xl text-muted">{unit}</span>}
      </div>
      <div className="meta mt-2 uppercase tracking-widest">{label}</div>
    </div>
  );
}

function ThisWeek() {
  const days = useStore((s) => s.days);
  const habits = useStore((s) => s.habits);
  const week = useStore((s) => s.week);
  const waterGoal = useStore((s) => s.waterGoal);
  const water = dayOf(days, localIso(new Date())).water;

  const stats = useMemo(() => {
    const mon = weekStart();
    const dates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon);
      d.setDate(d.getDate() + i);
      return localIso(d);
    });
    const logs = dates.map((d) => dayOf(days, d));
    const slept = logs.map((l) => l.sleep).filter((v): v is number => v !== null);
    const avgSleep = slept.length ? slept.reduce((a, b) => a + b, 0) / slept.length : 0;
    const elapsed = Math.max(1, ((new Date().getDay() + 6) % 7) + 1);
    const total = habits.length * elapsed;
    const doneH = logs.reduce((a, l) => a + habits.filter((h) => l.habits[h.id]).length, 0);
    const habitPct = total ? Math.round((doneH / total) * 100) : 0;
    const inWeek = week.filter((b) => b.date !== null && dates.includes(b.date));
    const planned = inWeek.reduce((a, b) => a + b.dur, 0) / 60;
    const tasks = inWeek.filter((b) => b.done).length + logs.reduce((a, l) => a + l.todos.filter((t) => t.done).length, 0);
    return { avgSleep, habitPct, planned, tasks };
  }, [days, habits, week]);

  return (
    <Card title="This week" icon={TrendingUp} meta={`water ${water}/${waterGoal}`} className="md:col-span-2 lg:col-span-5">
      <div className="grid grid-cols-2 gap-3">
        <Stat value={stats.avgSleep.toFixed(1)} unit="h" label="Avg sleep" />
        <Stat value={String(stats.habitPct)} unit="%" label="Habits" />
        <Stat value={stats.planned.toFixed(1)} unit="h" label="Planned" />
        <Stat value={String(stats.tasks)} label="Tasks done" />
      </div>
    </Card>
  );
}

function Stepper({
  label, value, unit, onChange, min, max, step = 1,
}: {
  label: string; value: number; unit: string; onChange: (n: number) => void; min: number; max: number; step?: number;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div className="flex items-center justify-between rounded-2xl border border-line bg-black/20 p-3">
      <div>
        <div className="label text-muted">{label}</div>
        <div className="num mt-2 text-4xl">
          {value}
          <span className="ml-1 text-lg text-muted">{unit}</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button aria-label={`Decrease ${label}`} onClick={() => onChange(clamp(value - step))} className="pill-btn grid size-8 place-items-center">
          <Minus size={14} />
        </button>
        <button aria-label={`Increase ${label}`} onClick={() => onChange(clamp(value + step))} className="pill-btn primary grid size-8 place-items-center">
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

function Goals() {
  // The daily goals Today uses live in the main planner store.
  const waterGoal = useStore((s) => s.waterGoal);
  const moveGoal = useStore((s) => s.moveGoal);
  const set = (p: { waterGoal?: number; moveGoal?: number }) => useStore.setState(p);
  return (
    <Card title="Goals" icon={Target} meta="daily" className="lg:col-span-4">
      <div className="flex flex-col gap-3">
        <Stepper label="Water" unit="cups" value={waterGoal} min={1} max={20} onChange={(n) => set({ waterGoal: n })} />
        <Stepper label="Move" unit="min" value={moveGoal} min={5} max={240} step={5} onChange={(n) => set({ moveGoal: n })} />
      </div>
    </Card>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
        on ? "border-transparent bg-accent shadow-glow" : "border-line-strong bg-white/5"
      }`}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
        className={`absolute top-0.5 size-5 rounded-full ${on ? "right-0.5 bg-ink-950" : "left-0.5 bg-muted"}`}
      />
    </button>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div>
        <div className="text-[13px]">{label}</div>
        {hint && <div className="meta mt-0.5">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

function SettingsCard() {
  const mondayStart = useMe((s) => s.mondayStart);
  const hour24 = useMe((s) => s.hour24);
  const reduceMotion = useMe((s) => s.reduceMotion);
  const set = useMe((s) => s.set);
  const [confirm, setConfirm] = useState(false);

  const grachKeys = () => Object.keys(localStorage).filter((k) => k.startsWith("grach"));

  const exportData = () => {
    const out: Record<string, unknown> = {};
    for (const k of grachKeys()) {
      const raw = localStorage.getItem(k);
      try {
        out[k] = raw === null ? null : JSON.parse(raw);
      } catch {
        out[k] = raw;
      }
    }
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `grach-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const reset = () => {
    grachKeys().forEach((k) => localStorage.removeItem(k));
    location.reload();
  };

  return (
    <Card title="Settings" icon={SettingsIcon} className="lg:col-span-4">
      <div className="divide-y divide-line">
        <Row label="Start week on Monday">
          <Switch label="Start week on Monday" on={mondayStart} onChange={(v) => set({ mondayStart: v })} />
        </Row>
        <Row label="24-hour time">
          <Switch label="24-hour time" on={hour24} onChange={(v) => set({ hour24: v })} />
        </Row>
        <Row label="Reduce motion">
          <Switch label="Reduce motion" on={reduceMotion} onChange={(v) => set({ reduceMotion: v })} />
        </Row>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button onClick={exportData} className="pill-btn flex items-center gap-1.5 px-4 py-2">
          <Download size={13} /> Export data
        </button>
        {!confirm ? (
          <button onClick={() => setConfirm(true)} className="pill-btn flex items-center gap-1.5 px-4 py-2 text-muted">
            <RotateCcw size={13} /> Reset demo data
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="meta">Erase everything?</span>
            <button onClick={reset} className="pill-btn flex items-center gap-1 !border-red-400/50 px-3 py-1.5 text-red-300">
              <Check size={12} /> Yes, reset
            </button>
            <button onClick={() => setConfirm(false)} className="pill-btn px-3 py-1.5 text-muted">
              Cancel
            </button>
          </div>
        )}
      </div>
    </Card>
  );
}

function platformName(ua: string) {
  if (/android/i.test(ua)) return "Android";
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS";
  if (/windows/i.test(ua)) return "Windows";
  if (/mac os|macintosh/i.test(ua)) return "macOS";
  if (/linux|x11/i.test(ua)) return "Linux";
  return "Web";
}

function About() {
  const platform = platformName(typeof navigator === "undefined" ? "" : navigator.userAgent);
  const rows: [string, string, LucideIcon][] = [
    ["App", "Grach", User],
    ["Version", "0.1.0", Info],
    ["Platform", platform, Moon],
  ];
  return (
    <Card title="About" icon={Info} className="md:col-span-2 lg:col-span-12">
      <ul className="divide-y divide-line">
        {rows.map(([k, v, Icon]) => (
          <li key={k} className="flex items-center justify-between py-2.5">
            <span className="flex items-center gap-2 text-muted">
              <Icon size={13} />
              <span className="label">{k}</span>
            </span>
            <span className="text-[13px]">{v}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

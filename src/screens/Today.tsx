import { createContext, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Activity, BookOpen, Brain, ChevronLeft, ChevronRight, Droplet, Flame, HeartPulse, ListTodo, Mic, Minus, Moon, PenLine,
  Plus, Repeat, Sun, X,
} from "lucide-react";
import { Card, CheckCircle } from "../components/Card";
import { dayOf, localIso, useStore, weekStart, type DayLog } from "../state/store";

/* ---------- which day the screen shows ---------- */

const fromIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const shiftIso = (iso: string, n: number) => {
  const d = fromIso(iso);
  d.setDate(d.getDate() + n);
  return localIso(d);
};
const lastDays = (iso: string, n = 7) => Array.from({ length: n }, (_, i) => shiftIso(iso, i - (n - 1)));
const fmtTime = (min: number) => {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};
const fmtDur = (min: number) => (min >= 60 ? `${+(min / 60).toFixed(2)}h` : `${min} min`);

/** Today's date that follows the clock: rolls over at midnight, on wake from sleep and on window focus. */
function useClockDate() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, 30_000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}

type DayCtx = { date: string; today: string; isToday: boolean; now: Date; day: DayLog; go: (iso: string | null) => void };
const Day = createContext<DayCtx>(null as never);
const useDay = () => useContext(Day);

export function Today() {
  const now = useClockDate();
  const today = localIso(now);
  // null = follow the real today (switches automatically after midnight)
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const days = useStore((s) => s.days);
  const ctx: DayCtx = {
    date,
    today,
    isToday: date === today,
    now,
    day: dayOf(days, date),
    go: (iso) => setPicked(iso === today ? null : iso),
  };

  return (
    <Day.Provider value={ctx}>
      <main className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
        <Hero />
        <ClearYourHead />
        <TodaysPlan />
        <Water />
        <Sleep />
        <Move />
        <Habits />
        <Reading />
        <CheckIn />
        <TheList />
        <Streaks />
        <OneLine />
      </main>
    </Day.Provider>
  );
}

/* ---------- Hero: date, day switcher, year progress ring ---------- */

function Hero() {
  const { date, isToday, now, go, today } = useDay();
  const d = fromIso(date);
  const year = d.getFullYear();
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  const at = isToday ? now.getTime() : d.getTime() + 12 * 3600_000;
  const yearPct = (at - start) / (end - start);
  const monthPct = d.getDate() / new Date(year, d.getMonth() + 1, 0).getDate();
  const daysLeft = Math.ceil((end - at) / 86_400_000);
  const diff = Math.round((d.getTime() - fromIso(today).getTime()) / 86_400_000);
  const hour = now.getHours();
  const greet = isToday
    ? hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
    : diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday" : d.toLocaleString("en", { weekday: "long" });
  const month = d.toLocaleString("en", { month: "short" }).toUpperCase();
  const week = useStore((s) => s.week);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const next = week
    .filter((b) => b.date === date && !b.done && (!isToday || b.start + b.dur > nowMin))
    .sort((a, b) => a.start - b.start)[0];

  return (
    <section className="card xl:col-span-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="num text-[72px] text-text">
            {month} {d.getDate()}
          </div>
          <p className="mt-1 text-sm font-semibold">{greet}.</p>
          {next && (
            <p className="meta mt-1">
              {isToday ? "Next up" : "First"}: {next.title} at {fmtTime(next.start)}
            </p>
          )}
          <p className="meta mt-0.5">
            {daysLeft} days to {year + 1}
          </p>
        </div>
        <Ring pct={yearPct} label={isToday ? "today" : "of year"} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="pill-btn grid size-8 place-items-center" aria-label="Previous day" onClick={() => go(shiftIso(date, -1))}>
          <ChevronLeft size={14} />
        </button>
        <button className="pill-btn grid size-8 place-items-center" aria-label="Next day" onClick={() => go(shiftIso(date, 1))}>
          <ChevronRight size={14} />
        </button>
        <button
          className={`pill-btn px-3 py-1.5 ${isToday ? "opacity-40" : "primary"}`}
          disabled={isToday}
          onClick={() => go(null)}
        >
          Today
        </button>
        <input
          type="date"
          aria-label="Pick a day"
          className="input ml-auto w-auto py-1.5 font-mono text-[12px] [color-scheme:dark]"
          value={date}
          onChange={(e) => e.target.value && go(e.target.value)}
        />
      </div>
      <div className="mt-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
          <div className="h-full rounded-full bg-accent shadow-glow" style={{ width: `${monthPct * 100}%` }} />
        </div>
        <div className="meta mt-2 text-right">
          {d.toLocaleString("en", { month: "long" })} {year}
        </div>
      </div>
    </section>
  );
}

function Ring({ pct, label, size = 92, children }: { pct: number; label?: string; size?: number; children?: ReactNode }) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgb(255 255 255 / 0.08)" strokeWidth={5} fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="var(--color-accent)"
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(1, Math.max(0, pct))) }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          style={{ filter: "drop-shadow(0 0 6px rgb(123 134 240 / 0.7))" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        {children ?? (
          <div>
            <div className="num text-3xl">
              {Math.round(Math.min(1, Math.max(0, pct)) * 100)}
              <span className="text-base text-muted">%</span>
            </div>
            {label && <div className="meta -mt-0.5">{label}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Clear your head (brain dump) ---------- */

function ClearYourHead() {
  const { date, isToday } = useDay();
  const { brainDump, dump, removeDump, addPlan } = useStore();
  const [text, setText] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) dump(text.trim());
    setText("");
  };
  const sortAll = () => {
    brainDump.forEach((t) => addPlan(date, t));
    useStore.setState({ brainDump: [] });
  };
  return (
    <Card title="Clear your head" icon={Brain} meta="tap a thought to plan it" className="xl:col-span-7">
      <form onSubmit={submit}>
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type it like you would say it: dentist 4pm"
        />
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="grid size-8 place-items-center rounded-full border border-line text-muted">
          <Mic size={14} />
        </span>
        {brainDump.map((t, i) => (
          <motion.button
            key={t + i}
            layout
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            onClick={() => {
              addPlan(date, t);
              removeDump(i);
            }}
            title={isToday ? "Move to today's plan" : `Move to the plan for ${date}`}
            className="rounded-full border border-line bg-white/4 px-3 py-1.5 text-[12px] hover:border-accent/50"
          >
            {t}
          </motion.button>
        ))}
        {brainDump.length > 0 && (
          <button className="pill-btn primary ml-auto px-3 py-1.5" onClick={sortAll}>
            Sort it
          </button>
        )}
      </div>
    </Card>
  );
}

/* ---------- The day's plan: timed blocks (shared with Week) + anytime todos ---------- */

function TodaysPlan() {
  const { date, isToday, day } = useDay();
  const week = useStore((s) => s.week);
  const { toggleBlock, removeBlock, addPlan, toggleTodo, removeTodo } = useStore();
  const [text, setText] = useState("");
  const blocks = useMemo(() => week.filter((b) => b.date === date).sort((a, b) => a.start - b.start), [week, date]);
  const total = blocks.length + day.todos.length;
  const done = blocks.filter((b) => b.done).length + day.todos.filter((t) => t.done).length;
  const parts = [
    ["morning", blocks.filter((b) => b.start < 12 * 60)],
    ["afternoon", blocks.filter((b) => b.start >= 12 * 60 && b.start < 17 * 60)],
    ["evening", blocks.filter((b) => b.start >= 17 * 60)],
  ] as const;

  return (
    <Card
      title={isToday ? "Today's plan" : "Plan for the day"}
      icon={Sun}
      meta={`${done} of ${total}`}
      className="md:row-span-2 xl:col-span-4"
    >
      <div className="flex flex-1 flex-col gap-4">
        {total === 0 && (
          <p className="meta py-6 text-center">Nothing planned yet. Add something below, e.g. "gym 7am 1h".</p>
        )}
        {parts.map(([part, items]) =>
          items.length ? (
            <div key={part}>
              <div className="label mb-2 text-[9px] text-faint">{part}</div>
              <ul className="space-y-3">
                {items.map((b) => (
                  <li key={b.id} className="group flex items-center gap-3">
                    <span className="meta w-14 shrink-0 text-right">{fmtTime(b.start)}</span>
                    <span className={`size-2 rounded-full ${b.done ? "bg-accent" : "border border-line-strong"}`} />
                    <div className={`min-w-0 flex-1 ${b.done ? "opacity-40 line-through" : ""}`}>
                      <div className="truncate text-[13px] font-semibold">{b.title}</div>
                      <div className="meta">{fmtDur(b.dur)}</div>
                    </div>
                    <RemoveBtn onClick={() => removeBlock(b.id)} />
                    <CheckCircle done={b.done} onClick={() => toggleBlock(b.id)} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null,
        )}
        {day.todos.length > 0 && (
          <div>
            <div className="label mb-2 text-[9px] text-faint">anytime</div>
            <ul className="space-y-3">
              {day.todos.map((t) => (
                <li key={t.id} className="group flex items-center gap-3">
                  <span className="w-14 shrink-0" />
                  <span className={`size-2 rounded-full ${t.done ? "bg-accent" : "border border-line-strong"}`} />
                  <div className={`min-w-0 flex-1 truncate text-[13px] font-semibold ${t.done ? "opacity-40 line-through" : ""}`}>
                    {t.title}
                  </div>
                  <RemoveBtn onClick={() => removeTodo(date, t.id)} />
                  <CheckCircle done={t.done} onClick={() => toggleTodo(date, t.id)} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) addPlan(date, text.trim());
          setText("");
        }}
      >
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={isToday ? "Add to today: lunch with Sam 1pm 1h" : "Add to this day: gym 7am 1h"}
        />
      </form>
    </Card>
  );
}

function RemoveBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label="Remove"
      className="text-faint opacity-60 transition-opacity hover:text-text sm:opacity-0 sm:group-hover:opacity-100"
    >
      <X size={13} />
    </button>
  );
}

/* ---------- Water ---------- */

function Water() {
  const { date, day } = useDay();
  const { waterGoal, setWater } = useStore();
  const water = day.water;
  return (
    <Card title="Water" icon={Droplet} className="xl:col-span-2">
      <div className="flex items-end gap-3">
        <div className="relative h-24 w-14 overflow-hidden rounded-b-xl rounded-t-sm border border-line-strong bg-white/3">
          <motion.div
            className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-accent-soft to-white/80"
            animate={{ height: `${(water / waterGoal) * 100}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
          />
        </div>
        <div>
          <div className="num text-5xl">
            {water}
            <span className="text-xl text-muted">/{waterGoal}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {Array.from({ length: waterGoal }, (_, i) => (
              <span key={i} className={`size-1.5 rounded-full ${i < water ? "bg-accent" : "bg-white/10"}`} />
            ))}
          </div>
        </div>
      </div>
      <Stepper onMinus={() => setWater(date, water - 1)} onPlus={() => setWater(date, water + 1)} />
    </Card>
  );
}

function Stepper({ onMinus, onPlus }: { onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="mt-3 flex gap-2">
      <button className="pill-btn grid size-7 place-items-center" onClick={onMinus} aria-label="Less">
        <Minus size={13} />
      </button>
      <button className="pill-btn primary grid size-7 place-items-center" onClick={onPlus} aria-label="More">
        <Plus size={13} />
      </button>
    </div>
  );
}

/* ---------- Sleep: last 7 nights ending on the shown day ---------- */

function Sleep() {
  const { date, day } = useDay();
  const days = useStore((s) => s.days);
  const setSleep = useStore((s) => s.setSleep);
  const range = lastDays(date);
  const values = range.map((d) => dayOf(days, d).sleep);
  const known = values.filter((v): v is number => v !== null);
  const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
  const cur = day.sleep;
  return (
    <Card title="Sleep" icon={Moon} meta={known.length ? `7 night avg ${avg.toFixed(1)}h` : "log last night"} className="xl:col-span-3">
      <div className="flex items-start justify-between">
        <div className="num text-5xl">
          {cur === null ? <span className="text-muted">—</span> : <>{cur}<span className="text-xl text-muted">h</span></>}
        </div>
        <div className="flex gap-2">
          <button className="pill-btn grid size-7 place-items-center" onClick={() => setSleep(date, (cur ?? 7) - 0.5)} aria-label="Less sleep">
            <Minus size={13} />
          </button>
          <button className="pill-btn primary grid size-7 place-items-center" onClick={() => setSleep(date, (cur ?? 6.5) + 0.5)} aria-label="More sleep">
            <Plus size={13} />
          </button>
        </div>
      </div>
      <div className="mt-4 flex h-14 items-end justify-between gap-1.5">
        {range.map((d, i) => {
          const h = values[i];
          const last = i === range.length - 1;
          return (
            <div key={d} className="flex flex-1 flex-col items-center gap-1">
              <motion.div
                className={`w-full rounded-md ${last ? "bg-accent shadow-glow" : h === null ? "bg-white/5" : "bg-white/12"}`}
                animate={{ height: `${Math.max(6, ((h ?? 0) / 10) * 44)}px` }}
              />
              <span className="meta text-[9px]">{fromIso(d).toLocaleString("en", { weekday: "narrow" })}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ---------- Move ---------- */

function Move() {
  const { date, day } = useDay();
  const { moveGoal, addMove } = useStore();
  return (
    <Card title="Move" icon={Activity} meta={`goal ${moveGoal} min`} className="xl:col-span-3">
      <div className="flex items-center gap-4">
        <Ring pct={day.move / moveGoal} size={84}>
          <div>
            <div className="num text-3xl">{day.move}</div>
            <div className="meta -mt-0.5">min</div>
          </div>
        </Ring>
        <div className="grid flex-1 grid-cols-2 gap-2">
          <button className="pill-btn primary col-span-2 py-2" onClick={() => addMove(date, 10)}>+ 10</button>
          <button className="pill-btn col-span-2 py-1.5" onClick={() => addMove(date, 5)}>+ 5</button>
          <button className="pill-btn py-1" onClick={() => addMove(date, -10)}>-10</button>
          <button className="pill-btn py-1" onClick={() => addMove(date, -5)}>-5</button>
        </div>
      </div>
    </Card>
  );
}

/* ---------- Habits: checked per day, dots = last 7 days ---------- */

function Habits() {
  const { date, day, isToday } = useDay();
  const days = useStore((s) => s.days);
  const { habits, toggleHabit } = useStore();
  const range = lastDays(date);
  const done = habits.filter((h) => day.habits[h.id]).length;
  return (
    <Card title="Habits" icon={Repeat} meta={`${done}/${habits.length} ${isToday ? "today" : "that day"}`} className="xl:col-span-3">
      <ul className="space-y-3">
        {habits.map((h) => (
          <li key={h.id} className="flex items-center gap-3">
            <CheckCircle done={!!day.habits[h.id]} onClick={() => toggleHabit(date, h.id)} />
            <span className="flex-1 truncate text-[13px] font-semibold">{h.title}</span>
            <span className="flex gap-1">
              {range.map((d, i) => {
                const v = dayOf(days, d).habits[h.id];
                return (
                  <span
                    key={d}
                    className={`size-1.5 rounded-full ${v ? "bg-accent" : i === range.length - 1 ? "bg-white/30" : "bg-white/10"}`}
                  />
                );
              })}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- Reading ---------- */

function Reading() {
  const { date, day, isToday } = useDay();
  const days = useStore((s) => s.days);
  const { reading, addPages } = useStore();
  const mon = weekStart(fromIso(date));
  const weekPages = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon);
    d.setDate(d.getDate() + i);
    return dayOf(days, localIso(d)).pages;
  }).reduce((a, b) => a + b, 0);
  const left = Math.max(0, reading.goal - day.pages);
  return (
    <Card title="Reading" icon={BookOpen} meta={isToday ? "today" : "that day"} className="xl:col-span-2">
      <p className="text-[13px]">{reading.book}</p>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="num text-5xl">{day.pages}</span>
        <span className="num text-xl text-muted">/ {reading.goal} pages</span>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/8">
        <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (day.pages / reading.goal) * 100)}%` }} />
      </div>
      <p className="meta mt-2">
        {left} to go · {weekPages} this week
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <button className="pill-btn px-2 py-1" onClick={() => addPages(date, -5)}>-5</button>
        <button className="pill-btn px-2 py-1" onClick={() => addPages(date, -1)}>-1</button>
        <button className="pill-btn primary px-2 py-1" onClick={() => addPages(date, 1)}>+1</button>
        <button className="pill-btn primary px-2 py-1" onClick={() => addPages(date, 5)}>+5</button>
      </div>
    </Card>
  );
}

/* ---------- Check-in ---------- */

const MOODS = ["Rough", "Low", "Okay", "Good", "Great"];
const ENERGY = ["Empty", "Low", "Steady", "High", "Full"];

function CheckIn() {
  const { date, day } = useDay();
  const { setMood, setEnergy } = useStore();
  return (
    <Card title="Check-in" icon={HeartPulse} className="xl:col-span-3">
      <Scale title="Mood" options={MOODS} value={day.mood} onPick={(n) => setMood(date, n)} />
      <div className="h-3" />
      <Scale title="Energy" options={ENERGY} value={day.energy} onPick={(n) => setEnergy(date, n)} />
    </Card>
  );
}

function Scale({ title, options, value, onPick }: { title: string; options: string[]; value: number | null; onPick: (n: number) => void }) {
  return (
    <div>
      <div className="mb-2 text-[12px] text-muted">{title}</div>
      <div className="grid grid-cols-5 gap-1.5">
        {options.map((o, i) => {
          const active = value === i;
          return (
            <button
              key={o}
              onClick={() => onPick(i)}
              className={`flex flex-col items-center gap-1 rounded-xl border py-2 transition-colors ${
                active ? "border-accent bg-accent/20 shadow-glow" : "border-line bg-white/3 hover:border-line-strong"
              }`}
            >
              <span className="flex h-3 items-end gap-[2px]">
                {[0, 1, 2, 3, 4].map((b) => (
                  <span key={b} className={`w-[2px] rounded-full ${b <= i ? "bg-text" : "bg-white/15"}`} style={{ height: 3 + b * 2 }} />
                ))}
              </span>
              <span className="text-[9px] text-muted">{o}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- The list (no date) ---------- */

function TheList() {
  const { list, addListItem, toggleListItem } = useStore();
  const [text, setText] = useState("");
  const open = list.filter((l) => !l.done).length;
  return (
    <Card title="The list" icon={ListTodo} meta={`${open} open`} className="xl:col-span-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) addListItem(text.trim());
          setText("");
        }}
      >
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a thing with no time on it" />
      </form>
      <ul className="mt-3 space-y-2.5">
        {list.map((l) => (
          <li key={l.id} className="flex items-center gap-3">
            <CheckCircle done={l.done} onClick={() => toggleListItem(l.id)} />
            <span className={`text-[13px] ${l.done ? "text-faint line-through" : ""}`}>{l.title}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- Streaks ---------- */

function Streaks() {
  const streaks = useStore((s) => s.streaks);
  return (
    <Card title="Streaks" icon={Flame} className="xl:col-span-4">
      <ul className="space-y-4">
        {streaks.map((s) => (
          <li key={s.id} className="flex items-center gap-3">
            <div className="w-10 text-center">
              <div className="num text-4xl">{s.days}</div>
              <div className="meta -mt-1 text-[9px]">days</div>
            </div>
            <div className="flex-1">
              <div className="text-[13px] font-semibold">{s.title}</div>
              <div className="meta">
                {s.goal - s.days} to go to {s.goal}
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/8">
                <div className="h-full rounded-full bg-accent" style={{ width: `${(s.days / s.goal) * 100}%` }} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- One line a day ---------- */

function OneLine() {
  const { date, day, isToday } = useDay();
  const days = useStore((s) => s.days);
  const writeLine = useStore((s) => s.writeLine);
  const [text, setText] = useState(day.line);
  useEffect(() => setText(day.line), [date, day.line]);
  const earlier = Object.entries(days)
    .filter(([d, l]) => d < date && l.line)
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, 3);
  return (
    <Card title="One line a day" icon={PenLine} meta={day.line ? "saved" : undefined} className="xl:col-span-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          writeLine(date, text.trim());
        }}
      >
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text.trim() !== day.line && writeLine(date, text.trim())}
          placeholder={isToday ? "What is worth remembering about today?" : "What was worth remembering that day?"}
        />
      </form>
      <ul className="mt-3 space-y-2">
        {earlier.map(([d, l]) => (
          <li key={d} className="text-[12px] text-muted">
            <span className="meta mr-2">{d.slice(5)}</span>
            {l.line}
          </li>
        ))}
      </ul>
    </Card>
  );
}

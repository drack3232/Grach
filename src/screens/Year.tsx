import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, Compass, Plus, Target, Trash2 } from "lucide-react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Card, CheckCircle } from "../components/Card";
import { useSettings } from "../state/settings";
import { registerPersist } from "../sync/registry";

/* ---------- store ---------- */

const AXES = ["Body", "Mind", "Work", "Money", "Love", "Family", "Fun", "Growth"] as const;
type Goal = { id: string; text: string; done: boolean };
type YearData = { goals: Goal[]; wheel: number[] };

const DEFAULT_2027: YearData = {
  wheel: [6, 5, 7, 4, 6, 7, 5, 6],
  goals: [
    { id: "g1", text: "Get fit and run a 10k", done: false },
    { id: "g2", text: "Launch the business", done: false },
    { id: "g3", text: "Save 3 months of expenses", done: false },
  ],
};
const DEFAULT_OTHER: YearData = { wheel: AXES.map(() => 5), goals: [] };
const defaultFor = (year: number): YearData => (year === 2027 ? DEFAULT_2027 : DEFAULT_OTHER);

type YearState = {
  byYear: Record<string, YearData>;
  marks: Record<string, 1 | 2>;
  setWheel: (year: number, i: number, v: number) => void;
  cycleMark: (key: string) => void;
  addGoal: (year: number, text: string) => void;
  toggleGoal: (year: number, id: string) => void;
  removeGoal: (year: number, id: string) => void;
};

const patchYear = (s: YearState, year: number, fn: (d: YearData) => YearData) => {
  const k = String(year);
  return { byYear: { ...s.byYear, [k]: fn(s.byYear[k] ?? defaultFor(year)) } };
};

const useYear = create<YearState>()(
  persist(
    (set) => ({
      byYear: {},
      marks: {},
      setWheel: (year, i, v) =>
        set((s) => patchYear(s, year, (d) => ({ ...d, wheel: d.wheel.map((x, j) => (j === i ? v : x)) }))),
      cycleMark: (key) =>
        set((s) => {
          const marks = { ...s.marks };
          const cur = marks[key] ?? 0;
          if (cur === 2) delete marks[key];
          else marks[key] = (cur + 1) as 1 | 2;
          return { marks };
        }),
      addGoal: (year, text) =>
        set((s) =>
          patchYear(s, year, (d) => ({
            ...d,
            goals: [...d.goals, { id: Math.random().toString(36).slice(2, 9), text, done: false }],
          })),
        ),
      toggleGoal: (year, id) =>
        set((s) => patchYear(s, year, (d) => ({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, done: !g.done } : g)) }))),
      removeGoal: (year, id) =>
        set((s) => patchYear(s, year, (d) => ({ ...d, goals: d.goals.filter((g) => g.id !== id) }))),
    }),
    {
      name: "grach-year",
      version: 1,
      // v0 stored flat `goals`/`wheel` (implicitly 2027); move them under byYear["2027"].
      migrate: (persisted, version) => {
        const old = (persisted ?? {}) as {
          goals?: Goal[];
          wheel?: number[];
          marks?: Record<string, 1 | 2>;
          byYear?: Record<string, YearData>;
        };
        if (version >= 1) return old as unknown as YearState;
        return {
          marks: old.marks ?? {},
          byYear: {
            ...(old.byYear ?? {}),
            "2027": { goals: old.goals ?? DEFAULT_2027.goals, wheel: old.wheel ?? DEFAULT_2027.wheel },
          },
        } as unknown as YearState;
      },
    },
  ),
);
registerPersist(useYear);

/* ---------- screen ---------- */

export function Year() {
  return (
    <main className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Hero />
      <GoalsCard />
      <LifeWheel />
      <YearInDays />
    </main>
  );
}

const DAY_MS = 86_400_000;
const keyOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y: number) => (isLeap(y) ? 366 : 365);

function Hero() {
  const year = useSettings((s) => s.year);
  const setYear = useSettings((s) => s.setYear);
  const now = new Date();
  const curYear = now.getFullYear();
  const start = new Date(year, 0, 1);
  const total = daysIn(year);
  const before = now < start;
  const after = year < curYear;
  const daysTo = Math.ceil((start.getTime() - now.getTime()) / DAY_MS);
  const dayNo = Math.min(total, Math.floor((now.getTime() - start.getTime()) / DAY_MS) + 1);
  const pct = before ? Math.max(0, Math.min(1, 1 - daysTo / daysIn(year - 1))) : after ? 1 : dayNo / total;
  const dirRef = useRef(1);
  const go = (y: number) => {
    dirRef.current = y >= year ? 1 : -1;
    setYear(y);
  };
  const quick = year === curYear ? { label: "Next year", y: curYear + 1 } : { label: "This year", y: curYear };

  return (
    <section className="card lg:col-span-7">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="relative h-[80px] min-w-[220px] overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false} custom={dirRef.current}>
            <motion.div
              key={year}
              custom={dirRef.current}
              initial={{ y: dirRef.current * 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: dirRef.current * -40, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="num text-[72px] leading-[80px] text-text"
            >
              {year}
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex items-center gap-2">
          <button className="pill-btn grid size-9 place-items-center" aria-label="Previous year" onClick={() => go(year - 1)}>
            <ChevronLeft size={16} />
          </button>
          <button className="pill-btn grid size-9 place-items-center" aria-label="Next year" onClick={() => go(year + 1)}>
            <ChevronRight size={16} />
          </button>
          <button className="pill-btn px-3 py-1.5 text-[12px]" onClick={() => go(quick.y)}>
            {quick.label}
          </button>
        </div>
      </div>
      <p className="mt-1 text-sm font-semibold">
        {before ? `${daysTo} day${daysTo === 1 ? "" : "s"} to go` : after ? "Year complete" : `Day ${dayNo} of ${total}`}
      </p>
      <p className="meta mt-1">
        {before ? "Countdown to January 1st" : after ? "On to the next one" : `${total - dayNo} days left`}
      </p>
      <div className="mt-5">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
          <motion.div
            className="h-full rounded-full bg-accent shadow-glow"
            initial={{ width: 0 }}
            animate={{ width: `${pct * 100}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          />
        </div>
        <div className="meta mt-2 text-right">{before ? "runway" : "year progress"} {Math.round(pct * 100)}%</div>
      </div>
    </section>
  );
}

/* ---------- Goals ---------- */

function GoalsCard() {
  const year = useSettings((s) => s.year);
  const data = useYear((s) => s.byYear[String(year)]) ?? defaultFor(year);
  const goals = data.goals;
  const addGoalFn = useYear((s) => s.addGoal);
  const toggleGoalFn = useYear((s) => s.toggleGoal);
  const removeGoalFn = useYear((s) => s.removeGoal);
  const addGoal = (t: string) => addGoalFn(year, t);
  const toggleGoal = (id: string) => toggleGoalFn(year, id);
  const removeGoal = (id: string) => removeGoalFn(year, id);
  const [text, setText] = useState("");
  const done = goals.filter((g) => g.done).length;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) addGoal(text.trim());
    setText("");
  };
  return (
    <Card title={`Goals for ${year}`} icon={Target} meta={`${done}/${goals.length}`} className="lg:col-span-5">
      <ul className="space-y-1">
        {goals.map((g) => (
          <li key={g.id} className="group flex items-center gap-3 rounded-xl px-1 py-1.5">
            <CheckCircle done={g.done} onClick={() => toggleGoal(g.id)} />
            <span className={`flex-1 text-[13px] ${g.done ? "text-faint line-through" : ""}`}>{g.text}</span>
            <button aria-label="Delete goal" onClick={() => removeGoal(g.id)} className="text-faint opacity-60 hover:text-text sm:opacity-0 sm:group-hover:opacity-100">
              <Trash2 size={13} />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a goal..." />
        <button type="submit" className="pill-btn primary grid size-[42px] shrink-0 place-items-center" aria-label="Add goal">
          <Plus size={16} />
        </button>
      </form>
    </Card>
  );
}

/* ---------- Life wheel ---------- */

const C = 160;
const R = 108;
const pt = (i: number, v: number): [number, number] => {
  const a = -Math.PI / 2 + (i / AXES.length) * Math.PI * 2;
  const r = (v / 10) * R;
  return [C + Math.cos(a) * r, C + Math.sin(a) * r];
};
const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).join(",")).join(" ");

function LifeWheel() {
  const year = useSettings((s) => s.year);
  const wheel = (useYear((s) => s.byYear[String(year)]) ?? defaultFor(year)).wheel;
  const setWheelFn = useYear((s) => s.setWheel);
  const setWheel = (i: number, v: number) => setWheelFn(year, i, v);
  const avg = wheel.reduce((a, b) => a + b, 0) / wheel.length;
  return (
    <Card title="Life wheel" icon={Compass} meta="0 to 10" className="lg:col-span-12">
      <style>{`
        .yr-range{-webkit-appearance:none;appearance:none;width:100%;height:20px;background:transparent;cursor:pointer}
        .yr-range::-webkit-slider-runnable-track{height:4px;border-radius:999px;background:rgb(255 255 255 / 0.1)}
        .yr-range::-moz-range-track{height:4px;border-radius:999px;background:rgb(255 255 255 / 0.1)}
        .yr-range::-webkit-slider-thumb{-webkit-appearance:none;margin-top:-5px;width:14px;height:14px;border-radius:50%;background:#7b86f0;box-shadow:0 0 12px rgb(123 134 240 / 0.8);border:0}
        .yr-range::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#7b86f0;box-shadow:0 0 12px rgb(123 134 240 / 0.8);border:0}
      `}</style>
      <div className="flex flex-col items-center gap-6 md:flex-row md:items-center">
        <div className="relative w-full max-w-[340px] shrink-0">
          <svg viewBox="0 0 320 320" className="w-full">
            {[2, 4, 6, 8, 10].map((r) => (
              <polygon key={r} points={poly(AXES.map(() => r))} fill="none" stroke="rgb(255 255 255 / 0.08)" />
            ))}
            {AXES.map((_, i) => {
              const [x, y] = pt(i, 10);
              return <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="rgb(255 255 255 / 0.08)" />;
            })}
            <motion.polygon
              initial={false}
              animate={{ points: poly(wheel) }}
              transition={{ type: "spring", stiffness: 160, damping: 20 }}
              fill="rgb(123 134 240 / 0.28)"
              stroke="#7b86f0"
              strokeWidth={2}
              strokeLinejoin="round"
              style={{ filter: "drop-shadow(0 0 8px rgb(123 134 240 / 0.7))" }}
            />
            {wheel.map((v, i) => {
              const [x, y] = pt(i, v);
              return (
                <motion.circle key={i} initial={false} animate={{ cx: x, cy: y }} transition={{ type: "spring", stiffness: 160, damping: 20 }} r={3.5} fill="#f2e2a0" />
              );
            })}
            {AXES.map((name, i) => {
              const [x, y] = pt(i, 11.9);
              return (
                <text key={name} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="#8d8c9c" style={{ fontFamily: "var(--font-mono)", letterSpacing: "0.1em", textTransform: "uppercase" }}>
                  {name}
                </text>
              );
            })}
          </svg>
        </div>
        <div className="w-full flex-1">
          <div className="mb-4 flex items-baseline gap-2">
            <div className="num text-[56px] text-text">{avg.toFixed(1)}</div>
            <span className="meta">average balance</span>
          </div>
          <div className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
            {AXES.map((name, i) => (
              <label key={name} className="block">
                <div className="flex items-center justify-between">
                  <span className="label text-muted">{name}</span>
                  <span className="num text-xl">{wheel[i]}</span>
                </div>
                <input
                  className="yr-range"
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={wheel[i]}
                  onChange={(e) => setWheel(i, Number(e.target.value))}
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ---------- Year in days ---------- */

const MIN_CELL = 9;
const MAX_CELL = 22;
const GAP = 3;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function YearInDays() {
  const year = useSettings((s) => s.year);
  const marks = useYear((s) => s.marks);
  const cycleMark = useYear((s) => s.cycleMark);
  const todayKey = keyOf(new Date());
  const total = daysIn(year);
  const offset = (new Date(year, 0, 1).getDay() + 6) % 7;
  const cols = Math.ceil((total + offset) / 7);

  // Stretch the grid to the card width; below MIN_CELL it scrolls sideways.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [CELL, setCell] = useState(14);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () =>
      setCell(Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor((el.clientWidth - (cols - 1) * GAP) / cols))));
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [cols]);
  const STEP = CELL + GAP;

  const days = useMemo(
    () =>
      Array.from({ length: total }, (_, d) => {
        const date = new Date(year, 0, 1 + d);
        return {
          key: keyOf(date),
          date,
          col: Math.floor((d + offset) / 7),
          row: (date.getDay() + 6) % 7,
        };
      }),
    [offset, year, total],
  );
  const monthCols = useMemo(() => days.filter((d) => d.date.getDate() === 1).map((d) => ({ m: d.date.getMonth(), col: d.col })), [days]);
  const nowT = Date.now();
  const marked = useMemo(() => Object.keys(marks).filter((k) => k.startsWith(`${year}-`)).length, [marks, year]);

  return (
    <Card title="Year in days" icon={CalendarDays} meta={`${marked} marked`} className="lg:col-span-12">
      <div ref={wrapRef} className="overflow-x-auto pb-2">
        <div className="relative" style={{ width: cols * STEP - GAP, minWidth: cols * STEP - GAP }}>
          <div className="relative mb-2 h-3">
            {monthCols.map(({ m, col }) => (
              <span key={m} className="meta absolute" style={{ left: col * STEP }}>
                {MONTHS[m]}
              </span>
            ))}
          </div>
          <div
            className="grid"
            style={{ gridTemplateColumns: `repeat(${cols}, ${CELL}px)`, gridTemplateRows: `repeat(7, ${CELL}px)`, gap: GAP }}
          >
            {days.map(({ key, date, col, row }) => {
              const mark = marks[key] ?? 0;
              const isToday = key === todayKey;
              const past = date.getTime() < nowT && !isToday;
              const bg = isToday
                ? "#f2e2a0"
                : mark === 2
                  ? "#a7b0ff"
                  : mark === 1
                    ? "#7b86f0"
                    : past
                      ? "rgb(255 255 255 / 0.14)"
                      : "rgb(255 255 255 / 0.05)";
              const glow = isToday
                ? "0 0 10px rgb(242 226 160 / 0.8)"
                : mark === 2
                  ? "0 0 10px rgb(167 176 255 / 0.9)"
                  : mark === 1
                    ? "0 0 8px rgb(123 134 240 / 0.6)"
                    : undefined;
              return (
                <button
                  key={key}
                  title={`${date.toDateString()}${mark ? (mark === 2 ? " (great)" : " (good)") : ""}`}
                  aria-label={date.toDateString()}
                  onClick={() => cycleMark(key)}
                  className="rounded-[4px] border border-white/5 transition-transform hover:scale-125"
                  style={{ gridColumn: col + 1, gridRow: row + 1, background: bg, boxShadow: glow }}
                />
              );
            })}
          </div>
        </div>
      </div>
      <div className="meta mt-2 flex flex-wrap items-center gap-4">
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-white/14" /> past</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-accent" /> good</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-accent-soft" /> great</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-cream" /> today</span>
        <span>tap a day to cycle</span>
      </div>
    </Card>
  );
}

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { registerPersist } from "../sync/registry";

export type ListItem = { id: string; title: string; done: boolean };
export type Streak = { id: string; title: string; days: number; goal: number };
/** A block on the Week calendar. `date` null = unscheduled (inbox). `start`/`dur` in minutes. */
export type WeekBlock = {
  id: string;
  title: string;
  date: string | null;
  start: number;
  dur: number;
  tone: "accent" | "cream" | "muted";
  done: boolean;
};

const uid = () => Math.random().toString(36).slice(2, 10);

/** Local ISO date (YYYY-MM-DD), not UTC. */
export const localIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Monday of the week containing `d`, shifted by `offset` weeks. */
export const weekStart = (d = new Date(), offset = 0) => {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7) + offset * 7);
  return m;
};

const seedWeek = (): WeekBlock[] => {
  const mon = weekStart();
  const day = (i: number) => {
    const d = new Date(mon);
    d.setDate(d.getDate() + i);
    return localIso(d);
  };
  const b = (title: string, i: number, h: number, dur: number, tone: WeekBlock["tone"] = "accent"): WeekBlock => ({
    id: uid(), title, date: day(i), start: h * 60, dur, tone, done: false,
  });
  return [
    b("Gym", 0, 7, 60), b("Gym", 2, 7, 60), b("Gym", 4, 7, 60),
    b("Deep work", 0, 9.5, 120, "cream"), b("Deep work", 1, 9.5, 120, "cream"), b("Deep work", 3, 9.5, 120, "cream"),
    b("Team sync", 1, 13, 45, "muted"), b("Dentist", 1, 16, 60, "muted"),
    b("Walk", 2, 18, 30), b("Dinner with friends", 4, 19.5, 120, "cream"),
    b("Long run", 5, 8, 90), b("Plan next week", 6, 18, 30, "muted"),
    { id: uid(), title: "Call mom", date: null, start: 0, dur: 30, tone: "muted", done: false },
    { id: uid(), title: "Buy flowers", date: null, start: 0, dur: 30, tone: "cream", done: false },
  ];
};

/** Everything that belongs to one calendar day. */
export type DayLog = {
  water: number;
  sleep: number | null; // hours slept the night before
  move: number; // minutes
  pages: number;
  mood: number | null;
  energy: number | null;
  habits: Record<string, boolean>; // habit id -> done
  todos: { id: string; title: string; done: boolean }[]; // plan items with no time
  line: string; // one line a day
};

export const emptyDay = (): DayLog => ({
  water: 0, sleep: null, move: 0, pages: 0, mood: null, energy: null, habits: {}, todos: [], line: "",
});

export type Habit = { id: string; title: string };

type State = {
  days: Record<string, DayLog>; // key: local ISO date
  waterGoal: number;
  moveGoal: number;
  reading: { book: string; goal: number };
  brainDump: string[];
  habits: Habit[];
  list: ListItem[];
  streaks: Streak[];
  week: WeekBlock[];

  addBlock: (b: Omit<WeekBlock, "id" | "done">) => void;
  moveBlock: (id: string, date: string | null, start: number) => void;
  resizeBlock: (id: string, dur: number) => void;
  toggleBlock: (id: string) => void;
  removeBlock: (id: string) => void;

  setWater: (date: string, n: number) => void;
  setSleep: (date: string, h: number) => void;
  addMove: (date: string, n: number) => void;
  addPages: (date: string, n: number) => void;
  setMood: (date: string, n: number) => void;
  setEnergy: (date: string, n: number) => void;
  toggleHabit: (date: string, id: string) => void;
  writeLine: (date: string, text: string) => void;
  /** "dentist 4pm 1h" -> timed block on that day; "buy flowers" -> todo for that day. */
  addPlan: (date: string, text: string) => void;
  toggleTodo: (date: string, id: string) => void;
  removeTodo: (date: string, id: string) => void;

  dump: (text: string) => void;
  removeDump: (i: number) => void;
  addListItem: (title: string) => void;
  toggleListItem: (id: string) => void;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Parses "7:30am", "19:00", "4pm" and an optional duration "1h", "45m", "1.5h". */
export function parseTimed(text: string): { title: string; start: number; dur: number } | null {
  const t = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b(\d{1,2}):(\d{2})\b/i);
  if (!t) return null;
  let h: number;
  let m: number;
  if (t[3]) {
    h = (parseInt(t[1], 10) % 12) + (t[3].toLowerCase() === "pm" ? 12 : 0);
    m = t[2] ? parseInt(t[2], 10) : 0;
  } else {
    h = parseInt(t[4], 10);
    m = parseInt(t[5], 10);
  }
  if (h > 23 || m > 59) return null;
  let rest = text.replace(t[0], " ");
  let dur = 60;
  const d = rest.match(/\b(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?)\b/i);
  if (d) {
    const v = parseFloat(d[1]);
    dur = /^h/i.test(d[2]) ? v * 60 : v;
    rest = rest.replace(d[0], " ");
  }
  const title = rest.replace(/\s+/g, " ").trim() || "Untitled";
  return { title, start: h * 60 + m, dur: clamp(Math.round(dur / 15) * 15, 15, 8 * 60) };
}

/** Read a day without creating it. */
export const dayOf = (days: Record<string, DayLog>, date: string): DayLog => days[date] ?? emptyDay();

const today = () => localIso(new Date());

export const useStore = create<State>()(
  persist(
    (set) => {
      const patchDay = (date: string, f: (d: DayLog) => Partial<DayLog>) =>
        set((s) => {
          const d = dayOf(s.days, date);
          return { days: { ...s.days, [date]: { ...d, ...f(d) } } };
        });
      return {
        days: { [today()]: { ...emptyDay(), water: 3, sleep: 7, pages: 5 } },
        waterGoal: 8,
        moveGoal: 30,
        reading: { book: "Atomic Habits", goal: 20 },
        brainDump: ["dentist tue 4pm", "gym every mon wed fri 7am", "buy flowers"],
        habits: ["Move for 30 minutes", "Read before bed", "Phone down by 10", "Plan tomorrow"].map((title) => ({
          id: uid(),
          title,
        })),
        list: ["Book the flights", "Renew passport", "Order vitamins"].map((title) => ({ id: uid(), title, done: false })),
        streaks: [
          { id: uid(), title: "No scrolling in bed", days: 6, goal: 7 },
          { id: uid(), title: "No sugar on weekdays", days: 13, goal: 14 },
        ],
        week: seedWeek(),

        addBlock: (b) => set((s) => ({ week: [...s.week, { ...b, id: uid(), done: false }] })),
        moveBlock: (id, date, start) =>
          set((s) => ({ week: s.week.map((w) => (w.id === id ? { ...w, date, start } : w)) })),
        resizeBlock: (id, dur) =>
          set((s) => ({ week: s.week.map((w) => (w.id === id ? { ...w, dur: clamp(dur, 15, 8 * 60) } : w)) })),
        toggleBlock: (id) => set((s) => ({ week: s.week.map((w) => (w.id === id ? { ...w, done: !w.done } : w)) })),
        removeBlock: (id) => set((s) => ({ week: s.week.filter((w) => w.id !== id) })),

        setWater: (date, n) => set((s) => {
          const d = dayOf(s.days, date);
          return { days: { ...s.days, [date]: { ...d, water: clamp(n, 0, s.waterGoal) } } };
        }),
        setSleep: (date, h) => patchDay(date, () => ({ sleep: clamp(Math.round(h * 2) / 2, 0, 14) })),
        addMove: (date, n) => patchDay(date, (d) => ({ move: clamp(d.move + n, 0, 600) })),
        addPages: (date, n) => patchDay(date, (d) => ({ pages: clamp(d.pages + n, 0, 9999) })),
        setMood: (date, mood) => patchDay(date, () => ({ mood })),
        setEnergy: (date, energy) => patchDay(date, () => ({ energy })),
        toggleHabit: (date, id) => patchDay(date, (d) => ({ habits: { ...d.habits, [id]: !d.habits[id] } })),
        writeLine: (date, line) => patchDay(date, () => ({ line })),
        addPlan: (date, text) => {
          const timed = parseTimed(text);
          if (timed) {
            set((s) => ({ week: [...s.week, { id: uid(), date, tone: "accent", done: false, ...timed }] }));
          } else {
            patchDay(date, (d) => ({ todos: [...d.todos, { id: uid(), title: text.trim(), done: false }] }));
          }
        },
        toggleTodo: (date, id) =>
          patchDay(date, (d) => ({ todos: d.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) })),
        removeTodo: (date, id) => patchDay(date, (d) => ({ todos: d.todos.filter((t) => t.id !== id) })),

        dump: (text) => set((s) => ({ brainDump: [...s.brainDump, text] })),
        removeDump: (i) => set((s) => ({ brainDump: s.brainDump.filter((_, j) => j !== i) })),
        addListItem: (title) => set((s) => ({ list: [...s.list, { id: uid(), title, done: false }] })),
        toggleListItem: (id) => set((s) => ({ list: s.list.map((l) => (l.id === id ? { ...l, done: !l.done } : l)) })),
      };
    },
    {
      name: "grach-planner",
      version: 1,
      // v0 kept one global "today" that never rolled over. Move it into today's (and this week's) day logs.
      migrate: (old, version) => {
        const o = old as Record<string, any>;
        if (version >= 1 || !o) return o as State;
        const mon = weekStart();
        const dateAt = (i: number) => {
          const d = new Date(mon);
          d.setDate(d.getDate() + i);
          return localIso(d);
        };
        const tIdx = (new Date().getDay() + 6) % 7;
        const days: Record<string, DayLog> = {};
        const get = (date: string) => (days[date] ??= emptyDay());
        (o.sleep as number[] | undefined)?.forEach((h, i) => {
          if (i <= tIdx) get(dateAt(i)).sleep = h;
        });
        const habits: Habit[] = ((o.habits ?? []) as { id: string; title: string; week?: boolean[] }[]).map((h) => {
          h.week?.forEach((v, i) => {
            if (v && i <= tIdx) get(dateAt(i)).habits[h.id] = true;
          });
          return { id: h.id, title: h.title };
        });
        const t = get(today());
        t.water = o.water ?? 0;
        t.move = o.moveMin ?? 0;
        t.pages = o.reading?.pages ?? 0;
        t.mood = o.mood ?? null;
        t.energy = o.energy ?? null;
        const week: WeekBlock[] = [...(o.week ?? [])];
        for (const p of (o.plan ?? []) as { title: string; time: string; done: boolean }[]) {
          const timed = p.time !== "anytime" ? parseTimed(`${p.title} ${p.time}`) : null;
          if (timed) week.push({ id: uid(), date: today(), tone: "accent", done: p.done, ...timed });
          else t.todos.push({ id: uid(), title: p.title, done: p.done });
        }
        for (const e of (o.journal ?? []) as { date: string; text: string }[]) get(e.date).line = e.text;
        const { water: _w, sleep: _s, moveMin: _m, mood: _mo, energy: _e, plan: _p, journal: _j, ...rest } = o;
        void [_w, _s, _m, _mo, _e, _p, _j];
        return {
          ...rest,
          days,
          habits,
          week,
          reading: { book: o.reading?.book ?? "Atomic Habits", goal: o.reading?.goal ?? 20 },
        } as unknown as State;
      },
    },
  ),
);
registerPersist(useStore);

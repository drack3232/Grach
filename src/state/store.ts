import { create } from "zustand";
import { persist } from "zustand/middleware";
import { registerPersist } from "../sync/registry";

export type PlanItem = { id: string; time: string; title: string; note?: string; part: "morning" | "evening"; done: boolean };
export type Habit = { id: string; title: string; week: boolean[] };
export type ListItem = { id: string; title: string; done: boolean };
export type Streak = { id: string; title: string; days: number; goal: number };
export type Entry = { date: string; text: string };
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

type State = {
  water: number;
  waterGoal: number;
  sleep: number[]; // hours, last 7 days (Mon..Sun), last = today
  moveMin: number;
  moveGoal: number;
  reading: { book: string; pages: number; goal: number; week: number };
  mood: number | null;
  energy: number | null;
  brainDump: string[];
  plan: PlanItem[];
  habits: Habit[];
  list: ListItem[];
  streaks: Streak[];
  journal: Entry[];
  week: WeekBlock[];

  addBlock: (b: Omit<WeekBlock, "id" | "done">) => void;
  moveBlock: (id: string, date: string | null, start: number) => void;
  resizeBlock: (id: string, dur: number) => void;
  toggleBlock: (id: string) => void;
  removeBlock: (id: string) => void;
  setWater: (n: number) => void;
  setSleep: (h: number) => void;
  addMove: (n: number) => void;
  addPages: (n: number) => void;
  setMood: (n: number) => void;
  setEnergy: (n: number) => void;
  dump: (text: string) => void;
  removeDump: (i: number) => void;
  addPlan: (text: string) => void;
  togglePlan: (id: string) => void;
  toggleHabit: (id: string, day: number) => void;
  addListItem: (title: string) => void;
  toggleListItem: (id: string) => void;
  writeJournal: (text: string) => void;
};

const todayIdx = () => (new Date().getDay() + 6) % 7;
const isoDate = () => new Date().toISOString().slice(0, 10);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export const useStore = create<State>()(
  persist(
    (set) => ({
      water: 3,
      waterGoal: 8,
      sleep: [6.5, 7, 7.5, 8, 6, 7, 4.5],
      moveMin: 0,
      moveGoal: 30,
      reading: { book: "Atomic Habits", pages: 5, goal: 20, week: 29 },
      mood: null,
      energy: null,
      brainDump: ["dentist tue 4pm", "gym every mon wed fri 7am", "buy flowers"],
      plan: [
        { id: uid(), time: "7:30am", title: "Morning pages", note: "15 min · repeats", part: "morning", done: false },
        { id: uid(), time: "11:15am", title: "Deep work", note: "2h", part: "morning", done: false },
        { id: uid(), time: "6pm", title: "Walk", note: "30 min · repeats", part: "evening", done: false },
        { id: uid(), time: "7:30pm", title: "Dinner with friends", note: "2h", part: "evening", done: false },
      ],
      habits: ["Move for 30 minutes", "Read before bed", "Phone down by 10", "Plan tomorrow"].map((title) => ({
        id: uid(),
        title,
        week: Array(7).fill(false),
      })),
      list: ["Book the flights", "Renew passport", "Order vitamins"].map((title) => ({ id: uid(), title, done: false })),
      streaks: [
        { id: uid(), title: "No scrolling in bed", days: 6, goal: 7 },
        { id: uid(), title: "No sugar on weekdays", days: 13, goal: 14 },
      ],
      journal: [],
      week: seedWeek(),

      addBlock: (b) => set((s) => ({ week: [...s.week, { ...b, id: uid(), done: false }] })),
      moveBlock: (id, date, start) =>
        set((s) => ({ week: s.week.map((w) => (w.id === id ? { ...w, date, start } : w)) })),
      resizeBlock: (id, dur) =>
        set((s) => ({ week: s.week.map((w) => (w.id === id ? { ...w, dur: clamp(dur, 15, 8 * 60) } : w)) })),
      toggleBlock: (id) => set((s) => ({ week: s.week.map((w) => (w.id === id ? { ...w, done: !w.done } : w)) })),
      removeBlock: (id) => set((s) => ({ week: s.week.filter((w) => w.id !== id) })),

      setWater: (n) => set((s) => ({ water: clamp(n, 0, s.waterGoal) })),
      setSleep: (h) =>
        set((s) => {
          const sleep = [...s.sleep];
          sleep[todayIdx()] = clamp(Math.round(h * 2) / 2, 0, 12);
          return { sleep };
        }),
      addMove: (n) => set((s) => ({ moveMin: clamp(s.moveMin + n, 0, 600) })),
      addPages: (n) =>
        set((s) => ({
          reading: {
            ...s.reading,
            pages: clamp(s.reading.pages + n, 0, 9999),
            week: clamp(s.reading.week + n, 0, 99999),
          },
        })),
      setMood: (mood) => set({ mood }),
      setEnergy: (energy) => set({ energy }),
      dump: (text) => set((s) => ({ brainDump: [...s.brainDump, text] })),
      removeDump: (i) => set((s) => ({ brainDump: s.brainDump.filter((_, j) => j !== i) })),
      addPlan: (text) =>
        set((s) => {
          const m = text.match(/(\d{1,2}(?::\d{2})?\s*(?:am|pm))/i);
          const time = m ? m[1].replace(/\s+/g, "").toLowerCase() : "anytime";
          const title = m ? text.replace(m[0], "").trim() : text;
          const hour = m ? parseInt(m[1], 10) % 12 + (/pm/i.test(m[1]) ? 12 : 0) : 12;
          return {
            plan: [...s.plan, { id: uid(), time, title, part: hour >= 17 ? "evening" : "morning", done: false }],
          };
        }),
      togglePlan: (id) => set((s) => ({ plan: s.plan.map((p) => (p.id === id ? { ...p, done: !p.done } : p)) })),
      toggleHabit: (id, day) =>
        set((s) => ({
          habits: s.habits.map((h) =>
            h.id === id ? { ...h, week: h.week.map((v, i) => (i === day ? !v : v)) } : h,
          ),
        })),
      addListItem: (title) => set((s) => ({ list: [...s.list, { id: uid(), title, done: false }] })),
      toggleListItem: (id) => set((s) => ({ list: s.list.map((l) => (l.id === id ? { ...l, done: !l.done } : l)) })),
      writeJournal: (text) =>
        set((s) => ({ journal: [{ date: isoDate(), text }, ...s.journal.filter((e) => e.date !== isoDate())] })),
    }),
    { name: "grach-planner" },
  ),
);
registerPersist(useStore);

export { todayIdx };

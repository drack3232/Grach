import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  Activity, BookOpen, Brain, Droplet, Flame, HeartPulse, ListTodo, Mic, Minus, Moon, PenLine, Plus, Repeat, Sun,
} from "lucide-react";
import { Card, CheckCircle } from "../components/Card";
import { todayIdx, useStore } from "../state/store";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

export function Today() {
  return (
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
  );
}

/* ---------- Hero: date + year progress ring ---------- */

function Hero() {
  const now = new Date();
  const year = now.getFullYear();
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  const yearPct = (now.getTime() - start) / (end - start);
  const monthPct = now.getDate() / new Date(year, now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.ceil((end - now.getTime()) / 86_400_000);
  const hour = now.getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const month = now.toLocaleString("en", { month: "short" }).toUpperCase();
  const plan = useStore((s) => s.plan);
  const next = plan.find((p) => !p.done);

  return (
    <section className="card xl:col-span-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="num text-[72px] text-text">
            {month} {now.getDate()}
          </div>
          <p className="mt-1 text-sm font-semibold">{greet}.</p>
          {next && <p className="meta mt-1">Next up: {next.title} at {next.time}</p>}
          <p className="meta mt-0.5">{daysLeft} days to {year + 1}</p>
        </div>
        <Ring pct={yearPct} label="today" />
      </div>
      <div className="mt-5">
        <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
          <div className="h-full rounded-full bg-accent shadow-glow" style={{ width: `${monthPct * 100}%` }} />
        </div>
        <div className="meta mt-2 text-right">
          {now.toLocaleString("en", { month: "long" })} {year}
        </div>
      </div>
    </section>
  );
}

function Ring({ pct, label, size = 92, children }: { pct: number; label?: string; size?: number; children?: React.ReactNode }) {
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
          animate={{ strokeDashoffset: c * (1 - Math.min(1, pct)) }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          style={{ filter: "drop-shadow(0 0 6px rgb(123 134 240 / 0.7))" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        {children ?? (
          <div>
            <div className="num text-3xl">
              {Math.round(pct * 100)}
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
  const { brainDump, dump, removeDump, addPlan } = useStore();
  const [text, setText] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) dump(text.trim());
    setText("");
  };
  return (
    <Card title="Clear your head" icon={Brain} meta="one thought per line" className="xl:col-span-7">
      <form onSubmit={submit}>
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type it like you would say it: dentist tue 4pm"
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
              addPlan(t);
              removeDump(i);
            }}
            title="Move to today's plan"
            className="rounded-full border border-line bg-white/4 px-3 py-1.5 text-[12px] hover:border-accent/50"
          >
            {t}
          </motion.button>
        ))}
        {brainDump.length > 0 && <span className="pill-btn primary ml-auto px-3 py-1.5">Sort it</span>}
      </div>
    </Card>
  );
}

/* ---------- Today's plan ---------- */

function TodaysPlan() {
  const { plan, togglePlan, addPlan } = useStore();
  const [text, setText] = useState("");
  const done = plan.filter((p) => p.done).length;
  const parts = (["morning", "evening"] as const).map((part) => [part, plan.filter((p) => p.part === part)] as const);
  return (
    <Card title="Today's plan" icon={Sun} meta={`${done} of ${plan.length}`} className="md:row-span-2 xl:col-span-4">
      <div className="flex flex-1 flex-col justify-evenly gap-4">
        {parts.map(([part, items]) => (
          <div key={part}>
            <div className="label mb-2 text-[9px] text-faint">{part}</div>
            <ul className="space-y-3">
              {items.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <span className="meta w-14 shrink-0 text-right">{p.time}</span>
                  <span className={`size-2 rounded-full ${p.done ? "bg-accent" : "border border-line-strong"}`} />
                  <div className={`min-w-0 flex-1 ${p.done ? "opacity-40 line-through" : ""}`}>
                    <div className="truncate text-[13px] font-semibold">{p.title}</div>
                    {p.note && <div className="meta">{p.note}</div>}
                  </div>
                  <CheckCircle done={p.done} onClick={() => togglePlan(p.id)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) addPlan(text.trim());
          setText("");
        }}
      >
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add to today: lunch with Sam 1pm" />
      </form>
    </Card>
  );
}

/* ---------- Water ---------- */

function Water() {
  const { water, waterGoal, setWater } = useStore();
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
          <div className="mt-1 flex gap-1">
            {Array.from({ length: waterGoal }, (_, i) => (
              <span key={i} className={`size-1.5 rounded-full ${i < water ? "bg-accent" : "bg-white/10"}`} />
            ))}
          </div>
        </div>
      </div>
      <Stepper onMinus={() => setWater(water - 1)} onPlus={() => setWater(water + 1)} />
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

/* ---------- Sleep ---------- */

function Sleep() {
  const { sleep, setSleep } = useStore();
  const t = todayIdx();
  const avg = sleep.reduce((a, b) => a + b, 0) / sleep.length;
  return (
    <Card title="Sleep" icon={Moon} meta={`7 night avg ${avg.toFixed(1)}h`} className="xl:col-span-3">
      <div className="flex items-start justify-between">
        <div className="num text-5xl">
          {sleep[t]}
          <span className="text-xl text-muted">h</span>
        </div>
        <div className="flex gap-2">
          <button className="pill-btn grid size-7 place-items-center" onClick={() => setSleep(sleep[t] - 0.5)} aria-label="Less sleep">
            <Minus size={13} />
          </button>
          <button className="pill-btn primary grid size-7 place-items-center" onClick={() => setSleep(sleep[t] + 0.5)} aria-label="More sleep">
            <Plus size={13} />
          </button>
        </div>
      </div>
      <div className="mt-4 flex h-14 items-end justify-between gap-1.5">
        {sleep.map((h, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <motion.div
              className={`w-full rounded-md ${i === t ? "bg-accent shadow-glow" : "bg-white/12"}`}
              animate={{ height: `${Math.max(8, (h / 10) * 44)}px` }}
            />
            <span className="meta text-[9px]">{DAYS[i]}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ---------- Move ---------- */

function Move() {
  const { moveMin, moveGoal, addMove } = useStore();
  return (
    <Card title="Move" icon={Activity} meta={`goal ${moveGoal} min`} className="xl:col-span-3">
      <div className="flex items-center gap-4">
        <Ring pct={moveMin / moveGoal} size={84}>
          <div>
            <div className="num text-3xl">{moveMin}</div>
            <div className="meta -mt-0.5">min</div>
          </div>
        </Ring>
        <div className="grid flex-1 grid-cols-2 gap-2">
          <button className="pill-btn primary col-span-2 py-2" onClick={() => addMove(10)}>+ 10</button>
          <button className="pill-btn col-span-2 py-1.5" onClick={() => addMove(5)}>+ 5</button>
          <button className="pill-btn py-1" onClick={() => addMove(-10)}>-10</button>
          <button className="pill-btn py-1" onClick={() => addMove(-5)}>-5</button>
        </div>
      </div>
    </Card>
  );
}

/* ---------- Habits ---------- */

function Habits() {
  const { habits, toggleHabit } = useStore();
  const t = todayIdx();
  const done = habits.filter((h) => h.week[t]).length;
  return (
    <Card title="Habits" icon={Repeat} meta={`${done}/${habits.length} today`} className="xl:col-span-3">
      <ul className="space-y-3">
        {habits.map((h) => (
          <li key={h.id} className="flex items-center gap-3">
            <CheckCircle done={h.week[t]} onClick={() => toggleHabit(h.id, t)} />
            <span className="flex-1 truncate text-[13px] font-semibold">{h.title}</span>
            <span className="flex gap-1">
              {h.week.map((v, i) => (
                <span key={i} className={`size-1.5 rounded-full ${v ? "bg-accent" : i === t ? "bg-white/30" : "bg-white/10"}`} />
              ))}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ---------- Reading ---------- */

function Reading() {
  const { reading, addPages } = useStore();
  const left = Math.max(0, reading.goal - reading.pages);
  return (
    <Card title="Reading" icon={BookOpen} meta="today" className="xl:col-span-2">
      <p className="text-[13px]">{reading.book}</p>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="num text-5xl">{reading.pages}</span>
        <span className="num text-xl text-muted">/ {reading.goal} pages</span>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/8">
        <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (reading.pages / reading.goal) * 100)}%` }} />
      </div>
      <p className="meta mt-2">
        {left} to go · {reading.week} this week
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <button className="pill-btn px-2 py-1" onClick={() => addPages(-5)}>-5</button>
        <button className="pill-btn px-2 py-1" onClick={() => addPages(-1)}>-1</button>
        <button className="pill-btn primary px-2 py-1" onClick={() => addPages(1)}>+1</button>
        <button className="pill-btn primary px-2 py-1" onClick={() => addPages(5)}>+5</button>
      </div>
    </Card>
  );
}

/* ---------- Check-in ---------- */

const MOODS = ["Rough", "Low", "Okay", "Good", "Great"];
const ENERGY = ["Empty", "Low", "Steady", "High", "Full"];

function CheckIn() {
  const { mood, energy, setMood, setEnergy } = useStore();
  return (
    <Card title="Check-in" icon={HeartPulse} className="xl:col-span-3">
      <Scale title="Mood" options={MOODS} value={mood} onPick={setMood} />
      <div className="h-3" />
      <Scale title="Energy" options={ENERGY} value={energy} onPick={setEnergy} />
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

/* ---------- The list ---------- */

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
  const { journal, writeJournal } = useStore();
  const [text, setText] = useState("");
  return (
    <Card title="One line a day" icon={PenLine} className="xl:col-span-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) writeJournal(text.trim());
          setText("");
        }}
      >
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="What is worth remembering about today?" />
      </form>
      <ul className="mt-3 space-y-2">
        {journal.slice(0, 3).map((e) => (
          <li key={e.date} className="text-[12px] text-muted">
            <span className="meta mr-2">{e.date.slice(5)}</span>
            {e.text}
          </li>
        ))}
      </ul>
    </Card>
  );
}

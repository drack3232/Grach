import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CalendarDays, ChevronLeft, ChevronRight, Inbox, Plus, X } from "lucide-react";
import { Card } from "../components/Card";
import { localIso, useStore, weekStart, type WeekBlock } from "../state/store";

/* Calendar geometry: visible hours and pixels per hour. */
const START_H = 6;
const END_H = 24;
const HOUR = 48;
const SNAP = 15;
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const TONES: Record<WeekBlock["tone"], { box: string; bar: string; dot: string }> = {
  accent: { box: "border-accent/40 bg-accent/15", bar: "bg-accent shadow-glow", dot: "bg-accent" },
  cream: { box: "border-cream/30 bg-cream/10", bar: "bg-cream", dot: "bg-cream" },
  muted: { box: "border-line-strong bg-white/5", bar: "bg-muted", dot: "bg-muted" },
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const snap = (m: number) => Math.round(m / SNAP) * SNAP;
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** 450 -> "7:30am", 420 -> "7am" */
export function fmtTime(min: number) {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  const ap = h < 12 ? "am" : "pm";
  const h12 = h % 12 || 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""}${ap}`;
}

const fmtDur = (min: number) => (min < 60 ? `${min}m` : `${+(min / 60).toFixed(2)}h`);

function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y.getTime()) / 86_400_000 + 1) / 7);
}

/**
 * "gym wed 7am 1h" -> scheduled block; "call mom" -> inbox item.
 * Day defaults to today (if in the shown week) or Monday; time defaults to 9am.
 */
export function parseBlock(text: string, monday: Date) {
  let rest = ` ${text} `;
  const take = (re: RegExp) => {
    const m = rest.match(re);
    if (m) rest = rest.replace(m[0], " ");
    return m;
  };

  let dayIdx: number | null = null;
  const dm = take(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b|\b(today|tomorrow)\b/i);
  if (dm?.[1]) dayIdx = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].indexOf(dm[1].toLowerCase());
  else if (dm?.[2]) {
    const d = dm[2].toLowerCase() === "today" ? new Date() : addDays(new Date(), 1);
    dayIdx = Math.round((weekStart(d).getTime() - monday.getTime()) / 86_400_000) === 0 ? (d.getDay() + 6) % 7 : null;
  }

  let start: number | null = null;
  const tm = take(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (tm) start = ((parseInt(tm[1], 10) % 12) + (/pm/i.test(tm[3]) ? 12 : 0)) * 60 + (tm[2] ? parseInt(tm[2], 10) : 0);
  else {
    const t24 = take(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (t24) start = parseInt(t24[1], 10) * 60 + parseInt(t24[2], 10);
  }

  let dur = 60;
  const hm = take(/\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
  const mm = hm ? null : take(/\b(\d+)\s*(?:m|min|mins|minutes)\b/i);
  if (hm) dur = Math.round(parseFloat(hm[1]) * 60);
  else if (mm) dur = parseInt(mm[1], 10);
  dur = clamp(snap(dur) || SNAP, SNAP, 8 * 60);

  const title = rest.replace(/\s+/g, " ").trim() || text.trim();
  if (dayIdx === null && start === null) return { title, date: null, start: 0, dur };

  const todayInWeek = weekStart().getTime() === monday.getTime();
  const idx = dayIdx ?? (todayInWeek ? (new Date().getDay() + 6) % 7 : 0);
  const s = clamp(snap(start ?? 9 * 60), START_H * 60, END_H * 60 - dur);
  return { title, date: localIso(addDays(monday, idx)), start: s, dur };
}

/** Side-by-side lanes for overlapping blocks within one day. */
function layoutDay(blocks: WeekBlock[]) {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || b.dur - a.dur);
  const out = new Map<string, { lane: number; lanes: number }>();
  let cluster: WeekBlock[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    cluster.forEach((b) => (out.get(b.id)!.lanes = laneEnds.length));
    cluster = [];
    laneEnds = [];
  };
  for (const b of sorted) {
    if (b.start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= b.start);
    if (lane === -1) lane = laneEnds.push(0) - 1;
    laneEnds[lane] = b.start + b.dur;
    out.set(b.id, { lane, lanes: 1 });
    cluster.push(b);
    clusterEnd = Math.max(clusterEnd, b.start + b.dur);
  }
  flush();
  return out;
}

/* ---------- Screen ---------- */

export function Week() {
  const { week, moveBlock } = useStore();
  const [offset, setOffset] = useState(0);
  const monday = useMemo(() => weekStart(new Date(), offset), [offset]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => localIso(addDays(monday, i))), [monday]);
  const inWeek = week.filter((b) => b.date && days.includes(b.date));

  /* Drag state. We track the pointer ourselves so drop time is exact even if the grid scrolls. */
  const [active, setActive] = useState<WeekBlock | null>(null);
  const [preview, setPreview] = useState<{ date: string; start: number } | null>(null);
  const pointerY = useRef(0);
  const grabOffset = useRef(0);

  useEffect(() => {
    const onMouse = (e: MouseEvent) => (pointerY.current = e.clientY);
    const onTouch = (e: TouchEvent) => e.touches[0] && (pointerY.current = e.touches[0].clientY);
    window.addEventListener("mousemove", onMouse);
    window.addEventListener("touchmove", onTouch, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMouse);
      window.removeEventListener("touchmove", onTouch);
    };
  }, []);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  );

  const slotFor = (overId: string | undefined, dur: number) => {
    if (!overId?.startsWith("day:")) return null;
    const date = overId.slice(4);
    const col = document.querySelector<HTMLElement>(`[data-day-col="${date}"]`);
    if (!col) return null;
    const top = pointerY.current - grabOffset.current - col.getBoundingClientRect().top;
    const start = clamp(snap(START_H * 60 + (top / HOUR) * 60), START_H * 60, END_H * 60 - dur);
    return { date, start };
  };

  const onDragStart = (e: DragStartEvent) => {
    const b = week.find((w) => w.id === e.active.id) ?? null;
    setActive(b);
    const ev = e.activatorEvent as MouseEvent | TouchEvent;
    const y = "touches" in ev ? ev.touches[0]?.clientY ?? 0 : ev.clientY;
    pointerY.current = y;
    // Inbox chips are short; grab them by their top edge so the block lands where the pointer is.
    grabOffset.current = b?.date ? y - (e.active.rect.current.initial?.top ?? y) : 6;
  };

  const onDragMove = (e: DragMoveEvent) => {
    if (!active) return;
    const s = slotFor(e.over?.id as string | undefined, active.dur);
    setPreview((p) => (s && p?.date === s.date && p.start === s.start ? p : s));
  };

  const onDragEnd = (e: DragEndEvent) => {
    if (active) {
      const overId = e.over?.id as string | undefined;
      if (overId === "inbox") moveBlock(active.id, null, 0);
      else {
        const s = slotFor(overId, active.dur);
        if (s) moveBlock(active.id, s.date, s.start);
      }
    }
    setActive(null);
    setPreview(null);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActive(null);
        setPreview(null);
      }}
    >
      <main className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <WeekHero monday={monday} offset={offset} setOffset={setOffset} blocks={inWeek} />
        <PlanTheWeek monday={monday} blocks={inWeek} days={days} />
        <Calendar days={days} blocks={inWeek} preview={preview} active={active} />
        <InboxCard />
      </main>
      <DragOverlay dropAnimation={null}>
        {active && (
          <div style={{ height: active.date ? Math.max(22, (active.dur / 60) * HOUR - 3) : undefined }} className="cursor-grabbing">
            {active.date ? <BlockBody b={active} lifted /> : <Chip b={active} lifted />}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

/* ---------- Hero: week number + range + progress ---------- */

function WeekHero({
  monday, offset, setOffset, blocks,
}: { monday: Date; offset: number; setOffset: (n: number) => void; blocks: WeekBlock[] }) {
  const sunday = addDays(monday, 6);
  const range = (d: Date) => `${d.toLocaleString("en", { month: "short" })} ${d.getDate()}`;
  const done = blocks.filter((b) => b.done).length;
  const pct = blocks.length ? done / blocks.length : 0;
  const label = offset === 0 ? "This week" : offset === 1 ? "Next week" : offset === -1 ? "Last week" : `${offset > 0 ? "+" : ""}${offset} weeks`;

  return (
    <section className="card lg:col-span-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="num text-[72px] text-text">
            WEEK {isoWeek(monday)}
          </div>
          <p className="mt-1 text-sm font-semibold">
            {range(monday)} – {range(sunday)}
          </p>
          <p className="meta mt-1">{label} · {sunday.getFullYear()}</p>
        </div>
        <ProgressRing pct={pct} done={done} total={blocks.length} />
      </div>
      <div className="mt-5 flex items-center gap-2">
        <button className="pill-btn grid size-8 place-items-center" onClick={() => setOffset(offset - 1)} aria-label="Previous week">
          <ChevronLeft size={14} />
        </button>
        <button className={`pill-btn px-3 py-1.5 ${offset === 0 ? "primary" : ""}`} onClick={() => setOffset(0)}>
          Today
        </button>
        <button className="pill-btn grid size-8 place-items-center" onClick={() => setOffset(offset + 1)} aria-label="Next week">
          <ChevronRight size={14} />
        </button>
        <div className="ml-auto flex gap-1">
          {Array.from({ length: 7 }, (_, i) => {
            const d = localIso(addDays(monday, i));
            const day = blocks.filter((b) => b.date === d);
            const all = day.length > 0 && day.every((b) => b.done);
            return (
              <span
                key={i}
                title={DAY_NAMES[i]}
                className={`h-1.5 w-5 rounded-full ${all ? "bg-accent shadow-glow" : day.length ? "bg-white/25" : "bg-white/8"}`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}

function ProgressRing({ pct, done, total }: { pct: number; done: number; total: number }) {
  const size = 92;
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
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          style={{ filter: "drop-shadow(0 0 6px rgb(123 134 240 / 0.7))" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="num text-3xl">
            {done}
            <span className="text-base text-muted">/{total}</span>
          </div>
          <div className="meta -mt-0.5">done</div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Plan the week: quick add + stats ---------- */

function PlanTheWeek({ monday, blocks, days }: { monday: Date; blocks: WeekBlock[]; days: string[] }) {
  const addBlock = useStore((s) => s.addBlock);
  const [text, setText] = useState("");
  const [tone, setTone] = useState<WeekBlock["tone"]>("accent");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    addBlock({ ...parseBlock(text, monday), tone });
    setText("");
  };

  const planned = blocks.reduce((a, b) => a + b.dur, 0) / 60;
  const doneH = blocks.filter((b) => b.done).reduce((a, b) => a + b.dur, 0) / 60;
  const perDay = days.map((d) => blocks.filter((b) => b.date === d).reduce((a, b) => a + b.dur, 0));
  const busiest = perDay.indexOf(Math.max(...perDay));
  const freeEvenings = days.filter((d) => !blocks.some((b) => b.date === d && b.start + b.dur > 18 * 60)).length;

  return (
    <Card title="Plan the week" icon={CalendarDays} meta="drag blocks to move them" className="lg:col-span-7">
      <form onSubmit={submit} className="flex gap-2">
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type it like you would say it: gym wed 7am 1h"
        />
        <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-black/35 px-2.5">
          {(Object.keys(TONES) as WeekBlock["tone"][]).map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => setTone(t)}
              aria-label={`Color ${t}`}
              aria-pressed={tone === t}
              className={`size-3.5 rounded-full ${TONES[t].dot} transition-transform ${tone === t ? "scale-110 ring-2 ring-white/60 ring-offset-2 ring-offset-ink-900" : "opacity-50 hover:opacity-90"}`}
            />
          ))}
        </div>
        <button className="pill-btn primary grid size-[42px] shrink-0 place-items-center" aria-label="Add block">
          <Plus size={15} />
        </button>
      </form>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Planned" value={+planned.toFixed(1)} unit="h" />
        <Stat label="Done" value={+doneH.toFixed(1)} unit={`/${+planned.toFixed(1)}h`} />
        <Stat label="Busiest" value={perDay[busiest] ? DAY_NAMES[busiest].toUpperCase() : "—"} unit={perDay[busiest] ? ` ${fmtDur(perDay[busiest])}` : ""} />
        <Stat label="Free evenings" value={freeEvenings} unit="/7" />
      </div>
    </Card>
  );
}

function Stat({ label, value, unit }: { label: string; value: ReactNode; unit?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white/3 px-3 py-2.5">
      <div className="label text-[9px] text-faint">{label}</div>
      <div className="num mt-1 text-4xl">
        {value}
        {unit && <span className="ml-0.5 text-lg text-muted">{unit}</span>}
      </div>
    </div>
  );
}

/* ---------- Calendar grid ---------- */

function Calendar({
  days, blocks, preview, active,
}: { days: string[]; blocks: WeekBlock[]; preview: { date: string; start: number } | null; active: WeekBlock | null }) {
  const scroller = useRef<HTMLDivElement>(null);
  const today = localIso(new Date());
  const now = useNow();
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // Open the grid scrolled to 7am.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = (7 - START_H) * HOUR;
  }, []);

  const hours = Array.from({ length: END_H - START_H }, (_, i) => START_H + i);

  return (
    <section className="card overflow-hidden p-0 lg:col-span-9">
      <div ref={scroller} className="max-h-[72vh] overflow-auto">
        <div className="min-w-[680px]">
          {/* Day headers */}
          <div className="sticky top-0 z-20 grid grid-cols-[52px_repeat(7,1fr)] border-b border-line bg-ink-900/90 backdrop-blur-md">
            <div />
            {days.map((d, i) => {
              const isToday = d === today;
              const mins = blocks.filter((b) => b.date === d).reduce((a, b) => a + b.dur, 0);
              return (
                <div key={d} className="flex items-center gap-2 border-l border-line px-2.5 py-3">
                  <span
                    className={`num grid size-9 place-items-center rounded-full text-2xl ${
                      isToday ? "bg-accent text-ink-950 shadow-glow" : "text-text"
                    }`}
                  >
                    {parseInt(d.slice(8), 10)}
                  </span>
                  <div className="leading-tight">
                    <div className={`label text-[10px] ${isToday ? "text-accent-soft" : ""}`}>{DAY_NAMES[i]}</div>
                    <div className="meta text-[9px]">{mins ? fmtDur(mins) : "free"}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Body */}
          <div className="grid grid-cols-[52px_repeat(7,1fr)]" style={{ height: hours.length * HOUR }}>
            <div className="relative">
              {hours.map((h) => (
                <span key={h} className="meta absolute right-2 -translate-y-1/2 text-[9px]" style={{ top: (h - START_H) * HOUR }}>
                  {h === START_H ? "" : fmtTime(h * 60)}
                </span>
              ))}
            </div>
            {days.map((d) => (
              <DayColumn
                key={d}
                date={d}
                isToday={d === today}
                nowMin={nowMin}
                blocks={blocks.filter((b) => b.date === d)}
                preview={preview?.date === d && active ? { start: preview.start, dur: active.dur } : null}
                activeId={active?.id}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function DayColumn({
  date, isToday, nowMin, blocks, preview, activeId,
}: {
  date: string;
  isToday: boolean;
  nowMin: number;
  blocks: WeekBlock[];
  preview: { start: number; dur: number } | null;
  activeId?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${date}` });
  const lanes = layoutDay(blocks);
  const top = (m: number) => ((m - START_H * 60) / 60) * HOUR;

  return (
    <div
      ref={setNodeRef}
      data-day-col={date}
      className={`relative border-l border-line transition-colors ${isToday ? "bg-accent/[0.04]" : ""} ${isOver ? "bg-white/[0.03]" : ""}`}
      style={{
        backgroundImage:
          "linear-gradient(to bottom, rgb(255 255 255 / 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.025) 1px, transparent 1px)",
        backgroundSize: `100% ${HOUR}px, 100% ${HOUR / 2}px`,
      }}
    >
      {preview && (
        <div
          className="pointer-events-none absolute inset-x-1 z-10 rounded-xl border border-dashed border-accent/70 bg-accent/10"
          style={{ top: top(preview.start), height: Math.max(22, (preview.dur / 60) * HOUR - 3) }}
        >
          <span className="meta absolute left-2 top-1 text-accent-soft">{fmtTime(preview.start)}</span>
        </div>
      )}

      {blocks.map((b) => {
        const l = lanes.get(b.id)!;
        return (
          <PlacedBlock
            key={b.id}
            b={b}
            dragging={b.id === activeId}
            style={{
              top: top(b.start),
              height: Math.max(22, (b.dur / 60) * HOUR - 3),
              left: `calc(${(l.lane / l.lanes) * 100}% + 3px)`,
              width: `calc(${100 / l.lanes}% - 6px)`,
            }}
          />
        );
      })}

      {isToday && nowMin >= START_H * 60 && nowMin < END_H * 60 && (
        <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: top(nowMin) }}>
          <div className="h-px bg-cream shadow-[0_0_10px_rgb(242_226_160/0.8)]" />
          <span className="absolute -left-[4px] -top-[4px] size-[9px] rounded-full bg-cream shadow-[0_0_10px_rgb(242_226_160/0.8)]" />
        </div>
      )}
    </div>
  );
}

function PlacedBlock({ b, dragging, style }: { b: WeekBlock; dragging: boolean; style: React.CSSProperties }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: b.id });
  const { toggleBlock, removeBlock, resizeBlock } = useStore();

  // Bottom-edge resize with plain pointer events (kept out of dnd-kit's sensors).
  const onResizeDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const startY = e.clientY;
    const startDur = b.dur;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => resizeBlock(b.id, snap(startDur + ((ev.clientY - startY) / HOUR) * 60));
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => toggleBlock(b.id)}
      className={`group absolute z-[5] cursor-grab touch-manipulation outline-none transition-opacity ${dragging ? "opacity-30" : ""}`}
      style={style}
      title={`${b.title} · ${fmtTime(b.start)}–${fmtTime(b.start + b.dur)} · click to mark done`}
    >
      <BlockBody b={b} />
      <button
        onClick={(e) => {
          e.stopPropagation();
          removeBlock(b.id);
        }}
        onMouseDown={stop}
        onTouchStart={stop}
        onPointerDown={stop}
        aria-label={`Delete ${b.title}`}
        className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-black/50 text-muted opacity-0 transition-opacity hover:text-text group-hover:opacity-100 [@media(hover:none)]:opacity-60"
      >
        <X size={10} />
      </button>
      <div
        onPointerDown={onResizeDown}
        onMouseDown={stop}
        onTouchStart={stop}
        onClick={stop}
        aria-label="Resize"
        className="absolute inset-x-2 bottom-0 h-2 cursor-ns-resize touch-none"
      >
        <span className="mx-auto mt-[3px] block h-[3px] w-6 rounded-full bg-white/30 opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
    </div>
  );
}

function BlockBody({ b, lifted = false }: { b: WeekBlock; lifted?: boolean }) {
  const t = TONES[b.tone];
  const short = b.dur < 45;
  return (
    <div
      className={`relative flex h-full overflow-hidden rounded-xl border backdrop-blur-sm ${t.box} ${
        lifted ? "scale-[1.03] shadow-[0_18px_40px_-12px_rgb(0_0_0/0.9),0_0_24px_rgb(123_134_240/0.35)]" : ""
      } ${b.done ? "opacity-45" : ""}`}
    >
      <span className={`w-[3px] shrink-0 ${t.bar}`} />
      <div className={`min-w-0 flex-1 px-2 ${short ? "flex items-center gap-1.5 py-0" : "py-1.5"}`}>
        <div className={`truncate text-[12px] font-semibold leading-tight ${b.done ? "line-through" : ""}`}>{b.title}</div>
        <div className="meta truncate text-[9px]">
          {fmtTime(b.start)}
          {short ? "" : ` – ${fmtTime(b.start + b.dur)}`}
        </div>
      </div>
    </div>
  );
}

/* ---------- Inbox: unscheduled blocks ---------- */

function InboxCard() {
  const week = useStore((s) => s.week);
  const items = useMemo(() => week.filter((b) => !b.date), [week]);
  const { setNodeRef, isOver } = useDroppable({ id: "inbox" });
  return (
    <Card title="Unscheduled" icon={Inbox} meta={`${items.length} waiting`} className="lg:col-span-3">
      <div
        ref={setNodeRef}
        className={`flex min-h-40 flex-1 flex-col gap-2 rounded-2xl border border-dashed p-2 transition-colors ${
          isOver ? "border-accent/70 bg-accent/10" : "border-line"
        }`}
      >
        {items.map((b) => (
          <InboxChip key={b.id} b={b} />
        ))}
        {items.length === 0 && (
          <p className="meta m-auto px-4 text-center">Nothing waiting. Drop a block here to unschedule it.</p>
        )}
      </div>
      <p className="meta mt-3">Add without a day or time to park it here, then drag it onto the week.</p>
    </Card>
  );
}

function InboxChip({ b }: { b: WeekBlock }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: b.id });
  const removeBlock = useStore((s) => s.removeBlock);
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`group relative cursor-grab touch-manipulation outline-none ${isDragging ? "opacity-30" : ""}`}
    >
      <Chip b={b} />
      <button
        onClick={() => removeBlock(b.id)}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        aria-label={`Delete ${b.title}`}
        className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full text-muted opacity-0 hover:text-text group-hover:opacity-100 [@media(hover:none)]:opacity-60"
      >
        <X size={12} />
      </button>
    </div>
  );
}

function Chip({ b, lifted = false }: { b: WeekBlock; lifted?: boolean }) {
  const t = TONES[b.tone];
  return (
    <div
      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 ${t.box} ${
        lifted ? "w-56 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.9),0_0_24px_rgb(123_134_240/0.35)]" : ""
      }`}
    >
      <span className={`size-2 shrink-0 rounded-full ${t.dot}`} />
      <span className="flex-1 truncate text-[13px] font-semibold">{b.title}</span>
      <span className="meta pr-5">{fmtDur(b.dur)}</span>
    </div>
  );
}

/* ---------- helpers ---------- */

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

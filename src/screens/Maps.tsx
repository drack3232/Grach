import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useMotionValue } from "framer-motion";
import { Network, Plus, Trash2, X } from "lucide-react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Card } from "../components/Card";

/* ---------- store ---------- */

type Goal = { id: string; label: string };
type Child = { id: string; parent: string; label: string };
type XY = { x: number; y: number };

type MapsState = {
  goals: Goal[];
  children: Child[];
  pos: Record<string, XY>;
  expanded: Record<string, boolean>;
  selected: string;
  toggle: (id: string) => void;
  select: (id: string) => void;
  setPos: (id: string, p: XY) => void;
  addChild: (parent: string, label: string) => void;
  addGoal: (label: string) => void;
  remove: (id: string) => void;
  reset: () => void;
};

const uid = () => Math.random().toString(36).slice(2, 9);

const DEFAULT_GOALS: Goal[] = [
  { id: "gym", label: "Gym" },
  { id: "business", label: "Business" },
  { id: "travel", label: "Travel" },
  { id: "marriage", label: "Marriage" },
  { id: "finance", label: "Finance" },
];

const DEFAULT_CHILDREN: [string, string[]][] = [
  ["gym", ["3x a week", "Run 10k", "Sleep 8h"]],
  ["business", ["Launch MVP", "10 clients", "Hire help"]],
  ["travel", ["Japan", "Weekend trips", "Passport"]],
  ["marriage", ["Plan wedding", "Date nights", "Save together"]],
  ["finance", ["Emergency fund", "Invest monthly", "Cut debt"]],
];

const initial = () => ({
  goals: DEFAULT_GOALS,
  children: DEFAULT_CHILDREN.flatMap(([parent, labels]) =>
    labels.map((label, i) => ({ id: `${parent}-${i}`, parent, label })),
  ),
  pos: {} as Record<string, XY>,
  expanded: { gym: true } as Record<string, boolean>,
  selected: "gym",
});

const useMaps = create<MapsState>()(
  persist(
    (set) => ({
      ...initial(),
      toggle: (id) => set((s) => ({ expanded: { ...s.expanded, [id]: !s.expanded[id] }, selected: id })),
      select: (id) => set({ selected: id }),
      setPos: (id, p) => set((s) => ({ pos: { ...s.pos, [id]: p } })),
      addChild: (parent, label) =>
        set((s) => ({
          children: [...s.children, { id: uid(), parent, label }],
          expanded: { ...s.expanded, [parent]: true },
        })),
      addGoal: (label) =>
        set((s) => {
          const id = uid();
          return { goals: [...s.goals, { id, label }], selected: id };
        }),
      remove: (id) =>
        set((s) => {
          const goals = s.goals.filter((g) => g.id !== id);
          const children = s.children.filter((c) => c.id !== id && c.parent !== id);
          const selected = s.selected === id ? "focus" : s.selected;
          return { goals, children, selected };
        }),
      reset: () => set(initial()),
    }),
    { name: "grach-maps" },
  ),
);

/* ---------- layout helpers ---------- */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Goals sit on a circle (not a stretched ellipse) around the center, sized to the canvas.
function goalDefault(i: number, n: number, w: number, h: number): XY {
  const a = -Math.PI / 2 + (i / Math.max(n, 1)) * Math.PI * 2;
  // Far enough from the 2027 Focus bubble (~64px radius + pill), but still inside the canvas.
  const r = clamp(Math.min(w * 0.38, h * 0.38), Math.min(150, w / 2 - 64, h / 2 - 30), 340);
  // On tall, narrow canvases (phones) use the extra height instead of squeezing everything in.
  const ry = h > w * 1.3 ? clamp(h * 0.36, r, 340) : r;
  return { x: 0.5 + (Math.cos(a) * r) / w, y: 0.5 + (Math.sin(a) * ry) / h };
}

function resolvePositions(
  goals: Goal[],
  children: Child[],
  expanded: Record<string, boolean>,
  pos: Record<string, XY>,
  size: { w: number; h: number },
) {
  const w = Math.max(1, size.w);
  const h = Math.max(1, size.h);
  const out: Record<string, XY> = { focus: pos.focus ?? { x: 0.5, y: 0.5 } };
  goals.forEach((g, i) => {
    out[g.id] = pos[g.id] ?? goalDefault(i, goals.length, w, h);
  });
  // Branches are laid out in pixels so chips never overlap, whatever the canvas size.
  const r = clamp(Math.min(w, h) * 0.2, 80, 140);
  for (const g of goals) {
    if (!expanded[g.id]) continue;
    const kids = children.filter((c) => c.parent === g.id);
    const p = out[g.id];
    const gx = p.x * w;
    const gy = p.y * h;
    const away = Math.atan2(gy - out.focus.y * h, gx - out.focus.x * w);
    // Chips must stay inside the canvas and off the center bubble and the other goals.
    const fx = out.focus.x * w;
    const fy = out.focus.y * h;
    const others = goals.filter((o) => o.id !== g.id).map((o) => ({ x: out[o.id].x * w, y: out[o.id].y * h }));
    const fits = (q: XY) =>
      q.x > 62 && q.x < w - 62 && q.y > 22 && q.y < h - 22 &&
      Math.hypot(q.x - fx, q.y - fy) > 120 &&
      others.every((o) => Math.abs(q.x - o.x) > 110 || Math.abs(q.y - o.y) > 40);
    const fan = (base: number, dist: number) => {
      // Chips are wide (~100px) and short (~34px): spreading sideways needs more room than stacking.
      const chord = Math.abs(Math.sin(base)) * 104 + Math.abs(Math.cos(base)) * 40;
      const step = Math.min(1.1, chord / dist);
      return kids.map((_, i) => {
        const a = base + (i - (kids.length - 1) / 2) * step;
        return { x: gx + Math.cos(a) * dist, y: gy + Math.sin(a) * dist };
      });
    };
    // Try pointing away from the center first, then rotate (and finally reach further)
    // until every chip is inside the canvas; clamping instead would pile chips on the edge.
    // Pick the first fan where every chip fits; otherwise the one with the fewest misfits
    // (clamping to the edge instead would pile chips on top of each other).
    let placed: XY[] = fan(away, r);
    let bestBad = Infinity;
    search: for (const dist of [r, r * 0.85, r * 1.3]) {
      for (const t of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
        const cand = fan(away + t, dist);
        const bad = cand.filter((q) => !fits(q)).length;
        if (bad < bestBad) {
          bestBad = bad;
          placed = cand;
        }
        if (bad === 0) break search;
      }
    }
    placed = placed.map((q) => ({ x: clamp(q.x, 62, w - 62), y: clamp(q.y, 22, h - 22) }));
    kids.forEach((c, i) => {
      out[c.id] = pos[c.id] ?? { x: placed[i].x / w, y: placed[i].y / h };
    });
  }
  return out;
}

/* ---------- screen ---------- */

export function Maps() {
  return (
    <main className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Canvas />
      <SidePanel />
    </main>
  );
}

function Canvas() {
  const { goals, children, pos, expanded: storedExpanded, selected, toggle, select, setPos } = useMaps();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 500 });
  const [live, setLive] = useState<Record<string, XY>>({});

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // Narrow canvas (phones): only the selected goal shows its branches, so chips never pile up.
  const narrow = size.w < 640;
  const expanded = useMemo(
    () => (narrow ? { [selected]: !!storedExpanded[selected] } : storedExpanded),
    [narrow, selected, storedExpanded],
  );
  const base = useMemo(() => resolvePositions(goals, children, expanded, pos, size), [goals, children, expanded, pos, size]);
  const px = (id: string): XY => {
    const p = base[id];
    const l = live[id];
    return { x: p.x * size.w + (l?.x ?? 0), y: p.y * size.h + (l?.y ?? 0) };
  };

  const visibleKids = children.filter((c) => expanded[c.parent] && base[c.id] && goals.some((g) => g.id === c.parent));

  const dragEnd = (id: string, dx: number, dy: number) => {
    const p = base[id];
    setPos(id, { x: clamp(p.x + dx / size.w, 0.05, 0.95), y: clamp(p.y + dy / size.h, 0.05, 0.95) });
    setLive((l) => {
      const n = { ...l };
      delete n[id];
      return n;
    });
  };

  const curve = (a: XY, b: XY) => {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const nx = -(b.y - a.y) * 0.18;
    const ny = (b.x - a.x) * 0.18;
    return `M${a.x},${a.y} Q${mx + nx},${my + ny} ${b.x},${b.y}`;
  };

  return (
    <Card title="2027 mind map" icon={Network} meta="tap a goal, drag to rearrange" className="lg:col-span-9">
      <div
        ref={ref}
        className="relative h-[600px] min-h-[460px] lg:h-[calc(100vh-196px)] w-full overflow-hidden rounded-2xl border border-line bg-black/20"
        style={{ touchAction: "pan-y" }}
      >
        <svg className="pointer-events-none absolute inset-0" width={size.w} height={size.h}>
          <defs>
            <linearGradient id="mapLine" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={size.w} y2={size.h}>
              <stop offset="0" stopColor="#7b86f0" stopOpacity="0.7" />
              <stop offset="1" stopColor="#a7b0ff" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          {goals.map((g) => (
            <path key={g.id} d={curve(px("focus"), px(g.id))} fill="none" stroke="url(#mapLine)" strokeWidth={1.5} />
          ))}
          <AnimatePresence>
            {visibleKids.map((c) => (
              <motion.path
                key={c.id}
                d={curve(px(c.parent), px(c.id))}
                fill="none"
                stroke="#7b86f0"
                strokeWidth={1}
                strokeDasharray="3 4"
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.55 }}
                exit={{ opacity: 0 }}
              />
            ))}
          </AnimatePresence>
        </svg>

        <Bubble
          id="focus"
          at={px("focus")}
          kind="focus"
          label="2027 Focus"
          selected={selected === "focus"}
          onTap={() => select("focus")}
          onDrag={(dx, dy) => setLive((l) => ({ ...l, focus: { x: dx, y: dy } }))}
          onEnd={dragEnd}
        />
        {goals.map((g) => (
          <Bubble
            key={g.id}
            id={g.id}
            at={px(g.id)}
            kind="goal"
            label={g.label}
            open={!!expanded[g.id]}
            selected={selected === g.id}
            onTap={() => toggle(g.id)}
            onDrag={(dx, dy) => setLive((l) => ({ ...l, [g.id]: { x: dx, y: dy } }))}
            onEnd={dragEnd}
          />
        ))}
        <AnimatePresence>
          {visibleKids.map((c) => (
            <Bubble
              key={c.id}
              id={c.id}
              at={px(c.id)}
              from={px(c.parent)}
              kind="child"
              label={c.label}
              onTap={() => select(c.parent)}
              onDrag={(dx, dy) => setLive((l) => ({ ...l, [c.id]: { x: dx, y: dy } }))}
              onEnd={dragEnd}
              onRemove={() => useMaps.getState().remove(c.id)}
            />
          ))}
        </AnimatePresence>
      </div>
    </Card>
  );
}

function Bubble({
  id, at, from, kind, label, open, selected, onTap, onDrag, onEnd, onRemove,
}: {
  id: string;
  at: XY;
  from?: XY;
  kind: "focus" | "goal" | "child";
  label: string;
  open?: boolean;
  selected?: boolean;
  onTap: () => void;
  onDrag: (dx: number, dy: number) => void;
  onEnd: (id: string, dx: number, dy: number) => void;
  onRemove?: () => void;
}) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const moved = useRef(false);

  const cls =
    kind === "focus"
      ? "size-[104px] text-[15px] sm:size-[128px] sm:text-lg text-ink-950 font-bold"
      : kind === "goal"
        ? `px-3.5 py-2 text-xs sm:px-5 sm:py-3 sm:text-sm font-semibold border ${
            open || selected ? "border-accent bg-accent/25 text-text shadow-glow" : "border-line-strong bg-ink-700/80 text-text"
          }`
        : "px-2.5 py-1 text-[11px] sm:text-xs border border-line-strong bg-ink-800/90 text-muted";

  return (
    <div className="absolute" style={{ left: at.x, top: at.y, transform: "translate(-50%, -50%)", zIndex: kind === "child" ? 3 : 2 }}>
      <motion.div
        initial={from ? { opacity: 0, scale: 0.2, x: from.x - at.x, y: from.y - at.y } : { opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
        exit={from ? { opacity: 0, scale: 0.2, x: from.x - at.x, y: from.y - at.y } : { opacity: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
      >
        <motion.div
          drag
          dragMomentum={false}
          dragElastic={0}
          style={{ x, y, touchAction: "none" }}
          onDragStart={() => (moved.current = true)}
          onDrag={() => onDrag(x.get(), y.get())}
          onDragEnd={() => {
            onEnd(id, x.get(), y.get());
            x.set(0);
            y.set(0);
            setTimeout(() => (moved.current = false), 0);
          }}
          onTap={() => {
            if (!moved.current) onTap();
          }}
          whileTap={{ scale: 0.96 }}
          className="cursor-grab active:cursor-grabbing"
        >
          {kind === "focus" ? (
            <div className="relative grid place-items-center">
              <motion.span
                className="absolute inset-0 rounded-full bg-accent"
                animate={{ scale: [1, 1.5, 1], opacity: [0.35, 0, 0.35] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.div
                animate={{ boxShadow: ["0 0 30px rgb(123 134 240 / 0.45)", "0 0 70px rgb(123 134 240 / 0.8)", "0 0 30px rgb(123 134 240 / 0.45)"] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                className={`relative grid place-items-center rounded-full text-center leading-tight ${cls} ${
                  selected ? "ring-2 ring-cream/70" : ""
                }`}
                style={{ background: "radial-gradient(circle at 35% 30%, #c9cfff, #7b86f0 55%, #4a54c4)" }}
              >
                <span className="num px-2 text-[22px] sm:text-[28px]">{label}</span>
              </motion.div>
            </div>
          ) : (
            <div className={`flex select-none items-center gap-1.5 whitespace-nowrap rounded-full backdrop-blur ${cls}`}>
              {label}
              {onRemove && (
                <button
                  aria-label={`Delete ${label}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onRemove}
                  className="grid size-4 place-items-center rounded-full text-faint hover:text-text"
                >
                  <X size={10} />
                </button>
              )}
            </div>
          )}
        </motion.div>
      </motion.div>
    </div>
  );
}

function SidePanel() {
  const { goals, children, selected, addChild, addGoal, remove, reset } = useMaps();
  const [text, setText] = useState("");
  const goal = goals.find((g) => g.id === selected);
  const kids = useMemo(() => children.filter((c) => c.parent === selected), [children, selected]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    if (goal) addChild(goal.id, t);
    else addGoal(t);
    setText("");
  };

  return (
    <Card title={goal ? goal.label : "2027 Focus"} icon={Plus} meta={goal ? `${kids.length} branches` : `${goals.length} goals`} className="lg:col-span-3">
      <p className="meta mb-3">
        {goal ? "Add a branch to this goal." : "Select a goal, or add a new one."}
      </p>
      <form onSubmit={submit} className="flex gap-2">
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={goal ? "New branch..." : "New goal..."} />
        <button type="submit" className="pill-btn primary grid size-[42px] shrink-0 place-items-center" aria-label="Add">
          <Plus size={16} />
        </button>
      </form>
      <ul className="mt-3 space-y-1.5">
        {kids.map((c) => (
          <li key={c.id} className="flex items-center justify-between rounded-xl border border-line bg-black/20 px-3 py-2 text-[13px]">
            <span>{c.label}</span>
            <button aria-label="Delete" onClick={() => remove(c.id)} className="text-faint hover:text-text">
              <Trash2 size={13} />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {goal && (
          <button className="pill-btn px-3 py-1.5" onClick={() => remove(goal.id)}>
            Delete goal
          </button>
        )}
        <button className="pill-btn px-3 py-1.5" onClick={reset}>
          Reset map
        </button>
      </div>
    </Card>
  );
}

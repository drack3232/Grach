import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion, useMotionValue } from "framer-motion";
import { ArrowLeft, ChevronRight, CornerDownRight, Network, Plus, Trash2, X } from "lucide-react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Card } from "../components/Card";
import { useSettings } from "../state/settings";
import { registerPersist } from "../sync/registry";

/* ---------- store: one tree per year ---------- */

type XY = { x: number; y: number };
/** `parent: null` only for the root ("<year> Focus"). Any node can have children. */
type MapNode = { id: string; parent: string | null; label: string };
/** Dragged positions, per view (the node in the center) and node, as canvas fractions. */
type YearMap = { nodes: MapNode[]; pos: Record<string, Record<string, XY>> };

type MapsState = {
  byYear: Record<string, YearMap>;
  addNode: (year: number, parent: string, label: string) => void;
  removeNode: (year: number, id: string) => void;
  setPos: (year: number, view: string, id: string, p: XY) => void;
  resetYear: (year: number) => void;
};

export const ROOT = "root";
const uid = () => Math.random().toString(36).slice(2, 9);

const DEFAULT_TREE: [string, string, string[]][] = [
  ["gym", "Gym", ["3x a week", "Run 10k", "Sleep 8h"]],
  ["business", "Business", ["Launch MVP", "10 clients", "Hire help"]],
  ["travel", "Travel", ["Japan", "Weekend trips", "Passport"]],
  ["marriage", "Marriage", ["Plan wedding", "Date nights", "Save together"]],
  ["finance", "Finance", ["Emergency fund", "Invest monthly", "Cut debt"]],
];

const makeDefault = (): YearMap => ({
  nodes: [
    { id: ROOT, parent: null, label: "Focus" },
    ...DEFAULT_TREE.flatMap(([id, label, kids]) => [
      { id, parent: ROOT, label },
      ...kids.map((k, i) => ({ id: `${id}-${i}`, parent: id, label: k })),
    ]),
  ],
  pos: {},
});
/** Stable fallback for years that were never edited (keeps selectors referentially stable). */
const DEFAULT_MAP = makeDefault();

const withYear = (s: MapsState, year: number, f: (m: YearMap) => YearMap) => ({
  byYear: { ...s.byYear, [year]: f(s.byYear[year] ?? makeDefault()) },
});

const subtree = (nodes: MapNode[], id: string) => {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of nodes) if (n.parent && out.has(n.parent) && !out.has(n.id)) (out.add(n.id), (grew = true));
  }
  return out;
};

const useMaps = create<MapsState>()(
  persist(
    (set) => ({
      byYear: {},
      addNode: (year, parent, label) =>
        set((s) => withYear(s, year, (m) => ({ ...m, nodes: [...m.nodes, { id: uid(), parent, label }] }))),
      removeNode: (year, id) =>
        set((s) =>
          withYear(s, year, (m) => {
            if (id === ROOT) return m;
            const gone = subtree(m.nodes, id);
            return { ...m, nodes: m.nodes.filter((n) => !gone.has(n.id)) };
          }),
        ),
      setPos: (year, view, id, p) =>
        set((s) => withYear(s, year, (m) => ({ ...m, pos: { ...m.pos, [view]: { ...m.pos[view], [id]: p } } }))),
      resetYear: (year) => set((s) => ({ byYear: { ...s.byYear, [year]: makeDefault() } })),
    }),
    {
      name: "grach-maps",
      version: 1,
      // v0 had one flat map (goals + children) that was implicitly 2027: move it into byYear["2027"].
      migrate: (old, version) => {
        const o = old as {
          goals?: { id: string; label: string }[];
          children?: { id: string; parent: string; label: string }[];
          pos?: Record<string, XY>;
        };
        if (version === 0 && o?.goals) {
          const pos = { ...(o.pos ?? {}) };
          delete pos.focus;
          return {
            byYear: {
              2027: {
                nodes: [
                  { id: ROOT, parent: null, label: "Focus" },
                  ...o.goals.map((g) => ({ id: g.id, parent: ROOT, label: g.label })),
                  ...(o.children ?? []).map((c) => ({ id: c.id, parent: c.parent, label: c.label })),
                ],
                pos: { [ROOT]: pos },
              },
            },
          };
        }
        return old as MapsState;
      },
      partialize: (s) => ({ byYear: s.byYear }),
    },
  ),
);
registerPersist(useMaps);

/* ---------- layout ---------- */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Ring nodes sit on a circle (not a stretched ellipse) around the center, sized to the canvas.
function ringDefault(i: number, n: number, w: number, h: number): XY {
  const a = -Math.PI / 2 + (i / Math.max(n, 1)) * Math.PI * 2;
  // Far enough from the center bubble (~64px radius + pill), but still inside the canvas.
  const r = clamp(Math.min(w * 0.38, h * 0.38), Math.min(150, w / 2 - 64, h / 2 - 30), 340);
  // On tall, narrow canvases (phones) use the extra height instead of squeezing everything in.
  const ry = h > w * 1.3 ? clamp(h * 0.36, r, 340) : r;
  return { x: 0.5 + (Math.cos(a) * r) / w, y: 0.5 + (Math.sin(a) * ry) / h };
}

/** Positions (canvas fractions) for the center, its ring and the chips of each ring node. */
function layout(
  ring: MapNode[], chipsOf: (id: string) => MapNode[], pos: Record<string, XY>, size: { w: number; h: number },
) {
  const w = Math.max(1, size.w);
  const h = Math.max(1, size.h);
  const center = { x: 0.5, y: 0.5 };
  const out: Record<string, XY> = {};
  // Keep whole pills inside the canvas, also for spots saved in a wider window.
  const mx = Math.min(0.5, 58 / w);
  const my = Math.min(0.5, 26 / h);
  ring.forEach((g, i) => {
    const p = pos[g.id] ?? ringDefault(i, ring.length, w, h);
    out[g.id] = { x: clamp(p.x, mx, 1 - mx), y: clamp(p.y, my, 1 - my) };
  });

  const r = clamp(Math.min(w, h) * 0.2, 80, 140);
  const cx = center.x * w;
  const cy = center.y * h;
  for (const g of ring) {
    const kids = chipsOf(g.id);
    if (!kids.length) continue;
    const gx = out[g.id].x * w;
    const gy = out[g.id].y * h;
    const away = Math.atan2(gy - cy, gx - cx);
    // Chips must stay inside the canvas and off the center bubble and the other ring nodes.
    const others = ring.filter((o) => o.id !== g.id).map((o) => ({ x: out[o.id].x * w, y: out[o.id].y * h }));
    const fits = (q: XY) =>
      q.x > 62 && q.x < w - 62 && q.y > 22 && q.y < h - 22 &&
      Math.hypot(q.x - cx, q.y - cy) > 120 &&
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
    // First fan where every chip fits, else the one with the fewest misfits
    // (clamping to the edge instead would pile chips on top of each other).
    let placed = fan(away, r);
    let bestBad = Infinity;
    search: for (const dist of [r, r * 0.85, r * 1.3]) {
      for (const t of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
        const cand = fan(away + t, dist);
        const bad = cand.filter((q) => !fits(q)).length;
        if (bad < bestBad) [bestBad, placed] = [bad, cand];
        if (bad === 0) break search;
      }
    }
    kids.forEach((c, i) => {
      const q = placed[i];
      out[c.id] = pos[c.id] ?? { x: clamp(q.x, 62, w - 62) / w, y: clamp(q.y, 22, h - 22) / h };
    });
  }
  return { center, out };
}

/* ---------- screen ---------- */

export function Maps() {
  const year = useSettings((s) => s.year);
  const map = useMaps((s) => s.byYear[year]) ?? DEFAULT_MAP;
  // Navigation stack: ids from the root to the node in the center.
  const [path, setPath] = useState<string[]>([ROOT]);

  // A new year (or a deleted node) can leave the path pointing nowhere: fall back to its valid prefix.
  const valid = useMemo(() => {
    const ids = new Set(map.nodes.map((n) => n.id));
    const keep: string[] = [];
    for (const id of path) {
      if (!ids.has(id)) break;
      keep.push(id);
    }
    return keep.length ? keep : [ROOT];
  }, [path, map.nodes]);
  useEffect(() => setPath([ROOT]), [year]);

  const back = () => setPath((p) => (p.length > 1 ? p.slice(0, -1) : p));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === "Escape" && !(t && /^(INPUT|TEXTAREA)$/.test(t.tagName))) back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <main className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Canvas year={year} map={map} path={valid} onEnter={(id) => setPath([...valid, id])} onPath={setPath} onBack={back} />
      <SidePanel year={year} map={map} path={valid} onEnter={(id) => setPath([...valid, id])} onBack={back} />
    </main>
  );
}

const labelOf = (n: MapNode, year: number) => (n.id === ROOT ? `${year} Focus` : n.label);

function Canvas({
  year, map, path, onEnter, onPath, onBack,
}: {
  year: number;
  map: YearMap;
  path: string[];
  onEnter: (id: string) => void;
  onPath: (p: string[]) => void;
  onBack: () => void;
}) {
  const setPos = useMaps((s) => s.setPos);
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

  const view = path[path.length - 1];
  const byId = useMemo(() => new Map(map.nodes.map((n) => [n.id, n])), [map.nodes]);
  const kidsOf = useMemo(() => {
    const m = new Map<string, MapNode[]>();
    for (const n of map.nodes) if (n.parent) m.set(n.parent, [...(m.get(n.parent) ?? []), n]);
    return m;
  }, [map.nodes]);

  const focus = byId.get(view)!;
  const ring = kidsOf.get(view) ?? [];
  // Phones: no grandchild chips, they cannot fit; tap a node to go into it instead.
  const narrow = size.w < 640;
  const chipsOf = (id: string) => (narrow ? [] : kidsOf.get(id) ?? []);
  const viewPos = map.pos[view] ?? {};
  const { center, out } = useMemo(
    () => layout(ring, chipsOf, viewPos, size),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ring, kidsOf, viewPos, size, narrow],
  );

  const px = (id: string): XY => {
    const p = id === view ? center : out[id];
    const l = live[id];
    return { x: p.x * size.w + (l?.x ?? 0), y: p.y * size.h + (l?.y ?? 0) };
  };

  const basePx = (id: string): XY => {
    const p = id === view ? center : out[id];
    return { x: p.x * size.w, y: p.y * size.h };
  };

  const dragEnd = (id: string, dx: number, dy: number) => {
    const p = out[id];
    if (p) setPos(year, view, id, { x: clamp(p.x + dx / size.w, 0.05, 0.95), y: clamp(p.y + dy / size.h, 0.05, 0.95) });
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

  // One flat list keyed by node id: when a ring node becomes the center (or back), framer-motion
  // `layout` animates the same element from its old box to its new one.
  const visible: { node: MapNode; kind: Kind; parent?: string }[] = [
    { node: focus, kind: "focus" },
    ...ring.map((n) => ({ node: n, kind: "ring" as const })),
    ...ring.flatMap((g) => chipsOf(g.id).map((c) => ({ node: c, kind: "chip" as const, parent: g.id }))),
  ];

  return (
    <Card title={`${year} mind map`} icon={Network} meta="tap a node to open it · Esc to go back" className="lg:col-span-9">
      <div
        ref={ref}
        className="relative h-[600px] min-h-[460px] w-full overflow-hidden rounded-2xl border border-line bg-black/20 lg:h-[calc(100vh-196px)]"
        style={{ touchAction: "pan-y" }}
      >
        {/* Breadcrumbs + back */}
        <div className="absolute left-3 top-3 z-20 flex max-w-[calc(100%-24px)] items-center gap-2">
          <AnimatePresence>
            {path.length > 1 && (
              <motion.button
                key="back"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                onClick={onBack}
                className="pill-btn flex shrink-0 items-center gap-1.5 bg-ink-800/80 px-3 py-1.5 backdrop-blur"
                aria-label="Back"
              >
                <ArrowLeft size={13} /> Back
              </motion.button>
            )}
          </AnimatePresence>
          <nav className="meta flex min-w-0 items-center gap-1 overflow-x-auto whitespace-nowrap rounded-full border border-line bg-ink-800/70 px-3 py-1.5 backdrop-blur">
            {path.map((id, i) => {
              const n = byId.get(id);
              if (!n) return null;
              const last = i === path.length - 1;
              return (
                <span key={id} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight size={11} className="text-faint" />}
                  <button
                    disabled={last}
                    onClick={() => onPath(path.slice(0, i + 1))}
                    className={last ? "text-accent-soft" : "hover:text-text"}
                  >
                    {labelOf(n, year)}
                  </button>
                </span>
              );
            })}
          </nav>
        </div>

        {/* Lines re-mount per view so they fade in after the bubbles have moved. */}
        <svg key={view} className="pointer-events-none absolute inset-0" width={size.w} height={size.h}>
          <defs>
            <linearGradient id="mapLine" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={size.w} y2={size.h}>
              <stop offset="0" stopColor="#7b86f0" stopOpacity="0.7" />
              <stop offset="1" stopColor="#a7b0ff" stopOpacity="0.35" />
            </linearGradient>
          </defs>
          {ring.map((g) => (
            <motion.path
              key={g.id}
              d={curve(px(view), px(g.id))}
              fill="none"
              stroke="url(#mapLine)"
              strokeWidth={1.5}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.3 }}
            />
          ))}
          {visible
            .filter((v) => v.kind === "chip")
            .map((v) => (
              <motion.path
                key={v.node.id}
                d={curve(px(v.parent!), px(v.node.id))}
                fill="none"
                stroke="#7b86f0"
                strokeWidth={1}
                strokeDasharray="3 4"
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.55 }}
                transition={{ delay: 0.35, duration: 0.3 }}
              />
            ))}
        </svg>

          <AnimatePresence>
            {visible.map(({ node, kind, parent }) => (
              <Bubble
                key={node.id}
                id={node.id}
                at={basePx(node.id)}
                from={parent ? px(parent) : kind === "ring" ? px(view) : undefined}
                kind={kind}
                label={labelOf(node, year)}
                count={(kidsOf.get(node.id) ?? []).length}
                draggable={kind !== "focus"}
                onTap={() => {
                  if (kind === "ring") onEnter(node.id);
                  else if (kind === "chip" && parent) onPath([...path, parent, node.id]);
                }}
                onDrag={(dx, dy) => setLive((l) => ({ ...l, [node.id]: { x: dx, y: dy } }))}
                onEnd={dragEnd}
              />
            ))}
          </AnimatePresence>

        {ring.length === 0 && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="meta pointer-events-none absolute inset-x-0 bottom-6 text-center"
          >
            Nothing here yet. Add a branch in the side panel.
          </motion.p>
        )}
      </div>
    </Card>
  );
}

type Kind = "focus" | "ring" | "chip";

function Bubble({
  id, at, from, kind, label, count, draggable, onTap, onDrag, onEnd,
}: {
  id: string;
  at: XY;
  from?: XY;
  kind: Kind;
  label: string;
  count: number;
  draggable: boolean;
  onTap: () => void;
  onDrag: (dx: number, dy: number) => void;
  onEnd: (id: string, dx: number, dy: number) => void;
}) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const moved = useRef(false);
  // After a drop the bubble is already where the user left it: snap left/top instead of springing.
  const dropped = useRef(false);
  useEffect(() => {
    dropped.current = false;
  }, [at.x, at.y]);
  const spring = { type: "spring" as const, stiffness: 220, damping: 26 };

  const shape =
    kind === "focus"
      ? "size-[112px] sm:size-[136px] text-ink-950 font-bold"
      : kind === "ring"
        ? "px-3.5 py-2 text-xs sm:px-5 sm:py-3 sm:text-sm font-semibold border border-line-strong bg-ink-700/85 text-text hover:border-accent hover:shadow-glow"
        : "px-2.5 py-1 text-[11px] sm:text-xs border border-line-strong bg-ink-800/90 text-muted hover:text-text";

  return (
    // Zero-size box at the node's point, centered with flex. left/top spring-animate, so a ring
    // node glides into the center when opened (and back out on Back).
    <motion.div
      className="absolute flex size-0 items-center justify-center"
      style={{ zIndex: kind === "chip" ? 3 : kind === "ring" ? 4 : 2 }}
      initial={{ left: (from ?? at).x, top: (from ?? at).y }}
      animate={{ left: at.x, top: at.y }}
      transition={dropped.current ? { duration: 0 } : spring}
    >
      <motion.div
        initial={{ opacity: 0, scale: from ? 0.3 : 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.4, transition: { duration: 0.2 } }}
        transition={spring}
        className="shrink-0"
      >
        <motion.div
          drag={draggable}
          dragMomentum={false}
          dragElastic={0}
          style={{ x, y, touchAction: "none" }}
          onDragStart={() => (moved.current = true)}
          onDrag={() => onDrag(x.get(), y.get())}
          onDragEnd={() => {
            dropped.current = true;
            onEnd(id, x.get(), y.get());
            x.set(0);
            y.set(0);
            setTimeout(() => (moved.current = false), 0);
          }}
          onTap={() => {
            if (!moved.current) onTap();
          }}
          whileTap={kind === "focus" ? undefined : { scale: 0.95 }}
          className={kind === "focus" ? "cursor-default" : "cursor-pointer active:cursor-grabbing"}
        >
          {kind === "focus" ? (
            <div className="relative grid place-items-center">
              <motion.span
                className="absolute inset-0 rounded-full bg-accent"
                animate={{ scale: [1, 1.5, 1], opacity: [0.35, 0, 0.35] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              />
              <motion.div
                animate={{
                  boxShadow: ["0 0 30px rgb(123 134 240 / 0.45)", "0 0 70px rgb(123 134 240 / 0.8)", "0 0 30px rgb(123 134 240 / 0.45)"],
                }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                className={`relative grid place-items-center rounded-full text-center leading-tight ${shape}`}
                style={{ background: "radial-gradient(circle at 35% 30%, #c9cfff, #7b86f0 55%, #4a54c4)", borderRadius: 9999 }}
              >
                <span className="num px-3 text-[22px] sm:text-[28px]">
                  {label}
                </span>
              </motion.div>
            </div>
          ) : (
            <div
              className={`flex select-none items-center gap-1.5 whitespace-nowrap backdrop-blur transition-colors ${shape}`}
              style={{ borderRadius: 9999 }}
            >
              <span>{label}</span>
              {kind === "ring" && count > 0 && (
                <span className="meta grid min-w-4 place-items-center rounded-full bg-accent/25 px-1 text-[9px] text-accent-soft">
                  {count}
                </span>
              )}
            </div>
          )}
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

function SidePanel({
  year, map, path, onEnter, onBack,
}: {
  year: number;
  map: YearMap;
  path: string[];
  onEnter: (id: string) => void;
  onBack: () => void;
}) {
  const { addNode, removeNode, resetYear } = useMaps();
  const [text, setText] = useState("");
  const view = path[path.length - 1];
  const node = map.nodes.find((n) => n.id === view);
  const kids = useMemo(() => map.nodes.filter((n) => n.parent === view), [map.nodes, view]);
  const countOf = (id: string) => map.nodes.filter((n) => n.parent === id).length;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    addNode(year, view, t);
    setText("");
  };

  const title = node ? labelOf(node, year) : `${year} Focus`;
  return (
    <Card title={title} icon={Plus} meta={`${kids.length} ${kids.length === 1 ? "branch" : "branches"}`} className="lg:col-span-3">
      <p className="meta mb-3">
        {view === ROOT ? "Your big areas for the year. Tap one to open it." : "Break it down further, or open a branch."}
      </p>
      <form onSubmit={submit} className="flex gap-2">
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={view === ROOT ? "New goal..." : "New branch..."} />
        <button type="submit" className="pill-btn primary grid size-[42px] shrink-0 place-items-center" aria-label="Add">
          <Plus size={16} />
        </button>
      </form>
      <ul className="mt-3 space-y-1.5">
        <AnimatePresence initial={false}>
          {kids.map((c) => (
            <motion.li
              key={c.id}
              layout
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-2 rounded-xl border border-line bg-black/20 px-3 py-2 text-[13px]"
            >
              <button onClick={() => onEnter(c.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-accent-soft">
                <CornerDownRight size={12} className="shrink-0 text-faint" />
                <span className="truncate">{c.label}</span>
                {countOf(c.id) > 0 && <span className="meta">{countOf(c.id)}</span>}
              </button>
              <button aria-label={`Delete ${c.label}`} onClick={() => removeNode(year, c.id)} className="text-faint hover:text-text">
                <Trash2 size={13} />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        {view !== ROOT && (
          <>
            <button className="pill-btn flex items-center gap-1.5 px-3 py-1.5" onClick={onBack}>
              <ArrowLeft size={12} /> Back
            </button>
            <button
              className="pill-btn flex items-center gap-1.5 px-3 py-1.5"
              onClick={() => {
                onBack();
                removeNode(year, view);
              }}
            >
              <X size={12} /> Delete “{node?.label}”
            </button>
          </>
        )}
        <button className="pill-btn px-3 py-1.5" onClick={() => resetYear(year)}>
          Reset {year} map
        </button>
      </div>
    </Card>
  );
}

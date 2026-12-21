import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, FileText, NotebookPen, Pin, PinOff, Plus, Search, Trash2 } from "lucide-react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { registerPersist } from "../sync/registry";

type Note = { id: string; title: string; body: string; pinned: boolean; updated: number };

type NotesState = {
  notes: Note[];
  selected: string | null;
  add: () => void;
  update: (id: string, patch: Partial<Pick<Note, "title" | "body">>) => void;
  togglePin: (id: string) => void;
  remove: (id: string) => void;
  select: (id: string | null) => void;
};

const uid = () => Math.random().toString(36).slice(2, 10);
const DAY = 86_400_000;

const seed = (): Note[] => {
  const now = Date.now();
  return [
    {
      id: uid(), title: "Ideas for 2027 #goals", pinned: true, updated: now - 2 * 3_600_000,
      body: "Ideas for 2027 #goals\nRun a half marathon\nLaunch the side project\nSave three months of expenses",
    },
    {
      id: uid(), title: "Book list #reading", pinned: false, updated: now - DAY,
      body: "Book list #reading\nAtomic Habits\nThe Pragmatic Programmer\nDeep Work",
    },
    {
      id: uid(), title: "Trip to Lisbon #travel", pinned: false, updated: now - 4 * DAY,
      body: "Trip to Lisbon #travel\nBook flights in March\nTram 28, Alfama, Belem\nPastel de nata, obviously",
    },
  ];
};

const useNotes = create<NotesState>()(
  persist(
    (set) => ({
      notes: seed(),
      selected: null,
      add: () =>
        set((s) => {
          const n: Note = { id: uid(), title: "", body: "", pinned: false, updated: Date.now() };
          return { notes: [n, ...s.notes], selected: n.id };
        }),
      update: (id, patch) =>
        set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updated: Date.now() } : n)) })),
      togglePin: (id) => set((s) => ({ notes: s.notes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)) })),
      remove: (id) =>
        set((s) => ({ notes: s.notes.filter((n) => n.id !== id), selected: s.selected === id ? null : s.selected })),
      select: (id) => set({ selected: id }),
    }),
    { name: "grach-notes" },
  ),
);
registerPersist(useNotes);

const TAG_RE = /#([\p{L}\p{N}_-]+)/gu;
const tagsOf = (n: Note) => Array.from(new Set(Array.from(`${n.title}\n${n.body}`.matchAll(TAG_RE), (m) => m[1].toLowerCase())));
const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

function relative(ts: number) {
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(ts).toLocaleDateString("en", { month: "short", day: "numeric" });
}

export function Notes() {
  const selected = useNotes((s) => s.selected);
  return (
    <main className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className={`lg:col-span-4 ${selected ? "hidden lg:block" : ""}`}>
        <ListCard />
      </div>
      <div className={`lg:col-span-8 ${selected ? "" : "hidden lg:block"}`}>
        <EditorCard />
      </div>
    </main>
  );
}

function ListCard() {
  const notes = useNotes((s) => s.notes);
  const selected = useNotes((s) => s.selected);
  const add = useNotes((s) => s.add);
  const select = useNotes((s) => s.select);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);

  const allTags = useMemo(() => Array.from(new Set(notes.flatMap(tagsOf))).sort(), [notes]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return notes
      .filter((n) => (!tag || tagsOf(n).includes(tag)) && (!needle || `${n.title}\n${n.body}`.toLowerCase().includes(needle)))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
  }, [notes, q, tag]);

  return (
    <section className="card flex flex-col">
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-md bg-white/5 text-accent-soft">
            <NotebookPen size={13} />
          </span>
          <h2 className="label">Notes</h2>
        </div>
        <span className="meta">{notes.length} total</span>
      </header>

      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
        <input className="input !pl-9" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {allTags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {allTags.map((t) => (
            <button
              key={t}
              onClick={() => setTag(tag === t ? null : t)}
              className={`pill-btn px-2.5 py-1 !text-[11px] ${tag === t ? "primary" : "text-muted"}`}
            >
              #{t}
            </button>
          ))}
        </div>
      )}

      <button onClick={add} className="pill-btn primary mt-3 flex items-center justify-center gap-1.5 px-4 py-2 font-bold">
        <Plus size={14} /> New note
      </button>

      <ul className="mt-3 flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
        <AnimatePresence initial={false}>
          {visible.map((n) => {
            const snippet = n.body.split("\n").slice(1).join(" ").trim();
            const active = n.id === selected;
            return (
              <motion.li
                key={n.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <button
                  onClick={() => select(n.id)}
                  className={`w-full rounded-2xl border p-3 text-left transition-colors ${
                    active
                      ? "border-accent bg-accent/10 shadow-glow"
                      : "border-line bg-black/20 hover:border-line-strong"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {n.pinned && <Pin size={12} className="shrink-0 text-cream" />}
                    <span className="truncate text-[13px] font-semibold">{n.title.trim() || "Untitled"}</span>
                  </div>
                  <div className="meta mt-1 truncate">
                    {relative(n.updated)}
                    {snippet ? ` · ${snippet}` : ""}
                  </div>
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
        {visible.length === 0 && <li className="meta py-6 text-center">No notes match.</li>}
      </ul>
    </section>
  );
}

function EditorCard() {
  const note = useNotes((s) => s.notes.find((n) => n.id === s.selected));
  const update = useNotes((s) => s.update);
  const togglePin = useNotes((s) => s.togglePin);
  const remove = useNotes((s) => s.remove);
  const select = useNotes((s) => s.select);

  if (!note) {
    return (
      <section className="card grid min-h-[320px] place-items-center text-center">
        <div>
          <span className="mx-auto grid size-10 place-items-center rounded-xl bg-white/5 text-accent-soft">
            <FileText size={18} />
          </span>
          <p className="mt-3 text-sm font-semibold">No note selected</p>
          <p className="meta mt-1">Pick a note or create a new one.</p>
        </div>
      </section>
    );
  }

  const words = wordCount(note.body) + wordCount(note.title);

  return (
    <motion.section key={note.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="card flex flex-col">
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => select(null)}
            aria-label="Back"
            className="pill-btn grid size-7 place-items-center lg:hidden"
          >
            <ArrowLeft size={13} />
          </button>
          <span className="grid size-6 place-items-center rounded-md bg-white/5 text-accent-soft">
            <FileText size={13} />
          </span>
          <h2 className="label">Editor</h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => togglePin(note.id)}
            aria-pressed={note.pinned}
            aria-label={note.pinned ? "Unpin" : "Pin"}
            className={`pill-btn grid size-8 place-items-center ${note.pinned ? "!border-cream/60 text-cream" : "text-muted"}`}
          >
            {note.pinned ? <PinOff size={14} /> : <Pin size={14} />}
          </button>
          <button
            onClick={() => remove(note.id)}
            aria-label="Delete note"
            className="pill-btn grid size-8 place-items-center text-muted hover:!text-red-300"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </header>

      <input
        className="input !bg-transparent !px-0 !text-2xl font-bold !border-transparent focus:!border-transparent"
        placeholder="Title"
        value={note.title}
        onChange={(e) => update(note.id, { title: e.target.value })}
      />
      <textarea
        className="input mt-2 min-h-[320px] resize-y leading-relaxed"
        placeholder="Start writing. Use #tags to organise."
        value={note.body}
        onChange={(e) => update(note.id, { body: e.target.value })}
      />
      <div className="meta mt-3">
        saved · {words} {words === 1 ? "word" : "words"}
      </div>
    </motion.section>
  );
}

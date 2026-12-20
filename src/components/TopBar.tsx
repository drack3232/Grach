import { useSettings } from "../state/settings";
import { CalendarDays, CalendarRange, Network, NotebookPen, Sun, User, Sparkles } from "lucide-react";

export type Tab = "today" | "week" | "year" | "maps" | "notes" | "me";

const TABS: { id: Tab; label: string; icon: typeof Sun }[] = [
  { id: "today", label: "Today", icon: Sun },
  { id: "week", label: "Week", icon: CalendarDays },
  { id: "year", label: "year", icon: CalendarRange },
  { id: "maps", label: "Maps", icon: Network },
  { id: "notes", label: "Notes", icon: NotebookPen },
  { id: "me", label: "Me", icon: User },
];

export function TopBar({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const year = useSettings((s) => s.year);
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <span className="grid size-7 place-items-center rounded-lg bg-accent/20 text-accent-soft">
          <Sparkles size={15} />
        </span>
        <span className="label text-[12px]">Not another planner</span>
      </div>
      <nav className="flex gap-1 overflow-x-auto rounded-full border border-line bg-black/30 p-1">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = id === tab;
          return (
            <button
              key={id}
              onClick={() => onTab(id)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[12px] transition-colors ${
                active
                  ? "bg-cream text-ink-950 shadow-[0_0_18px_rgb(242_226_160/0.45)]"
                  : "text-muted hover:text-text"
              }`}
            >
              <Icon size={13} />
              {id === "year" ? String(year) : label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}

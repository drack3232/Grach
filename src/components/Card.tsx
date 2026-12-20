import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function Card({
  title,
  icon: Icon,
  meta,
  className = "",
  children,
}: {
  title: string;
  icon: LucideIcon;
  meta?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`card flex flex-col ${className}`}>
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-md bg-white/5 text-accent-soft">
            <Icon size={13} />
          </span>
          <h2 className="label">{title}</h2>
        </div>
        {meta && <span className="meta">{meta}</span>}
      </header>
      {children}
    </section>
  );
}

export function CheckCircle({ done, onClick }: { done: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={done}
      className={`grid size-[18px] shrink-0 place-items-center rounded-full border transition-all ${
        done ? "border-accent bg-accent shadow-glow" : "border-line-strong hover:border-accent"
      }`}
    >
      {done && <span className="size-1.5 rounded-full bg-ink-950" />}
    </button>
  );
}

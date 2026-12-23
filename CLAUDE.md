# Grach

Cross-platform planner. The UI must match the reference video 1:1 (dark glass dashboard).

## Stack
- React 19 + TypeScript + Vite, Tailwind CSS v4 (tokens in `src/styles.css` `@theme`)
- Framer Motion for animation, lucide-react icons, Zustand (persisted to localStorage for now)
- Tauri 2 wraps it for Windows, macOS, Linux, iOS and Android (`src-tauri/`)

## Commands
- `npm run dev` web only, `npm run tauri dev` desktop window
- `npm run build` type check + production build
- Mobile: `npm run tauri android init` / `npm run tauri ios init`, then `... android dev` / `... ios dev`

## Style rules
- Background near-black navy `ink-950` with soft periwinkle radial glows
- Every block is a `.card`: dark gradient, 1px `line` border, radius 22px, inner top highlight
- Card header: small icon tile + `.label` (mono, uppercase, letter-spaced), meta text right in `.meta`
- Big numbers use `.num` (Bebas Neue, condensed), with the unit smaller and `text-muted` ("3/8", "4.5h")
- Accent `#7b86f0` for progress, active state and primary buttons, with `shadow-glow`
- Active nav pill is cream `#f2e2a0` with dark text
- Body text Inter, 13px; secondary text JetBrains Mono 10px

## Screens (from the video)
- Today: done (`src/screens/Today.tsx`): shows one day (default = real today, rolls over at midnight/on focus; ‹ › / date picker to plan any day). Per-day data in `days[YYYY-MM-DD]` (water, sleep, move, pages, mood, energy, habits, anytime todos, one line); timed plan items are Week blocks for that date (`addPlan` parses "gym 7am 1h"). Store `grach-planner` v1 migrates the old single-day fields
- Week: done (`src/screens/Week.tsx`): 7 day columns 6am-midnight, dnd-kit drag between days/times (15 min snap), bottom-edge resize, click = done, quick add ("gym wed 7am 1h"), Unscheduled inbox
- Year (tab label = selected year): done (`src/screens/Year.tsx`): year switcher ‹ year › (global `useSettings().year` in `src/state/settings.ts`, store `grach-settings`), countdown hero, goals, Life wheel radar with 8 sliders, day grid (leap years handled); all data kept per year, old data migrated to 2027
- Maps: done (`src/screens/Maps.tsx`): per-year tree of nodes; clicking any node animates it into the center and its children become the new ring; breadcrumbs, Back button and Esc go up; side card adds/deletes nodes at the current level
- Notes: done (`src/screens/Notes.tsx`): searchable list with #tag filters and pins, autosaving editor; own store `grach-notes`
- Me: done (`src/screens/Me.tsx`): profile, weekly stats from the main store, goals, settings (export/reset data), about; own store `grach-me`

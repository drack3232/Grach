import { useState } from "react";
import { TopBar, type Tab } from "./components/TopBar";
import { Today } from "./screens/Today";
import { Week } from "./screens/Week";

export default function App() {
  const [tab, setTab] = useState<Tab>("today");

  return (
    <div className="mx-auto min-h-full max-w-[1280px] px-4 pb-10 pt-[max(16px,env(safe-area-inset-top))] sm:px-6">
      <TopBar tab={tab} onTab={setTab} />
      {tab === "today" ? (
        <Today />
      ) : tab === "week" ? (
        <Week />
      ) : (
        <div className="card mt-6 grid h-80 place-items-center">
          <span className="label text-muted">Coming soon</span>
        </div>
      )}
    </div>
  );
}

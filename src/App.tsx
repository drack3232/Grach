import { useState, type ReactNode } from "react";
import { TopBar, type Tab } from "./components/TopBar";
import { Today } from "./screens/Today";
import { Week } from "./screens/Week";
import { Year } from "./screens/Year";
import { Maps } from "./screens/Maps";
import { Notes } from "./screens/Notes";
import { Me } from "./screens/Me";

const SCREENS: Record<Tab, () => ReactNode> = {
  today: () => <Today />,
  week: () => <Week />,
  year: () => <Year />,
  maps: () => <Maps />,
  notes: () => <Notes />,
  me: () => <Me />,
};

export default function App() {
  const [tab, setTab] = useState<Tab>("today");

  return (
    <div className="mx-auto min-h-full max-w-[1600px] px-4 pb-10 pt-[max(16px,env(safe-area-inset-top))] sm:px-6">
      <TopBar tab={tab} onTab={setTab} />
      {SCREENS[tab]()}
    </div>
  );
}

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { registerPersist } from "../sync/registry";

/** The year the 2027 / Maps screens are planning for. Default: the coming year. */
export const DEFAULT_YEAR = 2027;
export const MIN_YEAR = 2000;
export const MAX_YEAR = 2100;

type Settings = {
  year: number;
  setYear: (y: number) => void;
};

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      year: DEFAULT_YEAR,
      setYear: (y) => set({ year: Math.min(MAX_YEAR, Math.max(MIN_YEAR, Math.round(y))) }),
    }),
    { name: "grach-settings" },
  ),
);
registerPersist(useSettings);

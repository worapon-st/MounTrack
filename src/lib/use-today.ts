import { useSyncExternalStore } from "react";
import { todayKey } from "./calendar";

/** The app can stay open past midnight, so the day is looked at again every minute. */
const watch = (notify: () => void) => {
  const timer = setInterval(notify, 60_000);
  return () => clearInterval(timer);
};

export function useToday(): string {
  return useSyncExternalStore(watch, todayKey);
}

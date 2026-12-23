import { queryOptions } from "@tanstack/react-query";
import { api, type Settings, type Theme } from "@/api";
import { useSaved } from "@/features/data/use-saved";

export const settingsQuery = queryOptions({ queryKey: ["settings"], queryFn: api.settings.load });

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export function useSettings() {
  const { query, change, saveError } = useSaved(settingsQuery, api.settings.save);
  return {
    query,
    saveError,
    change: (patch: Partial<Settings>) => {
      if (patch.theme) applyTheme(patch.theme);
      change((settings) => ({ ...settings, ...patch }));
    },
  };
}

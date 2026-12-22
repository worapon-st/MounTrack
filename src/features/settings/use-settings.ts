import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Settings, type Theme } from "@/api";

export const settingsQuery = queryOptions({ queryKey: ["settings"], queryFn: api.settings.load });

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export function useSettings() {
  const client = useQueryClient();
  const query = useQuery(settingsQuery);
  const save = useMutation({ mutationFn: api.settings.save, scope: { id: "settings" } });

  function change(patch: Partial<Settings>) {
    const current = client.getQueryData(settingsQuery.queryKey);
    if (!current) return;
    const next = { ...current, ...patch };
    client.setQueryData(settingsQuery.queryKey, next);
    applyTheme(next.theme);
    save.mutate(next);
  }

  return { query, change, saveError: save.error };
}

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type OpenTabs } from "@/api";
import { withDefault } from "./tabs";

export const tabsQuery = queryOptions({
  queryKey: ["tabs"],
  queryFn: async () => withDefault(await api.tabs.load()),
});

/** The open tabs. A change shows at once and is saved in order behind it. */
export function useTabs() {
  const client = useQueryClient();
  const query = useQuery(tabsQuery);
  const save = useMutation({ mutationFn: api.tabs.save, scope: { id: "tabs" } });

  function change(update: (open: OpenTabs) => OpenTabs) {
    const next = update(client.getQueryData(tabsQuery.queryKey) ?? withDefault({ tabs: [], active: 0 }));
    client.setQueryData(tabsQuery.queryKey, next);
    save.mutate(next);
  }

  return { query, change, saveError: save.error };
}

import { useMutation, useQuery, useQueryClient, type QueryKey, type UseQueryOptions } from "@tanstack/react-query";
import type { AppError } from "@/api";

type Options<T, K extends QueryKey> = UseQueryOptions<T, AppError, T, K> & { queryKey: K };

/** Something about the window that is saved whole. A change shows at once and is saved in order behind it. */
export function useSaved<T, K extends QueryKey>(options: Options<T, K>, save: (value: T) => Promise<void>) {
  const client = useQueryClient();
  const query = useQuery(options);
  const saving = useMutation({ mutationFn: save, scope: { id: options.queryKey.join() } });

  function change(update: (value: T) => T) {
    const current = client.getQueryData<T>(options.queryKey);
    if (current === undefined) return;
    const next = update(current);
    client.setQueryData<T>(options.queryKey, next);
    saving.mutate(next);
  }

  return { query, change, saveError: saving.error };
}

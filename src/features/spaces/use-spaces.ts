import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api";

export const spacesQuery = queryOptions({ queryKey: ["spaces"], queryFn: api.spaces.list });

export function useSpaces() {
  return useQuery(spacesQuery);
}

export function useCreateSpace() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.spaces.create,
    onSuccess: (space) => {
      client.setQueryData(spacesQuery.queryKey, (spaces) => [...(spaces ?? []), space]);
    },
  });
}

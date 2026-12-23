import { queryOptions } from "@tanstack/react-query";
import { api } from "@/api";
import { useSaved } from "@/features/data/use-saved";
import { withDefault } from "./tabs";

const tabsQuery = queryOptions({ queryKey: ["tabs"], queryFn: async () => withDefault(await api.tabs.load()) });
const favouritesQuery = queryOptions({ queryKey: ["favourites"], queryFn: api.favourites.load });

export const useTabs = () => useSaved(tabsQuery, api.tabs.save);
export const useFavourites = () => useSaved(favouritesQuery, api.favourites.save);

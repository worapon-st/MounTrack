import type { Api } from "./contract";
import { createFakeApi } from "./fake";
import { realApi } from "./real";

// The mode is fixed at build time, so the shipped app contains no fake.
export const api: Api =
  import.meta.env.MODE === "fake" || import.meta.env.MODE === "test"
    ? createFakeApi(new URLSearchParams(location.search).get("scenario") ?? undefined)
    : realApi;

export type * from "./types.gen";

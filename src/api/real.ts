import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Api } from "./contract";

export const realApi: Api = {
  spaces: {
    list: () => invoke("list_spaces"),
    create: (name) => invoke("create_space", { name }),
  },
  tabs: {
    load: () => invoke("load_tabs"),
    save: (open) => invoke("save_tabs", { open }),
  },
  settings: {
    load: () => invoke("load_settings"),
    save: (settings) => invoke("save_settings", { settings }),
  },
  window: {
    show: () => getCurrentWindow().show(),
    minimize: () => getCurrentWindow().minimize(),
    toggleMaximize: () => getCurrentWindow().toggleMaximize(),
    close: () => getCurrentWindow().close(),
  },
};

import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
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
  backups: {
    status: () => invoke("backup_status"),
    make: () => invoke("back_up"),
    chooseFolder: async () => {
      const folder = await open({ directory: true, title: "Choose a folder for backups" });
      return folder === null ? null : invoke("choose_backup_folder", { folder });
    },
    useDefaultFolder: () => invoke("choose_backup_folder", { folder: null }),
    chooseFile: () => open({ title: "Choose a backup", filters: [{ name: "Workbench backup", extensions: ["db"] }] }),
    restore: (path) => invoke("restore_backup", { path }),
  },
  window: {
    show: () => getCurrentWindow().show(),
    minimize: () => getCurrentWindow().minimize(),
    toggleMaximize: () => getCurrentWindow().toggleMaximize(),
    close: () => getCurrentWindow().close(),
  },
};

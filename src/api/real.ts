import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Api } from "./contract";
import type { AiEvent, Delta } from "./types.gen";

export const realApi: Api = {
  load: {
    structure: () => invoke("load_structure"),
    tasks: () => invoke("load_tasks"),
    task: (id) => invoke("load_task_detail", { id }),
    changes: (item) => invoke("load_changes", { item }),
    timeline: (task) => invoke("load_timeline", { task }),
    progress: (item) => invoke("load_progress", { item }),
    trash: () => invoke("load_trash"),
    doc: (id) => invoke("load_doc", { id }),
    versions: (id) => invoke("load_doc_versions", { id }),
    backlinks: (item) => invoke("load_backlinks", { item }),
    links: () => invoke("load_links"),
    time: (from, to) => invoke("load_time", { from, to }),
    messages: (wanted) => invoke("load_messages", { wanted }),
  },
  search: (text) => invoke("search", { text }),
  files: {
    export: async () => {
      const folder = await open({ directory: true, title: "Choose where to put the export" });
      return folder === null ? null : invoke("export_files", { folder });
    },
  },
  write: (action) => invoke("write", { action }),
  undo: () => invoke("undo"),
  redo: () => invoke("redo"),
  tabs: {
    load: () => invoke("load_tabs"),
    save: (open) => invoke("save_tabs", { open }),
  },
  favourites: {
    load: () => invoke("load_favourites"),
    save: (favourites) => invoke("save_favourites", { favourites }),
  },
  settings: {
    load: () => invoke("load_settings"),
    save: (settings) => invoke("save_settings", { settings }),
  },
  capture: {
    problem: () => invoke("capture_key_problem"),
    changeKey: (to) => invoke("change_capture_key", { to }),
    hide: () => getCurrentWindow().hide(),
    onWritten: (listener) => {
      const listening = getCurrentWindow().listen<Delta>("captured", ({ payload }) => listener(payload));
      return () => void listening.then((stop) => stop());
    },
  },
  ai: {
    server: (place, model) => invoke("load_ai_server", { place, model }),
    saveKey: (model, key) => invoke("save_ai_key", { model, key }),
    models: (place, model) => invoke("find_ai_models", { place, model }),
    conversations: () => invoke("load_conversations"),
    runs: (wanted) => invoke("load_runs", { wanted }),
    suggestions: (wanted) => invoke("load_suggestions", { wanted }),
    ask: (request) => invoke("ask_agent", { request }),
    steer: (id, order) => invoke("steer_run", { id, order }),
    onEvent: (listener) => {
      const listening = getCurrentWindow().listen<AiEvent>("agent", ({ payload }) => listener(payload));
      return () => void listening.then((stop) => stop());
    },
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
  openUrl: (url) => openUrl(url),
  window: {
    show: () => getCurrentWindow().show(),
    minimize: () => getCurrentWindow().minimize(),
    toggleMaximize: () => getCurrentWindow().toggleMaximize(),
    close: () => getCurrentWindow().close(),
    beforeClose: (work) => {
      const listening = getCurrentWindow().onCloseRequested(work);
      return () => void listening.then((stop) => stop());
    },
  },
};

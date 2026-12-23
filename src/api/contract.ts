import type {
  Action,
  AppError,
  BackupStatus,
  ChangeLine,
  Delta,
  ItemRef,
  OpenTabs,
  Reverted,
  Settings,
  Structure,
  TabTarget,
  Task,
  TaskDetail,
  TrashItem,
} from "./types.gen";

/** Everything the UI can ask of the app. Failures reject with an `AppError`. */
export interface Api {
  load: {
    /** Spaces, folders, lists and everything else except tasks. */
    structure(): Promise<Structure>;
    tasks(): Promise<Task[]>;
    task(id: string): Promise<TaskDetail>;
    /** The last things that happened to the tasks of a folder or a list. */
    changes(item: ItemRef): Promise<ChangeLine[]>;
    trash(): Promise<TrashItem[]>;
  };
  /** The only way to change my data. UI code goes through `features/data`. */
  write(action: Action): Promise<Delta>;
  /** Null when there is nothing to take back. */
  undo(): Promise<Reverted | null>;
  redo(): Promise<Reverted | null>;
  tabs: {
    load(): Promise<OpenTabs>;
    save(open: OpenTabs): Promise<void>;
  };
  favourites: {
    load(): Promise<TabTarget[]>;
    save(favourites: TabTarget[]): Promise<void>;
  };
  settings: {
    load(): Promise<Settings>;
    save(settings: Settings): Promise<void>;
  };
  backups: {
    status(): Promise<BackupStatus>;
    make(): Promise<BackupStatus>;
    /** Asks for a folder. The answer is null when I cancel. */
    chooseFolder(): Promise<BackupStatus | null>;
    useDefaultFolder(): Promise<BackupStatus>;
    /** Asks for a backup file. The answer is null when I cancel. */
    chooseFile(): Promise<string | null>;
    /** Replaces all data. Every query is out of date after it. */
    restore(path: string): Promise<void>;
  };
  /** Opens a web or mail address in the program the system uses for it. */
  openUrl(url: string): Promise<void>;
  window: {
    show(): Promise<void>;
    minimize(): Promise<void>;
    toggleMaximize(): Promise<void>;
    close(): Promise<void>;
    /** The window waits for this before it goes, whatever asked it to close. It must not fail. Answers with a way to stop. */
    beforeClose(work: () => Promise<void>): () => void;
  };
}

declare module "@tanstack/react-query" {
  interface Register {
    defaultError: AppError;
  }
}

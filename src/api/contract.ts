import type { AppError, BackupStatus, OpenTabs, Settings, Space } from "./types.gen";

/** Everything the UI can ask of the app. Failures reject with an `AppError`. */
export interface Api {
  spaces: {
    list(): Promise<Space[]>;
    create(name: string): Promise<Space>;
  };
  tabs: {
    load(): Promise<OpenTabs>;
    save(open: OpenTabs): Promise<void>;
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
  window: {
    show(): Promise<void>;
    minimize(): Promise<void>;
    toggleMaximize(): Promise<void>;
    close(): Promise<void>;
  };
}

declare module "@tanstack/react-query" {
  interface Register {
    defaultError: AppError;
  }
}

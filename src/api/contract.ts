import type { AppError, OpenTabs, Settings, Space } from "./types.gen";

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

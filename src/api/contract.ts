import type {
  Action,
  AgentRun,
  AiConversation,
  AiEvent,
  AiModel,
  AiPlace,
  AiRequest,
  AiServer,
  AppError,
  Backlink,
  BackupStatus,
  ChangeLine,
  Delta,
  DocDetail,
  DocVersion,
  Exported,
  ItemRef,
  Link,
  MessageQuery,
  Messages,
  OpenTabs,
  ProgressDay,
  Reverted,
  RunOrder,
  RunQuery,
  SearchHit,
  Settings,
  Structure,
  Suggestion,
  SuggestionQuery,
  TabTarget,
  Task,
  TaskDetail,
  TimeEntry,
  TimelineEntry,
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
    /** The comments and changes of a task, the oldest first. */
    timeline(task: string): Promise<TimelineEntry[]>;
    /** How many tasks a folder or a list had, by the end of every day on which that changed. */
    progress(item: ItemRef): Promise<ProgressDay[]>;
    trash(): Promise<TrashItem[]>;
    doc(id: string): Promise<DocDetail>;
    /** Older texts of a doc, the newest first. */
    versions(id: string): Promise<DocVersion[]>;
    /** Tasks and docs whose text links to this one, and the notes that became it. */
    backlinks(item: ItemRef): Promise<Backlink[]>;
    /** Every link there is, for the graph. */
    links(): Promise<Link[]>;
    /** The time tracked between two moments, with every entry that has a part in it. */
    time(from: string, to: string): Promise<TimeEntry[]>;
    /** The newest notes to myself, in the order they were written. */
    messages(wanted: MessageQuery): Promise<Messages>;
  };
  /** Finds words in titles, descriptions, docs and notes. Thai needs no spaces. */
  search(text: string): Promise<SearchHit[]>;
  files: {
    /** Writes everything as Markdown into a new folder inside the one I choose. Null when I cancel. */
    export(): Promise<Exported | null>;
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
  /** The small window over other programs, and the key that opens it. */
  capture: {
    /** Why the key does not work, or null. The first call turns the key on. */
    problem(): Promise<string | null>;
    /** Such as `Ctrl+Alt+KeyN`, or empty for no key. Rejects when another program has it. Saving it is up to the caller. */
    changeKey(to: string): Promise<void>;
    hide(): Promise<void>;
    /** Hears about what was written in that window. Answers with a way to stop. */
    onWritten(listener: (delta: Delta) => void): () => void;
  };
  /** The assistant. Its changes come through `write`, as `approve` and `reject`. */
  ai: {
    /** Where a model is, and whether its address is right. This asks nothing over the network. */
    server(place: AiPlace, model: AiModel): Promise<AiServer>;
    /** Keeps the key of a server in the keychain of the system. Empty takes it away. It never comes back out. */
    saveKey(model: AiModel, key: string): Promise<void>;
    /** Asks the server for the names of its models. */
    models(place: AiPlace, model: AiModel): Promise<string[]>;
    /** The newest first. */
    conversations(): Promise<AiConversation[]>;
    /** The newest runs, the oldest of them first. */
    runs(wanted: RunQuery): Promise<AgentRun[]>;
    suggestions(wanted: SuggestionQuery): Promise<Suggestion[]>;
    /** Puts a request in the queue. One runs at a time. */
    ask(request: AiRequest): Promise<AgentRun>;
    steer(run: string, order: RunOrder): Promise<AgentRun>;
    /** Hears about what the agent does. Answers with a way to stop. */
    onEvent(listener: (event: AiEvent) => void): () => void;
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

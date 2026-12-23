import type { Api } from "./contract";
import type { AppError, Backup, BackupStatus, OpenTabs, Settings, Space } from "./types.gen";

const LONG_NAME =
  "Everything about moving the old workshop into the new building, including the electrics, the benches and who has which key";

/** Starting data for UI tests, chosen with `?scenario=` in the address. */
const scenarios: Record<string, { names?: string[]; delay?: number; failLoad?: boolean; failCreate?: boolean; failSave?: boolean }> = {
  empty: {},
  demo: { names: ["Personal", "Home"] },
  stress: {
    names: [LONG_NAME, "เขียนคู่มือการสำรองข้อมูลและกู้คืนน้ำหนักที่เปลี่ยนไป", ...Array.from({ length: 198 }, (_, i) => `Space ${i + 3}`)],
  },
  slow: { names: ["Personal"], delay: 900 },
  broken: { failLoad: true },
  "refuse-create": { failCreate: true },
  "refuse-save": { names: ["Personal"], failSave: true },
};

export function createFakeApi(scenario = "empty"): Api {
  const { names = [], delay = 0, failCreate = false, failSave = false } = scenarios[scenario] ?? {};
  let { failLoad = false } = scenarios[scenario] ?? {};
  const backups = fakeBackups(scenario);
  let made = 0;
  const newSpace = (name: string): Space => {
    const at = new Date().toISOString();
    made += 1;
    return { id: `space-${made}`, name, sortKey: String(made).padStart(6, "0"), createdAt: at, updatedAt: at };
  };
  const spaces = names.map(newSpace);
  let open: OpenTabs = { tabs: [], active: 0 };
  let settings: Settings = { theme: "dark", sidebarCollapsed: false };

  const answer = async <T>(value: () => T, fails = false): Promise<T> => {
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    if (fails) return refuse({ kind: "storage", message: "The database refused the change. The disk is full." });
    return structuredClone(value());
  };

  return {
    spaces: {
      list: () => answer(() => spaces, failLoad),
      create: (name) => {
        const clean = name.trim().replace(/\s+/g, " ");
        if (!clean) return refuse({ kind: "invalid", message: "Give the space a name." });
        return answer(() => {
          const space = newSpace(clean);
          spaces.push(space);
          return space;
        }, failCreate);
      },
    },
    tabs: {
      load: () => answer(() => open, failLoad),
      save: (next) => answer(() => void (open = structuredClone(next)), failSave),
    },
    settings: {
      load: () => answer(() => settings, failLoad),
      save: (next) => answer(() => void (settings = structuredClone(next)), failSave),
    },
    backups: {
      status: () => answer(() => backups),
      make: () =>
        answer(() => {
          backups.backups.unshift(fakeBackup(new Date(), "automatic"));
          return backups;
        }, failSave),
      chooseFolder: () => answer(() => Object.assign(backups, { folder: "E:\\Backups", isDefaultFolder: false, problem: null })),
      useDefaultFolder: () => answer(() => Object.assign(backups, { folder: HOME, isDefaultFolder: true, problem: null })),
      chooseFile: () => answer(() => "E:\\Backups\\workbench.db"),
      restore: () => answer(() => void (failLoad = false), failSave),
    },
    window: {
      show: () => answer(() => undefined),
      minimize: () => answer(() => undefined),
      toggleMaximize: () => answer(() => undefined),
      close: () => answer(() => undefined),
    },
  };
}

const HOME = "C:\\Users\\me\\AppData\\Roaming\\app.workbench.desktop\\backups";

function fakeBackup(at: Date, reason: Backup["reason"]): Backup {
  return { path: `${HOME}\\workbench-${at.toISOString()}-${reason}.db`, madeAt: at.toISOString(), reason, bytes: 1_840_000 };
}

function fakeBackups(scenario: string): BackupStatus {
  const at = (daysAgo: number, hour: number) => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour);
  };
  return {
    folder: HOME,
    isDefaultFolder: true,
    problem: scenario === "stress" ? "A backup could not be saved in E:\\Backups. The device is not ready. The copy was saved in the default folder instead." : null,
    backups: [
      fakeBackup(at(0, 0), "automatic"),
      fakeBackup(at(1, 8), "beforeUpdate"),
      fakeBackup(at(1, 8), "automatic"),
      fakeBackup(at(9, 21), "beforeRestore"),
    ],
  };
}

/** Tauri rejects with the plain error object, so the fake does too. */
function refuse(error: AppError): Promise<never> {
  return Promise.reject(error);
}

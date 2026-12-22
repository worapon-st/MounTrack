import type { Api } from "./contract";
import type { AppError, OpenTabs, Settings, Space } from "./types.gen";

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
  "refuse-save": { failSave: true },
};

export function createFakeApi(scenario = "empty"): Api {
  const { names = [], delay = 0, failLoad = false, failCreate = false, failSave = false } = scenarios[scenario] ?? {};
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
    window: {
      show: () => answer(() => undefined),
      minimize: () => answer(() => undefined),
      toggleMaximize: () => answer(() => undefined),
      close: () => answer(() => undefined),
    },
  };
}

/** Tauri rejects with the plain error object, so the fake does too. */
function refuse(error: AppError): Promise<never> {
  return Promise.reject(error);
}

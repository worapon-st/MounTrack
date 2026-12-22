// Runs cargo inside src-tauri, so npm scripts work from the project root.
import { spawnSync } from "node:child_process";

const { status } = spawnSync("cargo", process.argv.slice(2), { cwd: "src-tauri", stdio: "inherit" });
process.exit(status ?? 1);

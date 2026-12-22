// Runs every check. Independent ones run side by side. Clippy and the Rust tests
// share a build lock, so they take turns.
import { spawn } from "node:child_process";

const lanes = [
  [["types", "npx tsc"]],
  [["lint", "npx eslint . --max-warnings 0"]],
  [["unit tests", "npx vitest run"]],
  [
    ["rust format", "cargo fmt --check", "src-tauri"],
    ["clippy", "cargo clippy --quiet --all-targets", "src-tauri"],
    ["rust tests", "cargo test --quiet", "src-tauri"],
  ],
];

function run([name, command, cwd]) {
  const started = performance.now();
  return new Promise((resolve) => {
    let output = "";
    const child = spawn(command, { cwd, shell: true, env: { ...process.env, FORCE_COLOR: "1" } });
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (code) => {
      const seconds = ((performance.now() - started) / 1000).toFixed(1);
      console.log(`${code === 0 ? "pass" : "FAIL"}  ${name} (${seconds}s)`);
      if (code !== 0) console.log(output.trimEnd());
      resolve(code === 0);
    });
  });
}

const results = await Promise.all(
  lanes.map(async (lane) => {
    let ok = true;
    for (const step of lane) ok = (await run(step)) && ok;
    return ok;
  }),
);
process.exit(results.every(Boolean) ? 0 : 1);

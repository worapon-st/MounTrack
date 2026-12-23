# Workbench (working name)

A local-first, single-user project manager: ClickUp-style tasks, Trello-style board, Linear-style speed, Notion-style docs, Obsidian-style links. Full requirements are in `SPEC.md`. Read the sections that matter for the current task before planning. For any UI work, also read `DESIGN.md` and open the matching picture in `reference/`.

## Fixed decisions (ask before changing)

- Desktop app, one computer. No accounts, no server, no sync, no telemetry.
- Tauri 2, React, TypeScript (strict), Vite, Tailwind, shadcn/ui on Radix primitives.
- Dark theme by default, light theme available. Tokens, type and motion come from `DESIGN.md`.
- SQLite is the source of truth, owned by the Rust side (`rusqlite`, bundled). Markdown is an export format and the storage format of doc bodies.
- The app works fully offline. The only network calls are to the AI provider the user chose in Settings.

## Architecture rules

- UI code never runs SQL and never calls `invoke` directly. It uses the typed functions in `src/api/`.
- `src/api/` has a real implementation (Tauri commands) and an in-memory fake for UI tests.
- Every write goes through one Rust service layer, which does validation, the transaction, the activity log entry and search indexing together. The AI assistant uses the same layer.
- Generate TypeScript types from the Rust types. Do not hand-copy them.
- Schema changes are new numbered migrations. Never edit a migration that has been committed.
- IDs are UUIDv7. Timestamps are stored in UTC. A date without a time (due date) is stored as `YYYY-MM-DD` and never converted between time zones.
- Delete means move to Trash (`deleted_at`). Only "Empty Trash" removes rows.
- Manual ordering uses fractional sort keys, not renumbering.

## Design rules

- Use the tokens in `DESIGN.md`. No raw colours in components.
- Agent blue and dashed borders mean "suggestion, not approved yet" and nothing else.
- `reference/apps/` shows other companies' apps. Take only what `DESIGN.md` section 2 lists. Never copy their logos, names or artwork, and never ship those pictures in the app.

## Code and dependencies

- Small files, one responsibility each. Organise by feature: `src/features/<name>/`.
- Ask before adding a dependency that is not listed here or in `SPEC.md`. Say what it does and its license. MIT, Apache-2.0 or ISC only (OFL for fonts).
- Check the current documentation before using a library API you are not sure of.

## Commands

Create these in Phase 0 and keep this list correct:

- `npm run tauri dev` : run the app
- `npm run check` : typecheck, lint, Vitest, `cargo fmt`, `cargo clippy`, `cargo test`
- `npm run e2e` : Playwright against the UI with the fake API. Saves a picture of every screen in `shots/`. With `E2E_URL=http://localhost:1430` it uses a running `npm run dev:fake` instead of building
- `npm run e2e:app` : builds the real app and proves data, drag order, links and a running timer survive a restart, that exported links lead to a file, that the agent (with a stand-in for Ollama, `scripts/fake-ollama.mjs`) writes nothing before approval, stops at once and is shown as stopped after a restart, and that the capture key works over another program (so leave the keyboard alone while it runs). It uses a temporary folder. `-- --no-build` skips the build, but only when nothing ran `npm run check` since. `-- --only=<name>` runs one scenario
- `npm run seed` : fill a separate development database, `.dev-data/seed`, with 10,000 tasks
- `npm run measure` : builds the release app and times it with a copy of that data against section 8 of `SPEC.md`. `-- --no-build` skips the build
- `npm run types` : regenerate `src/api/types.gen.ts` after changing a Rust type
- `npm run dev:fake` : the UI alone in a browser at port 1430. Add `?scenario=stress` for hard data, or `?scenario=agent` for waiting suggestions

## How to work

1. Plan first. List the files you will touch and how you will verify the result. Wait for my approval.
2. Build one vertical slice at a time: migration, service, command, UI, test.
3. A slice is done only when `npm run check` passes and you have tried the feature. Tell me what you could not verify.
4. Commit after each working slice.
5. Never point tests or the seed script at my real database.
6. If the spec is unclear or two requirements conflict, ask. Give your recommended answer.

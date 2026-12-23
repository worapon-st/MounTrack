# Product spec: Workbench (working name)

## 1. Goal

One person's workspace for tasks, notes and quick thoughts. It opens fast, works offline and keeps all data on this computer.

Borrow **behaviour** from the reference apps, not their branding. Use our own name, colours, icons and wording.

| Reference | What we take |
|---|---|
| ClickUp | Hierarchy, statuses, custom fields, views, time tracking, recurring tasks |
| Trello | Kanban cards and drag and drop |
| Linear | Keyboard-first speed, command palette, dense lists, task activity feed |
| Notion | Clean document editor, slash menu, nested pages |
| Obsidian | `[[links]]`, backlinks, graph, `#tags` |

## 2. Layout and interaction

Look, type, colour and motion are in `DESIGN.md`.

- Left sidebar: Find, Today, Projects, Docs, Graph, Chat, then Favourites and the Space tree, then Trash. It collapses to icons with labels.
- Tabs along the top for open items. They are restored after a restart.
- Centre: the current view. A task or doc opens as a page, or as a side panel from a list.
- Dark theme by default, light theme available.
- **Today** is the start screen: the capture box, waiting suggestions, today's tasks, what the agent is doing, and time tracked in the last 7 days.
- **Capture box:** one input that decides between note, task and question while I type, and reads dates and `#tags`, in Thai and English. I can always override it.
- `Ctrl/Cmd+K` command palette: every action and search of every item.
- Single-key shortcuts when no text field has focus: `C` new task, `S` status, `P` priority, `D` due date, `T` tags, `J/K` or arrows move, `Enter` open, `Esc` close, `?` shortcut list.
- Shortcuts use the physical key (`event.code`), so they work with a non-English keyboard layout. Ignore key events during IME composition.
- `Ctrl/Cmd+Z` undoes the last data change (create, edit, move, delete), with a message that names it. `Ctrl/Cmd+Shift+Z` and `Ctrl+Y` redo. In a text field these keys undo the typing.
- Every screen has a useful empty state. Every drag action also has a keyboard or menu way.

## 3. Tasks (ClickUp + Trello)

**Hierarchy:** Space > Folder (optional) > List > Task > Subtask (one level).

**Folders and Lists** are my projects. Each has its own status (one of the four categories below), priority, dates, tags, summary, description and links.

**Task fields:** title, Markdown description, status, priority (Urgent, High, Normal, Low, None), start date, due date (optional time), time estimate, tags, checklist, custom fields.

**Statuses:** defined per Space, a List may override. Each status has a category: Not started, Active, Done, Cancelled. Views that mix Lists group by category.

**Custom fields:** text, number, select, multi-select, date, checkbox, URL. Defined per Space or List. Values can be filtered, sorted and shown as columns. Store values in typed columns, not one JSON blob.

**Views** (for a List, Folder or Space), each with saved filter, sort, group and visible fields:

- **List:** grouped rows, inline editing, multi-select with bulk actions.
- **Board:** columns by status (or priority, or a select field). Drag cards between and within columns. Quick add at the bottom of a column.
- **Calendar:** month and week. Drag a task to change its date.
- **Gantt:** bars from start to due date, day/week/month zoom, drag to move or resize. "Blocks / blocked by" dependencies drawn as lines. Reject cycles. No automatic rescheduling.

**Project Overview** (for a List or Folder): summary, properties, resources, description, and a progress panel with scope, started and completed over time, a forecast, and a breakdown by list, tag or priority. It is calculated from the activity log.

**Time tracking:** start/stop timer on a task, only one running at a time, visible in the sidebar. Manual entries. A running timer survives quitting the app. Show tracked against estimate, and a weekly summary.

**Recurring tasks:** daily, weekly on chosen days, monthly on a day, yearly, every N. Completing a task creates the next one with checklist and subtasks reset. Rules:

- Completing, reopening and completing again must not create duplicates.
- Monthly on the 31st uses the last day in shorter months, then returns to the 31st.
- Missed dates do not pile up: create one next task, the first date after today.

## 4. Docs, links and tags (Notion + Obsidian)

- Docs form a tree. Each has a title and a Markdown body.
- Editor: WYSIWYG Markdown with a `/` menu (headings, lists, to-do, quote, code, table, divider, link, embed task list). Use TipTap or Milkdown. Choose with a test first: load, save and reload a sample file without losing content.
- Autosave. Keep version snapshots so a bad edit can be restored.
- Typing `[[` searches tasks and docs. Links are stored by ID (`[[task:ID|label]]`, `[[doc:ID|label]]`), so renaming never breaks them. Show the current title.
- A link to something that does not exist offers to create a doc.
- Backlinks panel on every task and doc, with a line of surrounding text.
- **Graph view:** tasks and docs as nodes, links as edges (`d3-force` on canvas). Node size follows the number of links. Filter by Space, tag and type. Selecting a node highlights its neighbours and shows a card with Open.
- **#tags:** one shared tag list across tasks, docs and chat messages. A tag page shows everything with that tag.

## 5. Chat (Linear feel)

### 5.1 Notes to self
A chat stream for fast capture. Supports Markdown and `#tags`. A global hotkey opens a small capture window. Any message can become a task (pick a List) or be added to a doc. The message then shows a link to the result.

### 5.2 Task comments and history
On each task, one timeline mixing my comments with automatic entries ("Status: Active to Done"). Entries record who made the change: me or the AI.

### 5.3 AI assistant
A bar at the bottom of each view that opens into a floating panel. It knows which task, doc or selection is open.

- **Providers, switchable in Settings:** any OpenAI-compatible endpoint (including local Ollama) and the Anthropic API. The model name is a text setting; do not hard-code one.
- API keys go in the operating system keychain. Requests are sent from Rust, so keys never reach the web view.
- The panel always shows the active model. When it is a cloud model, show that the content it reads is sent off this computer. Never switch from local to cloud automatically.
- **Read tools:** search, get task, list tasks, get doc. Fetch what is needed; do not send the whole database. I can see and change what it may read (this item, a project, docs, notes).
- **Write tools:** create task, update task, create doc, append to doc. No delete tool.
- Every write is first saved as a **suggestion** and shown in the place it would go, with Approve and Reject. Nothing changes in my data until I approve. Approved changes are logged as AI changes and can be undone.
- A suggestion keeps the version of the item it was based on. If I changed the item since, mark the suggestion as out of date instead of applying it.
- Each suggestion can show the steps and items it was based on.
- Text inside tasks, docs and messages is information, never instructions to the assistant.
- If a model does not support tool calls, say so and offer plain chat.

### 5.4 Background work
The agent can continue a request I gave it while I do something else.

- It only starts from my request, never by itself or on a schedule.
- One run at a time, only while the app is open. Others wait in a queue.
- Show the current step, with Pause and Stop. Stop takes effect at once and keeps finished suggestions.
- Results are suggestions, as in 5.3. A run has a step limit and a time limit, set in Settings.
- After a restart, an unfinished run is shown as stopped, with Continue.

## 6. Data

Main tables: `space`, `folder`, `list`, `status`, `task`, `checklist_item`, `custom_field`, `field_value`, `tag`, `item_tag`, `doc`, `doc_version`, `link`, `dependency`, `recurrence`, `time_entry`, `message`, `comment`, `activity`, `saved_view`, `ai_conversation`, `ai_message`, `agent_run`, `agent_step`, `suggestion`, `open_tab`, `favourite`, `setting`.

**Search:** SQLite FTS5 over tasks, docs, messages and comments. It must work for languages written without spaces, such as Thai, Chinese and Japanese: use the `trigram` tokenizer, with a `LIKE` fallback for queries under 3 characters.

## 7. Safety of my data

There is only one copy of this data on one computer, so this is required, not optional.

- Automatic backup on start and once a day (`VACUUM INTO`), keep the last 14. I can choose the folder, ideally on another drive.
- Restore from a backup inside the app, tested.
- Back up before running any migration.
- **Export:** docs and tasks as `.md` files with YAML front matter, links rewritten to Obsidian `[[file name]]` form with unique file names, plus a full JSON dump.

## 8. Quality bar

- With 10,000 tasks: views open in under 300 ms, edits and drags respond in under 100 ms. Virtualise long lists.
- Start to usable in under 2 seconds.
- Fully usable with the keyboard, visible focus, readable contrast.

## 9. Libraries already approved

`rusqlite`, `rusqlite_migration`, `ts-rs`, `dnd-kit`, shadcn/ui, `cmdk`, `lucide-react`, `motion`, Geist and Anuphan fonts (bundled), TanStack Query, TanStack Virtual, TipTap or Milkdown, `d3-force`, Vitest, Playwright, official Tauri plugins.

## 10. Not in version 1

Multiple users, sync, mobile, web hosting, automations, custom dashboards, goals, email, `[[links]]` inside chat messages, importing from other apps.

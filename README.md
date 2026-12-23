<p align="center">
  <img src="src-tauri/icons/icon.svg" width="96" alt="A mountain with two peaks" />
</p>

<h1 align="center">MounTrack</h1>

<p align="center">
  A project manager for one person. It works offline, answers the keyboard at once,<br />
  and keeps everything on your own computer.
</p>

![A project as a board, with columns for To do, In progress, Review and Done](docs/screenshots/board.png)

MounTrack is a desktop app for Windows. There are no accounts, no server, no sync and no telemetry. The window still shows the working name, Workbench.

> **Status:** early development. Tasks, boards, docs, links, search, planning, time tracking and notes work. The AI assistant is not built yet, and there is no installer to download.

## What it does today

- **Organise:** spaces, folders, lists, tasks and subtasks, with your own statuses, tags and custom fields.
- **Four views of the same work:** a board with drag and drop, a grouped list you can edit in place, a calendar by month or week, and a timeline. Each has filters, sorting and saved views, and a date you drag in one is the same in all.
- **Plan:** on the timeline, bars move and resize by days, and lines show which task waits for which. A circle of tasks that wait for each other is refused, and nothing is rescheduled behind your back.
- **Repeating tasks:** every few days, weeks, months or years, on the days you choose. Finishing one makes the next.
- **Time:** one timer that goes on while the app is closed, time added by hand, the total against the estimate, and a summary of every week.
- **Progress:** how a project grew and got done over time, where its due dates lead, and how far each list, tag or priority is.
- **Tasks:** priority, start and due dates, estimate, description, subtasks and a checklist, beside the view or in a tab of their own.
- **Docs:** a tree of pages with headings, lists, to-dos, tables and code, stored as Markdown. They save themselves, and older versions can be brought back.
- **Links:** type `[[` to link to a task or a doc. A link shows the name the item has now, and every item shows what links to it. The graph draws all of it.
- **Search:** finds words in titles and texts, also in languages without spaces, such as Thai.
- **Export:** every doc and task as a Markdown file with links in Obsidian's form, plus all data as JSON.
- **Today:** what is due or overdue, in one place.
- **Quick capture:** type a line, in Thai or English, and it says whether that is a note or a task, and finds the day, the time, the priority and the tags in it. You can change each of them before you save. `Ctrl` `Alt` `N` opens the same field over any other program, while MounTrack is running.
- **Notes to self:** the Chat page is for short notes with `#tags`. A note can become a task or be added to a doc, and each links to the other.
- **Activity:** every task has one list with your comments and what was changed, in the order it happened.
- **Keyboard first:** a whole project can be run without the mouse.
- **Hard to lose work:** undo and redo for every change, a Trash, and automatic backups you can restore inside the app.
- **Thai and English**, in dark and light.

## Screenshots

**A list, with a task open beside it**

![Tasks in a list grouped by status, with one task open in a panel on the right](docs/screenshots/list-and-task.png)

**A project's overview**

![The overview of a project with its properties, next task and description, and a chart of its progress](docs/screenshots/overview.png)

**The timeline, with tasks that wait for others**

![Tasks as bars over the days of December, with lines from a task to the ones that wait for it](docs/screenshots/timeline.png)

**The calendar**

![A month with tasks on the days they are due](docs/screenshots/calendar.png)

**A task with its activity**

![The activity of a task, where comments stand between the changes of its status, dates and subtasks](docs/screenshots/task-activity.png)

**Notes to self**

![Notes under the day they were written, with their tags and the task or doc they became](docs/screenshots/chat.png)

**A doc, with what links to it**

![A doc with a linked task, a list and a block of code, and on the right the items that link to it](docs/screenshots/doc.png)

**The graph**

![Docs as dots, tasks as rings and tags as squares, with the links of one doc highlighted](docs/screenshots/graph.png)

**Find: every task, doc, place and action**

![The Find window with matching actions and tasks for the letters "do"](docs/screenshots/find.png)

**The light theme**

![The same board in the light theme](docs/screenshots/board-light.png)

## Keys

| Key | What it does |
|---|---|
| `Ctrl` `K` | Find a task, a doc, a place, an action or words in a text |
| `N` | Write a note or a task on Today |
| `Ctrl` `Alt` `N` | The same from any program. Change these keys in Settings |
| `C` | New task (`Shift` `C` for a comment on this one) |
| `J` / `K` or arrows | Next or previous task |
| `Enter` | Open beside the view (`Ctrl` `Enter` for a tab) |
| `S` `P` `D` `T` | Set status, priority, due date, tags |
| `M` | Move to another list |
| `X` | Select, to change several tasks at once |
| `R` `W` | Repeat a task, start or stop its timer |
| `B` | Set what a task is blocked by (`Shift` `B` for what it blocks) |
| `Ctrl` arrows | Move the task: up, down, to the next column, or to another day |
| `Ctrl` `Shift` `←` `→` | On the timeline, end a day earlier or later |
| `1` to `5` | Overview, Board, List, Calendar, Timeline |
| `PgUp` `PgDn` `Home` | Earlier days, later days, today |
| `F` | Filter |
| `[[` and `/` in a text | Link to a task or a doc, or add a heading, a list or a table |
| `Ctrl` `Z` | Undo the last change (`Ctrl` `Shift` `Z` to redo) |
| `?` | Show every shortcut |

Keys go by their place on the keyboard, so they also work with a Thai layout.

## Run it

You need [Node.js](https://nodejs.org), [Rust](https://rustup.rs) and the [Tauri requirements for Windows](https://v2.tauri.app/start/prerequisites/). It is developed with Node 24 and Rust 1.99, and has only been tried on Windows 11.

```sh
git clone https://github.com/worapon-st/MounTrack.git
cd MounTrack
npm ci
npm run tauri dev
```

To look at the interface alone, with made-up data in a browser, run `npm run dev:fake` and open http://localhost:1430.

## Your data

Everything is in one SQLite file, `workbench.db`. The built app keeps it in `%APPDATA%\app.workbench.desktop`. When you run it from the source, it is in `.dev-data/app` in the project folder.

A backup is made at every start, once a day, and before the database changes shape. The last 14 are kept in a `backups` folder beside the file, or in another folder you choose in Settings.

## Speed

Typical times with 10,000 tasks, in a release build on a laptop with 8 processor threads and 8 GB of memory:

| | Measured | Limit |
|---|---|---|
| Start until usable | 1.3 s, or 1.8 s when memory is short | 2 s |
| Open any view | 22 to 79 ms | 300 ms |
| Open a task with 100 comments | 96 ms | 300 ms |
| Edit, undo, or drop a card or a bar | 43 to 72 ms | 100 ms |
| Keep a note, or write a comment | 61 to 85 ms | 100 ms |
| Search every text | 14 to 66 ms | |

## Develop

| Command | What it does |
|---|---|
| `npm run check` | Types, lint, unit tests, Rust format, Clippy and Rust tests |
| `npm run e2e` | Browser tests of the interface, with a picture of every screen (uses Microsoft Edge) |
| `npm run e2e:app` | Builds the real app and proves that data, links and a running timer survive a restart, and that the capture keys work over another program |
| `npm run seed` | Makes a separate test database with 10,000 tasks |
| `npm run measure` | Times the release build with that data |

It is built with Tauri 2, Rust and SQLite, and React, TypeScript and Tailwind CSS. The interface never touches the database: every change goes through one Rust service that checks it, saves it and logs it.

[SPEC.md](SPEC.md) says what the app should do, and [DESIGN.md](DESIGN.md) how it should look.

## What comes next

An AI assistant whose changes wait for your approval.

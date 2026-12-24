# MounTrack at a glance

Checked against the code at commit `9083a7f` (24 December 2026). The app window still shows the working name, Workbench.

## 1. Features

Green is built and tested. Yellow is built, but not yet tried with the real thing. Red is not done. Grey is left out of version 1 on purpose.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 460, "nodeSpacing": 14, "rankSpacing": 40}}}%%
flowchart LR
  app(["MounTrack"])

  app --> organise["Organise"]
  app --> views["Views"]
  app --> plan["Plan and time"]
  app --> docs["Docs and links"]
  app --> capture["Capture and notes"]
  app --> agent["AI agent"]
  app --> safety["Safety of data"]
  app --> comfort["Speed and comfort"]
  app --> open["Still open"]

  organise --> organise1["Spaces, folders, lists, tasks, subtasks<br/>Statuses, priorities, tags, custom fields<br/>Checklists, estimates, start and due dates"]:::done
  views --> views1["Board, List, Calendar, Timeline, Overview<br/>Filter, sort, group, saved views<br/>Drag and drop, changing many tasks at once"]:::done
  plan --> plan1["Dependencies, circles refused<br/>Repeating tasks<br/>Timer, manual time, weekly summary<br/>Progress chart with forecast"]:::done
  docs --> docs1["Doc tree and Markdown editor<br/>Older versions of a doc<br/>Links, backlinks, graph, tag pages<br/>Full-text search, also in Thai"]:::done
  capture --> capture1["Capture box in Thai and English<br/>Ctrl+Alt+N window over other programs<br/>Notes to self, note to task or doc<br/>Comments and history on a task"]:::done
  agent --> agent1["Suggestions with Approve and Reject<br/>Choice of what the agent may read<br/>Background queue, Pause, Stop, Continue"]:::done
  agent --> agent2["Real Ollama model<br/>Real cloud provider<br/>Key in Windows Credential Manager"]:::untried
  safety --> safety1["Undo, redo, Trash<br/>Automatic backups and restore<br/>Markdown and JSON export"]:::done
  safety --> safety2["Opening the export in Obsidian"]:::untried
  comfort --> comfort1["Ctrl+K palette and shortcuts<br/>Tabs, favourites, Today page<br/>Dark and light theme<br/>10,000 tasks within the speed limits"]:::done

  open --> open1["Installer built, tried and published<br/>One name: MounTrack or Workbench<br/>License file"]:::todo
  open --> open2["Accounts, sync, mobile, web<br/>Automations, dashboards, goals, email<br/>Import from other apps<br/>Item links inside chat notes"]:::out

  classDef done fill:#d9f2e3,stroke:#2f8f5b,color:#0f3d25,text-align:left
  classDef untried fill:#fdf0c9,stroke:#b98a12,color:#4a3703,text-align:left
  classDef todo fill:#fbdcd9,stroke:#c0453a,color:#561a15,text-align:left
  classDef out fill:#e6e6e9,stroke:#8a8a93,color:#33333a,text-align:left
```

## 2. Technology stack

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 320, "nodeSpacing": 20, "rankSpacing": 30}}}%%
flowchart TB
  subgraph ui["Interface, in the web view"]
    direction LR
    react["React 19<br/>TypeScript 6, strict"]
    look["Tailwind CSS 4<br/>Radix UI, cmdk, lucide, motion<br/>Geist and Anuphan fonts"]
    state["TanStack Query 5<br/>TanStack Virtual 3"]
    special["Milkdown 7: editor<br/>d3-force 3: graph<br/>dnd-kit 6: drag and drop"]
    react ~~~ look ~~~ state ~~~ special
  end

  subgraph shell["Desktop shell"]
    direction LR
    tauri["Tauri 2<br/>windows and commands"]
    plugins["Tauri plugins<br/>dialog, opener, global-shortcut"]
    types["ts-rs 12<br/>TypeScript types from Rust types"]
    tauri ~~~ plugins ~~~ types
  end

  subgraph core["Core, in Rust"]
    direction LR
    service["Service layer<br/>Rust edition 2024, serde, uuid v7"]
    ai["AI client<br/>reqwest, tokio"]
    keys["Key storage<br/>keyring"]
    service ~~~ ai ~~~ keys
  end

  subgraph data["Data on this computer"]
    direction LR
    sqlite[("SQLite<br/>rusqlite 0.43, bundled")]
    fts["FTS5 search<br/>trigram index"]
    migrations["10 numbered migrations<br/>rusqlite_migration"]
    sqlite ~~~ fts ~~~ migrations
  end

  subgraph dev["Build and test tools, for every layer"]
    direction LR
    build["Vite 8<br/>ESLint, Clippy, rustfmt"]
    test["Vitest 5, cargo test<br/>Playwright: browser and real app"]
    build ~~~ test
  end

  ui --> shell --> core --> data
  data ~~~ dev

  classDef box fill:#eef1f6,stroke:#66758f,color:#1c2636
  class react,look,state,special,tauri,plugins,types,service,ai,keys,sqlite,fts,migrations,build,test box
  classDef group fill:#f8f9fb,stroke:#a9b3c4,color:#1c2636
  class ui,shell,core,data,dev group
```

## 3. Architecture

The interface never touches the database. Every change to tasks, docs and notes goes through one service layer, also when the agent suggested it.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 300}}}%%
flowchart TB
  me(["Me"])

  subgraph web["Web view: React and TypeScript"]
    main["Main window<br/>src/features"]
    small["Capture window<br/>Ctrl+Alt+N"]
    cache["Query cache and writer<br/>shows a change at once"]
    api{{"Typed API<br/>src/api"}}
    fake["In-memory fake<br/>for browser tests only"]
  end

  subgraph rust["Rust process: src-tauri"]
    commands["Tauri commands<br/>thin adapters"]
    service["Service layer<br/>checks, transaction, activity log,<br/>undo, links, search index"]
    engine["Agent engine<br/>one run at a time, with a queue<br/>read tools and suggestions"]
    files["Backup, restore, export"]
  end

  subgraph disk["This computer"]
    db[("workbench.db<br/>SQLite")]
    backups[("Last 14 backups")]
    exported["Export folder<br/>Markdown and JSON"]
    keychain["Windows Credential<br/>Manager"]
    ollama["Ollama<br/>local model"]
  end

  cloud["Cloud model<br/>Anthropic or OpenAI-compatible<br/>only if I choose it"]

  me --> main
  me --> small
  main --> cache
  small --> cache
  cache --> api
  api -.->|"tests"| fake
  api -->|"invoke"| commands
  commands --> service
  commands -->|"ask, pause, stop"| engine
  commands --> files
  engine -->|"reads, saves suggestions"| service
  engine -.->|"events: text and steps"| main
  service --> db
  files --> db
  files --> backups
  files --> exported
  engine -->|"API key"| keychain
  engine --> ollama
  engine -->|"HTTPS"| cloud

  classDef box fill:#eef1f6,stroke:#66758f,color:#1c2636
  classDef key fill:#d9f2e3,stroke:#2f8f5b,color:#0f3d25
  classDef outside fill:#fdf0c9,stroke:#b98a12,color:#4a3703
  class main,small,cache,api,fake,commands,engine,files,db,backups,exported,keychain,ollama box
  class service key
  class cloud outside
  classDef group fill:#f8f9fb,stroke:#a9b3c4,color:#1c2636
  class web,rust,disk group
```

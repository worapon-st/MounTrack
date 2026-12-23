// Generated from Rust by `npm run types`. Do not edit.

export type ErrorKind = "invalid" | "storage";

export type AppError = { kind: ErrorKind, message: string, };

export type BackupReason = "automatic" | "beforeUpdate" | "beforeRestore";

export type Backup = { path: string, madeAt: string, reason: BackupReason, bytes: number, };

export type BackupStatus = { folder: string, isDefaultFolder: boolean, 
/**
 * Why the last backup is missing or went to another folder.
 */
problem: string | null, 
/**
 * Newest first.
 */
backups: Array<Backup>, };

export type ItemKind = "space" | "folder" | "list" | "status" | "task" | "checklistItem" | "tag" | "field" | "fieldOption" | "resource" | "view" | "doc" | "timeEntry" | "message" | "comment" | "suggestion" | "conversation";

export type ItemRef = { kind: ItemKind, id: string, };

export type StatusCategory = "notStarted" | "active" | "done" | "cancelled";

export type Priority = "urgent" | "high" | "normal" | "low" | "none";

export type FieldType = "text" | "number" | "select" | "multiSelect" | "date" | "checkbox" | "url";

export type FieldValue = boolean | number | string | Array<string>;

export type Space = { id: string, name: string, sortKey: string, createdAt: string, };

export type Project = { summary: string, description: string, status: StatusCategory | null, priority: Priority, startDate: string | null, dueDate: string | null, 
/**
 * Tag ids.
 */
tags: Array<string>, };

export type Folder = { id: string, spaceId: string, name: string, sortKey: string, project: Project, };

export type List = { id: string, spaceId: string, folderId: string | null, name: string, sortKey: string, project: Project, };

export type Status = { id: string, spaceId: string, listId: string | null, name: string, category: StatusCategory, sortKey: string, };

export type Tag = { id: string, name: string, };

export type FieldOption = { id: string, name: string, sortKey: string, };

export type Field = { id: string, spaceId: string, listId: string | null, name: string, type: FieldType, options: Array<FieldOption>, sortKey: string, };

export type Resource = { id: string, item: ItemRef, name: string, url: string, sortKey: string, };

export type Layout = "list" | "board" | "calendar" | "timeline";

export type FilterTest = "is" | "isNot" | "contains" | "before" | "after" | "less" | "greater" | "empty" | "notEmpty";

export type Filter = { by: string, test: FilterTest, values: Array<string>, };

export type Sort = { by: string, descending: boolean, };

export type ViewConfig = { filters: Array<Filter>, sort: Sort | null, group: string | null, 
/**
 * The properties shown on every row or card.
 */
show: Array<string>, };

export type SavedView = { id: string, scope: ItemRef, layout: Layout, name: string | null, config: ViewConfig, sortKey: string, };

export type Doc = { id: string, parentId: string | null, title: string, sortKey: string, 
/**
 * Tag ids.
 */
tags: Array<string>, };

export type DocDetail = { 
/**
 * Markdown. A link is `[[task:ID|label]]` or `[[doc:ID|label]]`.
 */
body: string, updatedAt: string, };

export type DocEdit = { "set": "title", "to": string } | { "set": "body", "to": string } | { "set": "parent", "to": string | null } | { "set": "addTag", "to": string } | { "set": "removeTag", "to": string };

export type DocVersion = { id: string, 
/**
 * When it was replaced.
 */
until: string, body: string, };

export type Backlink = { from: ItemRef, title: string, 
/**
 * The line with the link in it.
 */
text: string, };

export type Link = { from: ItemRef, to: ItemRef, };

export type SearchHit = { item: ItemRef, title: string, 
/**
 * The text around what was found, or nothing when only the title has it.
 */
text: string, };

export type Message = { id: string, 
/**
 * Markdown, with the `#tags` where I wrote them.
 */
body: string, 
/**
 * Tag ids.
 */
tags: Array<string>, 
/**
 * The task it became. It can be in Trash.
 */
taskId: string | null, 
/**
 * The doc it was added to. It can be in Trash.
 */
docId: string | null, createdAt: string, };

export type MessageQuery = { limit: number, 
/**
 * Only those with this tag, by id.
 */
tag: string | null, 
/**
 * As many more as it takes to include this one.
 */
including: string | null, };

export type Messages = { 
/**
 * The oldest first, as they are read.
 */
messages: Array<Message>, 
/**
 * There are older ones.
 */
earlier: boolean, };

export type Exported = { folder: string, docs: number, tasks: number, };

export type Structure = { spaces: Array<Space>, folders: Array<Folder>, lists: Array<List>, statuses: Array<Status>, tags: Array<Tag>, fields: Array<Field>, resources: Array<Resource>, views: Array<SavedView>, docs: Array<Doc>, 
/**
 * The timer that runs, if any.
 */
timer: TimeEntry | null, };

export type RepeatRule = { "every": "day", interval: number, } | { "every": "week", interval: number, days: Array<number>, } | { "every": "month", interval: number, day: number, } | { "every": "year", interval: number, month: number, day: number, };

export type Repeat = { rule: RepeatRule, 
/**
 * The day of the rule that this task stands for. The due date can be moved away
 * from it for once, and the next task still follows the rule.
 */
date: string, };

export type TimeEntry = { id: string, taskId: string, startedAt: string, 
/**
 * None while the timer runs.
 */
endedAt: string | null, };

export type Task = { id: string, listId: string, parentId: string | null, title: string, statusId: string, priority: Priority, 
/**
 * `YYYY-MM-DD`, never converted between time zones.
 */
startDate: string | null, dueDate: string | null, 
/**
 * `HH:MM` on my own clock.
 */
dueTime: string | null, estimateMinutes: number | null, 
/**
 * Without the timer that runs.
 */
trackedSeconds: number, repeat: Repeat | null, sortKey: string, createdAt: string, updatedAt: string, 
/**
 * Tag ids.
 */
tags: Array<string>, 
/**
 * The ids of the tasks it waits for. One of them can be in Trash.
 */
blockedBy: Array<string>, 
/**
 * Custom field values by field id.
 */
fields: { [key in string]: FieldValue }, checklistDone: number, checklistTotal: number, };

export type ChecklistItem = { id: string, text: string, done: boolean, sortKey: string, };

export type TaskDetail = { description: string, checklist: Array<ChecklistItem>, 
/**
 * The newest first, with the timer that runs.
 */
time: Array<TimeEntry>, };

export type TrashItem = { item: ItemRef, name: string, 
/**
 * Where it was, for example `Personal / Side projects`.
 */
place: string, deletedAt: string, };

export type TaskEdit = { "set": "title", "to": string } | { "set": "description", "to": string } | { "set": "status", "to": string } | { "set": "category", "to": StatusCategory } | { "set": "priority", "to": Priority } | { "set": "start", "to": string | null } | { "set": "due", "to": string | null } | { "set": "dueTime", "to": string | null } | { "set": "shift", "to": number } | { "set": "estimate", "to": number | null } | { "set": "repeat", "to": RepeatRule | null } | { "set": "addTag", "to": string } | { "set": "removeTag", "to": string } | { "set": "addBlocker", "to": string } | { "set": "removeBlocker", "to": string } | { "set": "list", "to": string } | { "set": "field", "to": { id: string, value: FieldValue | null, } } | { "set": "after", "to": string | null };

export type ProjectEdit = { "set": "summary", "to": string } | { "set": "description", "to": string } | { "set": "status", "to": StatusCategory | null } | { "set": "priority", "to": Priority } | { "set": "start", "to": string | null } | { "set": "due", "to": string | null } | { "set": "addTag", "to": string } | { "set": "removeTag", "to": string };

export type Action = { "kind": "createSpace", name: string, } | { "kind": "createFolder", spaceId: string, name: string, } | { "kind": "createList", spaceId: string, folderId: string | null, name: string, } | { "kind": "rename", item: ItemRef, name: string, } | { "kind": "place", item: ItemRef, after: string | null, } | { "kind": "moveList", id: string, spaceId: string, folderId: string | null, } | { "kind": "editProject", item: ItemRef, edits: Array<ProjectEdit>, } | { "kind": "addResource", item: ItemRef, name: string, url: string, } | { "kind": "createTask", listId: string, parentId: string | null, title: string, edits: Array<TaskEdit>, } | { "kind": "editTasks", ids: Array<string>, edits: Array<TaskEdit>, } | { "kind": "addChecklistItem", taskId: string, text: string, } | { "kind": "editChecklistItem", id: string, text: string, done: boolean, } | { "kind": "startTimer", taskId: string, } | { "kind": "stopTimer" } | { "kind": "addTime", taskId: string, startedAt: string, endedAt: string, } | { "kind": "editTime", id: string, startedAt: string, endedAt: string | null, } | { "kind": "createStatus", owner: ItemRef, name: string, category: StatusCategory, } | { "kind": "setStatusCategory", id: string, category: StatusCategory, } | { "kind": "deleteStatus", id: string, replacement: string, } | { "kind": "setOwnStatuses", listId: string, own: boolean, } | { "kind": "createField", owner: ItemRef, name: string, fieldType: FieldType, options: Array<string>, } | { "kind": "createFieldOption", fieldId: string, name: string, } | { "kind": "createView", scope: ItemRef, layout: Layout, name: string, config: ViewConfig, } | { "kind": "saveView", id: string | null, scope: ItemRef, layout: Layout, config: ViewConfig, } | { "kind": "createDoc", parentId: string | null, title: string, body: string, } | { "kind": "editDoc", id: string, edits: Array<DocEdit>, } | { "kind": "appendToDoc", id: string, text: string, } | { "kind": "createMessage", body: string, } | { "kind": "editMessage", id: string, body: string, } | { "kind": "messageToTask", id: string, listId: string, title: string, edits: Array<TaskEdit>, } | { "kind": "messageToDoc", id: string, docId: string, } | { "kind": "addComment", taskId: string, body: string, } | { "kind": "editComment", id: string, body: string, } | { "kind": "delete", items: Array<ItemRef>, } | { "kind": "restore", items: Array<ItemRef>, } | { "kind": "emptyTrash" } | { "kind": "approve", ids: Array<string>, } | { "kind": "reject", ids: Array<string>, };

export type Delta = { 
/**
 * The item that was made, if any.
 */
id: string | null, 
/**
 * Present when anything other than a task changed.
 */
structure: Structure | null, 
/**
 * New and changed tasks.
 */
tasks: Array<Task>, 
/**
 * Tasks that are no longer shown.
 */
removed: Array<string>, 
/**
 * Docs whose text changed.
 */
docs: Array<string>, 
/**
 * A message is new, changed or gone.
 */
messages: boolean, 
/**
 * A whole space, folder or list left or came back, so load the tasks again.
 */
reload: boolean, 
/**
 * A suggestion or a conversation with the agent changed.
 */
agent: boolean, 
/**
 * Suggestions that were not approved, because they no longer fit.
 */
skipped: number, };

export type LogAction = "create" | "update" | "delete" | "restore" | "purge";

export type Reverted = { 
/**
 * What the original change did.
 */
action: LogAction, kind: ItemKind, name: string, count: number, delta: Delta, };

export type NewStatus = { name: string, category: StatusCategory, };

export type ChangeLine = { 
/**
 * One of its own for every line, also when one change made several.
 */
id: string, at: string, byAi: boolean, taskId: string, title: string, action: LogAction, 
/**
 * The status it moved to, when that is what changed.
 */
status: NewStatus | null, };

export type Happened = { "kind": "comment", body: string, edited: boolean, } | { "kind": "task", action: LogAction, } | { "kind": "title", from: string, to: string, } | { "kind": "description" } | { "kind": "status", from: string | null, to: string | null, category: StatusCategory | null, } | { "kind": "priority", from: Priority, to: Priority, } | { "kind": "start", from: string | null, to: string | null, } | { "kind": "due", from: string | null, to: string | null, } | { "kind": "dueTime", from: string | null, to: string | null, } | { "kind": "estimate", from: number | null, to: number | null, } | { "kind": "repeat", to: RepeatRule | null, } | { "kind": "list", from: string | null, to: string | null, } | { "kind": "tag", name: string | null, added: boolean, } | { "kind": "blocker", title: string | null, added: boolean, } | { "kind": "field", name: string | null, from: FieldValue | null, to: FieldValue | null, } | { "kind": "subtask", title: string, action: LogAction, done: boolean, } | { "kind": "checklistItem", text: string, action: LogAction, done: boolean, } | { "kind": "timerStarted" } | { "kind": "timerStopped", seconds: number, } | { "kind": "time", action: LogAction, seconds: number, };

export type TimelineEntry = { 
/**
 * Of the comment, or one of its own for every other line.
 */
id: string, at: string, byAi: boolean, what: Happened, };

export type ProgressDay = { day: string, scope: number, started: number, completed: number, };

export type TabTarget = { "kind": "today" } | { "kind": "projects" } | { "kind": "docs" } | { "kind": "graph" } | { "kind": "chat" } | { "kind": "time" } | { "kind": "trash" } | { "kind": "settings" } | { "kind": "components" } | { "kind": "space", id: string, } | { "kind": "folder", id: string, } | { "kind": "list", id: string, } | { "kind": "task", id: string, } | { "kind": "doc", id: string, } | { "kind": "tag", id: string, };

export type OpenTabs = { tabs: Array<TabTarget>, active: number, };

export type Theme = "dark" | "light";

export type AiPlace = "local" | "cloud";

export type AiApi = "openAi" | "anthropic";

export type AiModel = { api: AiApi, url: string, 
/**
 * The name the server knows it by. Empty until I choose one.
 */
model: string, };

export type AiSettings = { 
/**
 * Only I change this. The app never moves from one to the other.
 */
place: AiPlace, local: AiModel, cloud: AiModel, maxSteps: number, maxMinutes: number, };

export type AiServer = { 
/**
 * Such as `localhost:11434`.
 */
host: string, 
/**
 * What is wrong with the address, if anything.
 */
problem: string | null, hasKey: boolean, };

export type AiScope = { 
/**
 * Tasks, docs, lists, folders and spaces, each with what is in it.
 */
items: Array<ItemRef>, 
/**
 * Every task there is.
 */
projects: boolean, docs: boolean, notes: boolean, };

export type AiConversation = { id: string, title: string, scope: AiScope, 
/**
 * It talks without tools, so it sees nothing of my work.
 */
plain: boolean, updatedAt: string, };

export type AiRequest = { 
/**
 * None starts a new conversation.
 */
conversation: string | null, text: string, scope: AiScope, 
/**
 * The item that is open.
 */
here: ItemRef | null, 
/**
 * Ids of the tasks that are selected.
 */
selection: Array<string>, plain: boolean, };

export type RunState = "queued" | "running" | "paused" | "stopped" | "failed" | "done";

export type RunOrder = "pause" | "stop" | "continue";

export type AiTool = "search" | "list_tasks" | "get_task" | "get_doc" | "create_task" | "update_task" | "create_doc" | "append_to_doc";

export type AgentStep = { id: string, 
/**
 * None for a tool that does not exist.
 */
tool: AiTool | null, 
/**
 * The words it searched for, or the name of what it suggested.
 */
about: string, 
/**
 * What it read.
 */
items: Array<ItemRef>, 
/**
 * What went wrong, in the words the model got.
 */
problem: string | null, at: string, };

export type AgentRun = { id: string, conversation: string, state: RunState, request: string, 
/**
 * Markdown. Empty until it is done.
 */
answer: string, problem: string | null, 
/**
 * The model cannot use tools, so only plain chat is possible.
 */
noTools: boolean, place: AiPlace, model: string, here: ItemRef | null, steps: Array<AgentStep>, 
/**
 * Without the stretch that goes on now.
 */
workedMs: number, runningSince: string | null, maxSteps: number, createdAt: string, updatedAt: string, };

export type RunQuery = { 
/**
 * None for those of every conversation.
 */
conversation: string | null, limit: number, };

export type SuggestionState = "waiting" | "approved" | "rejected";

export type Suggestion = { id: string, run: string, conversation: string, 
/**
 * The name of the item it makes or changes.
 */
title: string, reason: string, action: Action, 
/**
 * What it changes, or what it made once it was approved.
 */
item: ItemRef | null, state: SuggestionState, 
/**
 * Why it cannot be approved any more: I changed the item since, or it is gone.
 */
outOfDate: string | null, 
/**
 * What the agent read before it suggested this.
 */
sources: Array<ItemRef>, createdAt: string, };

export type SuggestionQuery = { "kind": "waiting" } | { "kind": "runs", "of": Array<string> };

export type AiEvent = { "kind": "run", id: string, } | { "kind": "text", id: string, text: string, } | { "kind": "suggested", id: string, };

export type Settings = { theme: Theme, sidebarCollapsed: boolean, progressHidden: boolean, 
/**
 * Spaces and folders that are closed in the sidebar.
 */
closed: Array<string>, 
/**
 * The view each space, folder and list was last shown in, by its id.
 */
lastView: { [key in string]: string }, 
/**
 * Opens the capture window from any program, such as `Ctrl+Alt+KeyN`. Empty means no key.
 */
captureKey: string, ai: AiSettings, };

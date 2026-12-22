// Generated from Rust by `npm run types`. Do not edit.

export type ErrorKind = "invalid" | "storage";

export type AppError = { kind: ErrorKind, message: string, };

export type Space = { id: string, name: string, sortKey: string, createdAt: string, updatedAt: string, };

export type TabTarget = { "kind": "today" } | { "kind": "projects" } | { "kind": "docs" } | { "kind": "graph" } | { "kind": "chat" } | { "kind": "trash" } | { "kind": "components" } | { "kind": "space", id: string, };

export type OpenTabs = { tabs: Array<TabTarget>, active: number, };

export type Theme = "dark" | "light";

export type Settings = { theme: Theme, sidebarCollapsed: boolean, };

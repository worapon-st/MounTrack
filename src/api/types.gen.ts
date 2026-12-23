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

export type Space = { id: string, name: string, sortKey: string, createdAt: string, updatedAt: string, };

export type TabTarget = { "kind": "today" } | { "kind": "projects" } | { "kind": "docs" } | { "kind": "graph" } | { "kind": "chat" } | { "kind": "trash" } | { "kind": "settings" } | { "kind": "components" } | { "kind": "space", id: string, };

export type OpenTabs = { tabs: Array<TabTarget>, active: number, };

export type Theme = "dark" | "light";

export type Settings = { theme: Theme, sidebarCollapsed: boolean, };

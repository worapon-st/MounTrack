//! What the service promises, against real database files in a temporary folder.
//! One program for all of them, because linking is the slow part.
#![allow(clippy::unwrap_used)]

mod agent;
mod backup;
mod blockers;
mod common;
mod docs;
mod fields;
mod messages;
mod places;
mod progress;
mod provider;
mod random;
mod recurrence;
mod statuses;
mod tasks;
mod time;
mod timeline;
mod trash;
mod undo;
mod update;
mod window;

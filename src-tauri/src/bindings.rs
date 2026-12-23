//! Writes the TypeScript types. `npm run types` updates the file, and the normal
//! test run fails while it is out of date.

use ts_rs::{Config, TS};

use crate::{backup, error, model};

const FILE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../src/api/types.gen.ts");

fn render() -> String {
    let config = Config::default();
    let mut out = String::from("// Generated from Rust by `npm run types`. Do not edit.\n");
    macro_rules! export {
        ($($type:ty),* $(,)?) => {
            $(out.push_str(&format!("\nexport {}\n", <$type as TS>::decl(&config)));)*
        };
    }
    export![
        error::ErrorKind,
        error::AppError,
        backup::BackupReason,
        backup::Backup,
        backup::BackupStatus,
        model::ItemKind,
        model::ItemRef,
        model::StatusCategory,
        model::Priority,
        model::FieldType,
        model::FieldValue,
        model::Space,
        model::Project,
        model::Folder,
        model::List,
        model::Status,
        model::Tag,
        model::FieldOption,
        model::Field,
        model::Resource,
        model::Layout,
        model::FilterTest,
        model::Filter,
        model::Sort,
        model::ViewConfig,
        model::SavedView,
        model::Doc,
        model::DocDetail,
        model::DocEdit,
        model::DocVersion,
        model::Backlink,
        model::Link,
        model::SearchHit,
        model::Message,
        model::MessageQuery,
        model::Messages,
        model::Exported,
        model::Structure,
        model::RepeatRule,
        model::Repeat,
        model::TimeEntry,
        model::Task,
        model::ChecklistItem,
        model::TaskDetail,
        model::TrashItem,
        model::TaskEdit,
        model::ProjectEdit,
        model::Action,
        model::Delta,
        model::LogAction,
        model::Reverted,
        model::NewStatus,
        model::ChangeLine,
        model::Happened,
        model::TimelineEntry,
        model::ProgressDay,
        model::TabTarget,
        model::OpenTabs,
        model::Theme,
        model::AiPlace,
        model::AiApi,
        model::AiModel,
        model::AiSettings,
        model::AiServer,
        model::AiScope,
        model::AiConversation,
        model::AiRequest,
        model::RunState,
        model::RunOrder,
        model::AiTool,
        model::AgentStep,
        model::AgentRun,
        model::RunQuery,
        model::SuggestionState,
        model::Suggestion,
        model::SuggestionQuery,
        model::AiEvent,
        model::Settings,
    ];
    out
}

#[test]
#[allow(clippy::unwrap_used)]
#[ignore = "writes a file, run it with npm run types"]
fn write_types() {
    std::fs::write(FILE, render()).unwrap();
}

#[test]
fn types_are_current() {
    let saved = std::fs::read_to_string(FILE).unwrap_or_default().replace("\r\n", "\n");
    assert!(saved == render(), "src/api/types.gen.ts is out of date. Run npm run types.");
}

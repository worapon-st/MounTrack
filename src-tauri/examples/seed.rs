//! `npm run seed`. Rebuilds a separate database in `.dev-data/seed` with 10,000
//! tasks, made the way the app makes them. The same every time, apart from the
//! dates, which are around today.
//!
//! `WORKBENCH_SEED_DIR` names another folder, only if it is missing or empty.
//! So nothing but `.dev-data/seed` is ever replaced.
#![allow(clippy::unwrap_used)]

use std::path::PathBuf;
use std::time::Instant;

use rusqlite::Connection;
use workbench_lib::model::*;
use workbench_lib::service::{self, Actor};
use workbench_lib::{db, error::AppError, error::Result, paths};

const WORK: &str = "Work";
/// Space, folder, list, and how many tasks it holds, subtasks included.
const LISTS: [(&str, &str, &str, usize); 16] = [
    (WORK, "Product", "Backlog", 2500),
    (WORK, "Product", "Bugs", 1400),
    (WORK, "Product", "Design system", 700),
    (WORK, "Clients", "Website rebuild", 900),
    (WORK, "Clients", "Support", 800),
    (WORK, "", "Meetings", 500),
    (WORK, "", "Someday", 400),
    ("Side projects", "Workbench", "ProjTracker", 600),
    ("Side projects", "Workbench", "Release checklist", 100),
    ("Side projects", "", "Electronics bench", 500),
    ("Personal", "", "Errands", 400),
    ("Personal", "", "Reading list", 300),
    ("Personal", "Travel", "Japan 2027", 200),
    ("งานบ้านและสวน", "", "สวนหลังบ้าน", 300),
    ("งานบ้านและสวน", "", "ครัว", 200),
    ("Home", "", "Repairs", 200),
];
const VERBS: [&str; 12] = [
    "Write", "Fix", "Review", "Plan", "Test", "Update", "Clean up", "Measure", "Draft", "Order", "Compare",
    "Finish",
];
const THINGS: [&str; 20] = [
    "the import screen",
    "keyboard shortcuts",
    "the release notes",
    "the search index",
    "colours in the light theme",
    "the backup folder",
    "a sensor for the greenhouse",
    "the invoice for November",
    "drag and drop on the board",
    "the reading list",
    "error messages",
    "the power supply",
    "the kitchen shelf",
    "date fields",
    "the onboarding text",
    "tickets and a rail pass",
    "the calendar view",
    "slow queries",
    "the contract",
    "photos from the trip",
];
const THAI: [&str; 8] = [
    "รดน้ำต้นไม้หลังบ้าน",
    "ซื้อของเข้าครัวสำหรับสัปดาห์หน้า",
    "โทรหาช่างแอร์",
    "จ่ายค่าไฟและค่าน้ำ",
    "ตรวจแบบร่างหน้าจอค้นหา",
    "เตรียมเอกสารประชุมวันจันทร์",
    "ซ่อมก๊อกน้ำที่รั่ว",
    "จองตั๋วรถไฟไปเชียงใหม่",
];
const LONG: &str = "and check that it still works with a very long title that wraps over several lines on a \
                    narrow board card, because people paste whole sentences from mails and chats into a title";
const TAGS: [&str; 12] = [
    "bug",
    "ux",
    "idea",
    "waiting",
    "quick",
    "writing",
    "backend",
    "home",
    "บ้าน",
    "release",
    "research",
    "money",
];
const STEPS: [&str; 6] =
    ["Look at the current state", "Make a list", "ถามความเห็น", "Try it", "Write it down", "Tell everyone"];

/// Random enough, and the same on every run.
struct Dice(u64);

impl Dice {
    fn roll(&mut self, sides: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % sides as u64) as usize
    }

    fn percent(&mut self, chance: usize) -> bool {
        self.roll(100) < chance
    }

    fn pick<T: Clone>(&mut self, from: &[T]) -> T {
        from[self.roll(from.len())].clone()
    }
}

struct Seed {
    conn: Connection,
    dice: Dice,
    /// From 200 days ago to 200 days from now.
    days: Vec<String>,
}

fn main() -> Result<()> {
    let start = Instant::now();
    let dir = folder()?;
    let conn = db::open(&dir)?;
    // A power cut may cost this database. It is made again in seconds.
    conn.pragma_update(None, "synchronous", "OFF")?;
    let days = (-200..=200)
        .map(|n| conn.query_row("SELECT date('now', 'localtime', ?1)", [format!("{n} days")], |r| r.get(0)))
        .collect::<rusqlite::Result<_>>()?;
    let mut seed = Seed { conn, dice: Dice(0x5EED_2026), days };
    seed.fill()?;
    seed.spread()?;

    let count = |table: &str| -> Result<i64> {
        Ok(seed.conn.query_row(&format!("SELECT count(*) FROM {table}"), [], |row| row.get(0))?)
    };
    for table in [
        "space",
        "folder",
        "list",
        "task",
        "checklist_item",
        "tag",
        "item_tag",
        "field_value",
        "dependency",
        "time_entry",
    ] {
        println!("{:>7} {}", count(table)?, table.replace('_', " "));
    }
    println!("in {:.1} s, in {}", start.elapsed().as_secs_f32(), dir.display());
    Ok(())
}

fn folder() -> Result<PathBuf> {
    let Some(dir) = std::env::var_os("WORKBENCH_SEED_DIR").map(PathBuf::from) else {
        let dir = paths::dev_data_dir().join("seed");
        if dir.exists() {
            std::fs::remove_dir_all(&dir)
                .map_err(|e| AppError::storage(format!("Close the app that uses {}. {e}", dir.display())))?;
        }
        return Ok(dir);
    };
    let free = !dir.exists() || std::fs::read_dir(&dir).is_ok_and(|mut files| files.next().is_none());
    if free { Ok(dir) } else { Err(AppError::invalid(format!("{} is not empty.", dir.display()))) }
}

impl Seed {
    fn act(&mut self, action: Action) -> Result<String> {
        Ok(service::apply(&mut self.conn, Actor::Me, &action)?.id.unwrap_or_default())
    }

    fn fill(&mut self) -> Result<()> {
        let mut last = (("", String::new()), ("", None));
        for (space, folder, list, size) in LISTS {
            if last.0.0 != space {
                last = ((space, self.act(Action::CreateSpace { name: space.into() })?), ("", None));
                self.fields(space, &last.0.1)?;
            }
            let space_id = last.0.1.clone();
            if last.1.0 != folder {
                let made = match folder {
                    "" => None,
                    name => {
                        let space_id = space_id.clone();
                        Some(self.act(Action::CreateFolder { space_id, name: name.into() })?)
                    }
                };
                last.1 = (folder, made);
            }
            let folder_id = last.1.1.clone();
            let list_id = self.act(Action::CreateList { space_id, folder_id, name: list.into() })?;
            self.describe(list, &list_id)?;
            self.tasks(&list_id, size)?;
        }
        Ok(())
    }

    fn fields(&mut self, space: &str, id: &str) -> Result<()> {
        let owner = ItemRef { kind: ItemKind::Space, id: id.into() };
        let mut field = |name: &str, field_type, options: &[&str]| {
            let options = options.iter().map(|&option| option.into()).collect();
            self.act(Action::CreateField { owner: owner.clone(), name: name.into(), field_type, options })
        };
        field("Cost", FieldType::Number, &[])?;
        if space != WORK {
            return Ok(());
        }
        field("Area", FieldType::Select, &["Editor", "Board", "Search", "Settings", "Import"])?;
        field("Platforms", FieldType::MultiSelect, &["Windows", "macOS", "Linux", "Web"])?;
        field("Reported", FieldType::Date, &[])?;
        field("Billable", FieldType::Checkbox, &[])?;
        field("Link", FieldType::Url, &[])?;
        field("Customer", FieldType::Text, &[])?;
        let cancelled = StatusCategory::Cancelled;
        self.act(Action::CreateStatus { owner, name: "Dropped".into(), category: cancelled })?;
        Ok(())
    }

    fn describe(&mut self, list: &str, id: &str) -> Result<()> {
        if list == "Release checklist" {
            self.act(Action::SetOwnStatuses { list_id: id.into(), own: true })?;
        }
        let edits = vec![
            ProjectEdit::Summary(format!("Everything about {list} in one place")),
            ProjectEdit::Status(Some(StatusCategory::Active)),
            ProjectEdit::Priority(self.priority()),
            ProjectEdit::Start(Some(self.day(-90, -10))),
            ProjectEdit::Due(Some(self.day(5, 150))),
        ];
        let item = ItemRef { kind: ItemKind::List, id: id.into() };
        self.act(Action::EditProject { item, edits })?;
        Ok(())
    }

    fn tasks(&mut self, list: &str, size: usize) -> Result<()> {
        let of_list = service::structure(&self.conn)?;
        let space = &of_list.lists.iter().find(|l| l.id == list).unwrap().space_id;
        let own = of_list.statuses.iter().any(|s| s.list_id.as_deref() == Some(list));
        let mut statuses = of_list.statuses;
        statuses.retain(|s| if own { s.list_id.as_deref() == Some(list) } else { s.list_id.is_none() });
        statuses.retain(|s| &s.space_id == space);
        let mut fields = of_list.fields;
        fields.retain(|f| &f.space_id == space);

        let (mut made, mut parent) = (0, None);
        let mut subtasks = 0;
        let mut parents: Vec<String> = Vec::new();
        while made < size {
            let below = if subtasks > 0 { parent.clone() } else { None };
            let is_subtask = below.is_some();
            let title = self.title();
            let edits = self.edits(&statuses, &fields);
            let id = self.act(Action::CreateTask { list_id: list.into(), parent_id: below, title, edits })?;
            made += 1;
            if is_subtask {
                subtasks -= 1;
                continue;
            }
            subtasks = if self.dice.percent(12) { 1 + self.dice.roll(5) } else { 0 };
            if self.dice.percent(8) {
                self.checklist(&id)?;
            }
            // A task only waits for earlier ones, so there is never a circle.
            if self.dice.percent(8) && !parents.is_empty() {
                let near = parents.len().saturating_sub(30);
                let blocker = self.dice.pick(&parents[near..]);
                self.act(Action::EditTasks {
                    ids: vec![id.clone()],
                    edits: vec![TaskEdit::AddBlocker(blocker)],
                })?;
            }
            if self.dice.percent(8) {
                self.time(&id)?;
            }
            parents.push(id.clone());
            parent = Some(id);
        }
        Ok(())
    }

    fn time(&mut self, task: &str) -> Result<()> {
        for _ in 0..1 + self.dice.roll(3) {
            let (day, hour) = (self.day(-40, -1), 1 + self.dice.roll(12));
            let minutes = 10 + self.dice.roll(50);
            self.act(Action::AddTime {
                task_id: task.into(),
                started_at: format!("{day}T{hour:02}:00:00Z"),
                ended_at: format!("{day}T{hour:02}:{minutes:02}:00Z"),
            })?;
        }
        Ok(())
    }

    /// As if all of it was done over the last four months, so projects have a past.
    fn spread(&mut self) -> Result<()> {
        self.conn.execute(
            "UPDATE activity SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at,
               '-' || (120 * ((SELECT max(seq) FROM activity) - seq) / (SELECT max(seq) FROM activity)) || ' days')",
            [],
        )?;
        Ok(())
    }

    fn checklist(&mut self, task: &str) -> Result<()> {
        for text in &STEPS[..2 + self.dice.roll(5)] {
            let id = self.act(Action::AddChecklistItem { task_id: task.into(), text: (*text).into() })?;
            if self.dice.percent(40) {
                self.act(Action::EditChecklistItem { id, text: (*text).into(), done: true })?;
            }
        }
        Ok(())
    }

    fn title(&mut self) -> String {
        if self.dice.percent(12) {
            return self.dice.pick(&THAI).into();
        }
        let short = format!("{} {}", self.dice.pick(&VERBS), self.dice.pick(&THINGS));
        if self.dice.percent(2) { format!("{short} {LONG}") } else { short }
    }

    fn day(&mut self, from: i32, to: i32) -> String {
        let day = from + self.dice.roll((to - from + 1) as usize) as i32;
        self.days[(day + 200) as usize].clone()
    }

    fn priority(&mut self) -> Priority {
        use Priority::{High, Low, None, Normal, Urgent};
        self.dice.pick(&[Urgent, High, High, Normal, Normal, Normal, Low, Low, None, None, None, None])
    }

    fn edits(&mut self, statuses: &[Status], fields: &[Field]) -> Vec<TaskEdit> {
        use StatusCategory::{Active, Cancelled, Done, NotStarted};
        let wanted = match self.dice.roll(100) {
            0..40 => Done,
            40..75 => NotStarted,
            75..96 => Active,
            _ => Cancelled,
        };
        let fitting: Vec<&Status> = statuses.iter().filter(|s| s.category == wanted).collect();
        let status = if fitting.is_empty() { &statuses[0] } else { self.dice.pick(&fitting) };
        let mut edits = vec![TaskEdit::Status(status.id.clone()), TaskEdit::Priority(self.priority())];

        if self.dice.percent(55) {
            let (from, to) = if status.category == Done { (-120, 0) } else { (-6, 45) };
            let due = from + self.dice.roll((to - from + 1) as usize) as i32;
            edits.push(TaskEdit::Due(Some(self.day(due, due))));
            if self.dice.percent(30) {
                edits.push(TaskEdit::Start(Some(self.day(due - 20, due))));
            }
            if self.dice.percent(12) {
                edits.push(TaskEdit::DueTime(Some(format!("{:02}:30", 8 + self.dice.roll(11)))));
            }
        }
        if self.dice.percent(20) {
            edits.push(TaskEdit::Estimate(Some(15 * (1 + self.dice.roll(32) as u32))));
        }
        if self.dice.percent(25) {
            let about = self.dice.pick(&THINGS);
            let text = format!("Some notes about **{about}**.\n\n- one\n- two\n\nSee https://example.com.");
            edits.push(TaskEdit::Description(text));
        }
        if self.dice.percent(40) {
            for _ in 0..1 + self.dice.roll(3) {
                edits.push(TaskEdit::AddTag(self.dice.pick(&TAGS).into()));
            }
        }
        for field in fields {
            if self.dice.percent(30) {
                edits.push(TaskEdit::Field { id: field.id.clone(), value: Some(self.value(field)) });
            }
        }
        edits
    }

    fn value(&mut self, field: &Field) -> FieldValue {
        let options: Vec<String> = field.options.iter().map(|option| option.id.clone()).collect();
        match field.field_type {
            FieldType::Text => {
                FieldValue::Text(self.dice.pick(&["Baan Studio", "Nordlys", "ร้านกาแฟ"]).into())
            }
            FieldType::Number => FieldValue::Number(self.dice.roll(4000) as f64 / 4.0),
            FieldType::Select => FieldValue::Choices(vec![self.dice.pick(&options)]),
            FieldType::MultiSelect => {
                let first = self.dice.roll(options.len());
                FieldValue::Choices(options[first..].to_vec())
            }
            FieldType::Date => FieldValue::Text(self.day(-150, 0)),
            FieldType::Checkbox => FieldValue::Checkbox(self.dice.percent(50)),
            FieldType::Url => FieldValue::Text(format!("https://example.com/{}", self.dice.roll(5000))),
        }
    }
}

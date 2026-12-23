import { describe, expect, test } from "vitest";
import { read, type Reading } from "./read";

// A Tuesday, the day in the mockups.
const TODAY = "2026-12-22";
type Expected = Partial<Pick<Reading, "title" | "due" | "time" | "priority" | "repeat" | "tags">>;

/** What has to be found. Anything that is not named has to be absent. */
function check(text: string, kind: Reading["kind"], expected: Expected) {
  const { kind: found, title, due, time, priority, repeat, tags } = read(text, TODAY);
  expect({ kind: found, title, due, time, priority, repeat, tags }).toEqual({
    kind,
    title: expected.title ?? title,
    due: null,
    time: null,
    priority: null,
    repeat: null,
    tags: [],
    ...expected,
  });
}

const english: [string, Reading["kind"], Expected][] = [
  ["Buy a backup SSD before 31 Dec #home", "task", { title: "Buy a backup SSD", due: "2026-12-31", tags: ["home"] }],
  ["Call the bank tomorrow at 10", "task", { title: "Call the bank", due: "2026-12-23", time: "10:00" }],
  ["Pay rent on the 5th", "task", { title: "Pay rent", due: "2027-01-05" }],
  ["Dentist Friday 2:30pm", "task", { title: "Dentist", due: "2026-12-25", time: "14:30" }],
  ["urgent: fix the login crash", "task", { title: "Fix the login crash", priority: "urgent" }],
  ["Email Sam the slides next Monday !high #work", "task", { title: "Email Sam the slides", due: "2026-12-28", priority: "high", tags: ["work"] }],
  ["Water the plants every Friday", "task", { title: "Water the plants", due: "2026-12-25", repeat: { every: "week", interval: 1, days: [4] } }],
  ["Renew passport by the end of the month", "task", { title: "Renew passport", due: "2026-12-31" }],
  ["need to clean the garage this weekend", "task", { title: "need to clean the garage", due: "2026-12-26" }],
  ["- [ ] Order more filament", "task", { title: "Order more filament" }],
  ["Idea: a weekly review page that lists everything finished this week #ux", "note", { tags: ["ux"] }],
  ["I slept badly, maybe too much coffee yesterday", "note", {}],
  ["The migration test must use a copy of the database, never the real one", "note", {}],
  ["Lunch with Anna went really well", "note", {}],
  ["Why does the timer stop after sleep?", "note", {}],
  ["https://sqlite.org/wal.html explains checkpoints", "note", {}],
  ["Met Tom at the market on Saturday, he moved to Berlin", "note", {}],
  ["Good quote: simple is not easy", "note", {}],
  ["note: call sheet for the workshop is in the blue folder", "note", { title: "call sheet for the workshop is in the blue folder" }],
  ["The wifi password at the cafe is 12345678", "note", {}],
];

const thai: [string, Reading["kind"], Expected][] = [
  ["ซื้อ SSD สำรองข้อมูลก่อนสิ้นปี #home", "task", { title: "ซื้อ SSD สำรองข้อมูล", due: "2026-12-31", tags: ["home"] }],
  ["โทรหาแม่พรุ่งนี้ 18:00", "task", { title: "โทรหาแม่", due: "2026-12-23", time: "18:00" }],
  ["จ่ายค่าไฟก่อนวันที่ 5", "task", { title: "จ่ายค่าไฟ", due: "2027-01-05" }],
  ["นัดหมอฟัน 25 ธ.ค. บ่ายสอง", "task", { title: "นัดหมอฟัน", due: "2026-12-25", time: "14:00" }],
  ["ด่วน ส่งใบเสนอราคาให้ลูกค้าวันนี้ #งาน", "task", { title: "ส่งใบเสนอราคาให้ลูกค้า", due: TODAY, priority: "urgent", tags: ["งาน"] }],
  ["ประชุมทีมวันศุกร์ 10 โมง", "task", { title: "ประชุมทีม", due: "2026-12-25", time: "10:00" }],
  ["รดน้ำต้นไม้ทุกวันเสาร์", "task", { title: "รดน้ำต้นไม้", due: "2026-12-26", repeat: { every: "week", interval: 1, days: [5] } }],
  ["อย่าลืมต่อประกันรถภายใน 3 วัน", "task", { title: "อย่าลืมต่อประกันรถ", due: "2026-12-25" }],
  ["จองตั๋วเครื่องบินไปเชียงใหม่ 5 มกราคม 2570", "task", { title: "จองตั๋วเครื่องบินไปเชียงใหม่", due: "2027-01-05" }],
  ["ส่งรายงานอาทิตย์หน้า", "task", { title: "ส่งรายงาน", due: "2026-12-28" }],
  ["แก้บั๊กหน้าล็อกอิน", "task", { title: "แก้บั๊กหน้าล็อกอิน" }],
  ["ต้องคืนหนังสือห้องสมุดสิ้นเดือนนี้", "task", { title: "ต้องคืนหนังสือห้องสมุด", due: "2026-12-31" }],
  ["ไอเดีย: ทำหน้าสรุปงานที่เสร็จในแต่ละสัปดาห์ #ux", "note", { tags: ["ux"] }],
  ["เมื่อวานคุยกับพี่หนึ่ง ได้คำแนะนำเรื่องออกแบบเยอะมาก", "note", {}],
  ["ซื้อของเข้าบ้านเรียบร้อยแล้ว", "note", {}],
  ["ทำไมแอปถึงช้าตอนเปิดครั้งแรก", "note", {}],
  ["รหัสไวไฟร้านกาแฟคือ 12345678", "note", {}],
  ["รู้สึกว่าวันนี้ทำงานได้ดี", "note", {}],
  ["ร้านก๋วยเตี๋ยวหน้าปากซอยอร่อยมาก", "note", {}],
  ["คิดว่าน่าจะย้ายโปรเจกต์ไปใช้ฐานข้อมูลตัวเดียว", "note", {}],
];

describe("20 English and 20 Thai examples", () => {
  test("there are 20 of each", () => expect([english.length, thai.length]).toEqual([20, 20]));
  test.each([...english, ...thai])("%s", check);
});

// Written after the rules, to see that they hold for more than the list above.
const more: [string, Reading["kind"], Expected][] = [
  ["พรุ่งนี้ 9 โมงเช้าไปรับพัสดุ", "task", { title: "ไปรับพัสดุ", due: "2026-12-23", time: "09:00" }],
  ["คืนนี้ 2 ทุ่มครึ่งดูบอล", "task", { title: "ดูบอล", due: TODAY, time: "20:30" }],
  ["ส่งภาษีภายในวันที่ ๓๑ มี.ค. ๒๕๗๐", "task", { title: "ส่งภาษี", due: "2027-03-31" }],
  ["ประชุมวันศุกร์หน้า", "task", { title: "ประชุม", due: "2027-01-01" }],
  ["จ่ายค่าเน็ตทุกวันที่ 5", "task", { title: "จ่ายค่าเน็ต", due: "2027-01-05", repeat: { every: "month", interval: 1, day: 5 } }],
  ["ทางด่วนรถติดมาก", "note", {}],
  ["ไม่ด่วน จัดโต๊ะทำงาน", "task", { title: "จัดโต๊ะทำงาน", priority: "low" }],
  ["ไปวิ่งกันไหม", "note", {}],
  ["Take the bins out every 2 weeks", "task", { title: "Take the bins out", due: TODAY, repeat: { every: "week", interval: 2, days: [1] } }],
  ["Stand-up every weekday at 9:30", "task", { title: "Stand-up", due: TODAY, time: "09:30", repeat: { every: "week", interval: 1, days: [0, 1, 2, 3, 4] } }],
  ["Visa interview Jan 14, 2027 8am", "task", { title: "Visa interview", due: "2027-01-14", time: "08:00" }],
  ["Send invoice 2027-02-01", "task", { title: "Send invoice", due: "2027-02-01" }],
  ["Submit the form in 3 days", "task", { title: "Submit the form", due: "2026-12-25" }],
  ["Upgrade to Ubuntu 24.04 #pc", "task", { title: "Upgrade to Ubuntu 24.04", tags: ["pc"] }],
  ["Read https://example.com/2026-12-31/post", "task", { title: "Read https://example.com/2026-12-31/post" }],
  ["The shop is closed on Friday", "note", {}],
  ["We sat in the sun and may march again", "note", {}],
  ["Add 1/2 cup of sugar", "task", { title: "Add 1/2 cup of sugar" }],
  ["Get #milk and eggs #home", "task", { title: "Get milk and eggs", tags: ["milk", "home"] }],
  ["Birthday party Sat 7pm", "task", { title: "Birthday party", due: "2026-12-26", time: "19:00" }],
  ["Book club was fun", "note", {}],
  ["พรุ่งนี้เช้าส่งของ", "task", { title: "ส่งของ", due: "2026-12-23" }],
  ["เลี้ยงข้าวพี่แดงวันที่ 24/12", "task", { title: "เลี้ยงข้าวพี่แดง", due: "2026-12-24" }],
  ["วันนี้อากาศดี", "note", {}],
  ["ไปเที่ยวทะเลมาสนุกมาก", "note", {}],
  ["Pay on 31 Feb", "task", { title: "Pay on 31 Feb" }],
];
test.each(more)("also %s", check);

describe("what I say wins", () => {
  test("a part that is not meant goes back into the title", () => {
    expect(read("Watch Friday the movie tomorrow", TODAY, { leave: ["due"] })).toMatchObject({ kind: "task", title: "Watch Friday the movie tomorrow", due: null });
    expect(read("Buy the urgent stickers", TODAY, { leave: ["priority"] })).toMatchObject({ title: "Buy the urgent stickers", priority: null });
  });

  test("a note that is a task after all has its date", () => {
    expect(read("Idea session with Sam tomorrow", TODAY, { kind: "task" })).toMatchObject({ kind: "task", title: "Idea session with Sam", due: "2026-12-23" });
  });
});

test("more lines are the description, and tags count everywhere", () => {
  expect(read("Buy paint by Friday\n- 2 litres #home\n- white", TODAY)).toMatchObject({
    kind: "task",
    title: "Buy paint",
    description: "- 2 litres #home\n- white",
    due: "2026-12-25",
    tags: ["home"],
  });
});

test("nothing but a date or a tag still has a title", () => {
  expect(read("tomorrow", TODAY).title).toBe("tomorrow");
  expect(read("#idea", TODAY).title).toBe("#idea");
  expect(read("", TODAY)).toMatchObject({ kind: "note", title: "" });
});

test("a very long line keeps all its words below a short title", () => {
  const long = `Buy ${"many things ".repeat(20)}`.trim();
  const { title, description } = read(long, TODAY, { kind: "task" });
  expect(title.length).toBeLessThan(102);
  expect(title.endsWith("…")).toBe(true);
  expect(description).toBe(long);
});

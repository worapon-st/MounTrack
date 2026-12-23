/** Whether a line is something to do or something to keep. */

/** Said in front of it, this decides. */
export const labels: { test: RegExp; kind: "note" | "task" }[] = [
  { test: /^\s*(?:[-*+]\s+)?\[ \]\s+/, kind: "task" },
  { test: /^\s*(?:to-?do|task|งาน|สิ่งที่ต้องทำ)\s*[:：]\s*/i, kind: "task" },
  { test: /^\s*(?:note|memo|โน้ต|โน๊ต|บันทึก|จด)\s*[:：]\s*/i, kind: "note" },
];

const thought =
  /^(?:(?:an? )?(?:idea|thought|quote|fact|question|insight|lesson|til|fyi|btw)\b(?! (?:session|meeting|board))|(?:good |nice |great )?quote\b|(?:i|we) (?:think|thought|feel|felt|wonder|like|love|hate|guess|believe|wish)\b|maybe\b|perhaps\b|what if\b|(?:why|how|what|who|when|where|is|are|does|did|can|could|should|would) .*|https?:\/\/)/i;
const past =
  /\byesterday\b|\blast (?:night|week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b\w+ ago\b|^(?:(?:i|we|he|she|they|it|\p{Lu}\w+)\s+)?(?:was|were|went|felt|met|had|said|saw|learned|learnt|found|slept|got|did|made|told|heard|talked|finished|noticed|discovered|realised|realized|bought|sent|paid|called)\b|\bwent (?:really |very |quite )?(?:well|badly|fine|ok(?:ay)?)\b/iu;
const states = /\s(?:is|are|was|were|will be|has been|isn't|aren't)\s/i;
const duty = /^(?:(?:i|we) )?(?:need to|have to|has to|must|should|don'?t forget|remember to|gotta|got to|make sure)\b|^remind me\b|^please\b/i;
const verbs = new RegExp(
  `^(?:${[
    "add answer apply arrange ask assemble attach back backup bake book bring build buy call cancel change charge check choose clean clear close collect compare complete confirm contact continue convert cook copy create cut",
    "debug decide delete deploy design discuss download draft draw drop edit email enable export figure file fill find finish fix follow get give go grab hang help hire import improve install investigate invite iron join",
    "learn look mail make measure meet merge message mount move mow open order organise organize pack paint pay phone pick plan plant polish post practice practise prepare print publish pull push put",
    "read rebuild record refactor register remove rename renew rent repair replace reply report request research reserve reset return review rewrite run save schedule search sell send set setup share ship sign solder sort start stop study submit swap",
    "take talk teach tell test text throw tidy translate try turn unpack update upgrade upload vacuum visit wash watch water wipe wrap write",
  ]
    .join(" ")
    .replaceAll(" ", "|")})\\b(?! (?:is|are|was|were|of|results?)\\b)(?!(?: \\S+){1,2} (?:was|were)\\b)`,
  "i",
);

const thThought =
  /^(?:ไอเดีย|ความคิด|แนวคิด|คิดว่า|คิดถึง|รู้สึก|สงสัย|บางที|น่าจะ|อาจจะ|ถ้า|หาก|คำถาม|คำคม|ข้อคิด|เพิ่ง|ทำไม|อะไร|เมื่อไหร่|เมื่อไร|ดูเหมือน|ขอบคุณ|เรียนรู้ว่า|ได้เรียนรู้|ได้ยินว่า|เห็นว่า|ชอบ|ข้อดี|ข้อเสีย)/;
const thPast = /เมื่อวาน|เมื่อคืน|เมื่อเช้า|เมื่อกี้|ที่แล้ว|ที่ผ่านมา|แล้ว(?:ครับ|ค่ะ|จ้า|นะ)?\s*$/;
const thQuestion = /(?:ไหม|มั้ย|มั๊ย|หรือเปล่า|รึเปล่า|หรือยัง|ยังไง|อย่างไร|ทำไม|อะไร)(?:ครับ|คะ|ดี|นะ)?\s*$/;
const thStates = /คือ|เรียกว่า|อยู่ที่|ได้ดี|(?:สนุก|อร่อย|เหนื่อย|สวย|ดี|แย่|แพง|ประทับใจ)(?:มาก|จัง|สุด)/;
/** “วันนี้อากาศดี” has a day in it and is not a task. */
const thFeels = /(?:ดี|สนุก|อร่อย|เหนื่อย|สวย|แย่|ร้อน|หนาว)\s*$/;
const thDuty = /^(?:(?:ผม|ฉัน|เรา)?ต้อง|อย่าลืม|ห้ามลืม|เตือน|ฝาก|ช่วย|ควร|รีบ)/;
const thNotVerbs = /^(?:ต่อไป|ตั้งแต่|ตามที่|ทำให้|หาย|รับรู้|เปิดเผย|ของ|เก็บตก|ไปมา|ดูดี|เพิ่มเติม|จัดว่า|เรียนจบ|ตามปกติ|ปิดเทอม|ตัดสิน)/;
const thVerbs = new RegExp(
  `^(?:ไป|มา)?(?:${"ซื้อ โทร ส่ง จ่าย แก้ เขียน นัด จอง ทำ ไป ประชุม เตรียม อ่าน ดู ตรวจ เช็ค เช็ก ล้าง ซัก รด คืน ต่อ อัปเดต อัพเดต อัปเกรด ติดต่อ ถาม ตอบ สั่ง เก็บ จัด ทดสอบ ออกแบบ ลอง สมัคร ยกเลิก เปลี่ยน ซ่อม พิมพ์ อัปโหลด อัพโหลด ดาวน์โหลด สร้าง เพิ่ม ลบ ย้าย หา รับ เอา พา ชำระ โอน เติม เปิด ปิด ยื่น สรุป วางแผน แปล คุย ทบทวน สำรอง ติดตั้ง ตั้ง กรอก แจ้ง ตาม ขอ ขาย ทิ้ง ทาสี เรียน ฝึก ออกกำลัง กวาด ถู ตัด พับ รีด ต่ออายุ เลือก วิ่ง ปลูก ทำความสะอาด เทียบ เปรียบเทียบ ศึกษา ค้นหา ถ่าย อัด บันทึก พบ เจอ เยี่ยม เคลียร์ เคลม".replaceAll(" ", "|")})`,
);

const LONG = 280;

/**
 * `rest` is the text without its date, time and priority, so “พรุ่งนี้โทรหาแม่” begins with
 * what is to be done. `timed` says that there was one of these.
 */
export function kindOf(text: string, rest: string, timed: boolean): "note" | "task" {
  const line = text.trim();
  if (line === "" || line.length > LONG) return "note";
  if (/[?？]\s*$/.test(line) || thQuestion.test(line) || thPast.test(line) || thThought.test(line)) return "note";
  if (duty.test(line) || duty.test(rest) || thDuty.test(rest)) return "task";
  if (/\byesterday\b/i.test(line)) return "note";
  if (verbs.test(rest)) return "task";
  if (thought.test(line) || past.test(line)) return "note";
  if (states.test(line) || thStates.test(line)) return "note";
  if (thVerbs.test(rest) && !thNotVerbs.test(rest)) return "task";
  return timed && !thFeels.test(line) ? "task" : "note";
}

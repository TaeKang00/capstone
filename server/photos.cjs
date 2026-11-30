"use strict";
// Customer treatment photos (before / after). Images live in their own table so the shared
// state that every screen loads stays small; the browser shrinks each photo before upload.
const { randomUUID } = require("node:crypto");

const KINDS = ["before", "after"];
const MAX_BYTES = 600 * 1024;
const MAX_PER_CUSTOMER = 40;
// Leading bytes of the formats we accept, so a renamed file cannot pass as an image.
const SIGNATURES = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/webp": (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
};

function initialize(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS customer_photos (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('before','after')),
    taken_on TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', mime TEXT NOT NULL, size INTEGER NOT NULL,
    data BLOB NOT NULL, created_at TEXT NOT NULL, created_by TEXT, created_by_name TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS customer_photos_customer ON customer_photos(customer_id, taken_on);`);
}
const shape = (row) => ({
  id: row.id,
  customerId: row.customer_id,
  kind: row.kind,
  takenOn: row.taken_on,
  note: row.note,
  size: row.size,
  createdAt: row.created_at,
  createdBy: row.created_by,
  createdByName: row.created_by_name,
});
function list(db, customerId) {
  return db
    .prepare(
      "SELECT id,customer_id,kind,taken_on,note,size,created_at,created_by,created_by_name FROM customer_photos WHERE customer_id=? ORDER BY taken_on DESC, created_at DESC",
    )
    .all(customerId)
    .map(shape);
}
function read(db, id) {
  return db.prepare("SELECT * FROM customer_photos WHERE id=?").get(id);
}
/** Validates and stores one photo. `fail(status, code, message)` throws the API error. */
function add(db, { customerId, kind, takenOn, note, dataUrl, actor, today, fail }) {
  if (!KINDS.includes(kind)) fail(422, "INVALID_FIELD", "전과 후 중에서 골라 주세요.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(takenOn || "") || Number.isNaN(Date.parse(`${takenOn}T00:00:00Z`)))
    fail(422, "INVALID_FIELD", "촬영한 날짜를 확인해 주세요.");
  if (takenOn > today) fail(422, "INVALID_FIELD", "촬영한 날짜는 오늘 또는 이전이어야 합니다.");
  const memo = typeof note === "string" ? note.trim() : "";
  if (memo.length > 100) fail(422, "INVALID_FIELD", "메모는 100자까지 적을 수 있습니다.");
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl || "");
  if (!match) fail(422, "INVALID_IMAGE", "JPG, PNG, WEBP 사진만 올릴 수 있습니다.");
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || !SIGNATURES[match[1]](bytes))
    fail(422, "INVALID_IMAGE", "사진 파일을 읽지 못했습니다. 다른 사진으로 시도해 주세요.");
  if (bytes.length > MAX_BYTES) fail(413, "IMAGE_TOO_LARGE", "사진이 너무 큽니다. 다시 올려 주세요.");
  const count = db.prepare("SELECT COUNT(*) n FROM customer_photos WHERE customer_id=?").get(customerId).n;
  if (count >= MAX_PER_CUSTOMER)
    fail(409, "PHOTO_LIMIT", `고객 한 명에 사진은 ${MAX_PER_CUSTOMER}장까지 보관합니다. 오래된 사진을 지운 뒤 올려 주세요.`);
  const id = `ph_${randomUUID()}`;
  db.prepare(
    "INSERT INTO customer_photos(id,customer_id,kind,taken_on,note,mime,size,data,created_at,created_by,created_by_name) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
  ).run(id, customerId, kind, takenOn, memo, match[1], bytes.length, bytes, new Date().toISOString(), actor.id, actor.name);
  return id;
}
function remove(db, id) {
  db.prepare("DELETE FROM customer_photos WHERE id=?").run(id);
}
module.exports = { initialize, list, read, add, remove, MAX_BYTES, MAX_PER_CUSTOMER };

"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const photos = require("../server/photos.cjs");

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const fail = (status, code, message) => {
  throw Object.assign(new Error(message), { status, code });
};
const open = () => {
  const db = new DatabaseSync(":memory:");
  photos.initialize(db);
  return db;
};
const input = (extra = {}) => ({
  customerId: "c1", kind: "after", takenOn: "2026-11-30", note: " 뿌리 염색 ", dataUrl: `data:image/png;base64,${PNG}`,
  actor: { id: "u1", name: "원장" }, today: "2026-11-30", fail, ...extra,
});

test("a photo is stored with its details and listed newest day first", () => {
  const db = open();
  const first = photos.add(db, input({ takenOn: "2026-11-01", kind: "before" }));
  photos.add(db, input());
  const list = photos.list(db, "c1");
  assert.deepEqual(list.map((p) => [p.takenOn, p.kind, p.note]), [
    ["2026-11-30", "after", "뿌리 염색"],
    ["2026-11-01", "before", "뿌리 염색"],
  ]);
  assert.equal(photos.read(db, first).mime, "image/png");
  assert.equal(photos.list(db, "other").length, 0);
  photos.remove(db, first);
  assert.equal(photos.list(db, "c1").length, 1);
});

test("files that are not real images, future dates and oversized photos are refused", () => {
  const db = open();
  const text = Buffer.from("not an image at all").toString("base64");
  assert.throws(() => photos.add(db, input({ dataUrl: `data:image/png;base64,${text}` })), { code: "INVALID_IMAGE" });
  assert.throws(() => photos.add(db, input({ dataUrl: "data:text/html;base64,PGI+" })), { code: "INVALID_IMAGE" });
  assert.throws(() => photos.add(db, input({ kind: "during" })), { code: "INVALID_FIELD" });
  assert.throws(() => photos.add(db, input({ takenOn: "2026-12-01" })), { code: "INVALID_FIELD" });
  assert.throws(() => photos.add(db, input({ note: "가".repeat(101) })), { code: "INVALID_FIELD" });
  const big = Buffer.concat([Buffer.from(PNG, "base64"), Buffer.alloc(photos.MAX_BYTES)]).toString("base64");
  assert.throws(() => photos.add(db, input({ dataUrl: `data:image/png;base64,${big}` })), { code: "IMAGE_TOO_LARGE" });
  assert.equal(photos.list(db, "c1").length, 0);
});

test("one customer keeps a limited number of photos", () => {
  const db = open();
  for (let i = 0; i < photos.MAX_PER_CUSTOMER; i++) photos.add(db, input());
  assert.throws(() => photos.add(db, input()), { code: "PHOTO_LIMIT" });
  photos.add(db, input({ customerId: "c2" }));
});

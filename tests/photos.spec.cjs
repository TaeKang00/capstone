"use strict";
const { test, expect, setupOwner, action, goTo, adminAction, adminHeaders } = require("./ux-fixture.cjs");

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("고객 화면에서 시술 사진을 올리고, 크게 보고, 지운다", async ({ page, browser }) => {
  await setupOwner(page, { advanced: false });
  const customer = (await action(page, "customer.save", { name: "사진 손님", phone: "010-1111-2222", memo: "", warning: "" })).data.customers[0];
  await page.reload();
  await goTo(page, "고객 관리");
  const section = page.getByRole("region", { name: "시술 사진" });
  await expect(section).toContainText("아직 사진이 없어요");

  await section.getByRole("button", { name: "사진 추가" }).click();
  const dialog = page.getByRole("dialog", { name: "시술 사진 추가", exact: true });
  await expect(dialog.getByRole("button", { name: "사진 저장", exact: true })).toBeDisabled();
  await dialog.getByLabel("사진 파일").setInputFiles({ name: "after.png", mimeType: "image/png", buffer: PNG });
  await expect(dialog.getByRole("img", { name: "올릴 사진 미리 보기" })).toBeVisible();
  await dialog.getByRole("radio", { name: "시술 전", exact: true }).click();
  await dialog.getByLabel("메모 (선택)", { exact: false }).fill("커트 전 상태");
  await dialog.getByRole("button", { name: "사진 저장", exact: true }).click();
  await expect(dialog).toBeHidden();
  const thumb = section.getByRole("button", { name: /시술 전 사진 크게 보기, 커트 전 상태/ });
  await expect(thumb).toBeVisible();

  // The stored picture is served only to a signed-in staff session, as a JPEG the browser made.
  const list = await (await page.request.get(`/api/customers/${customer.id}/photos`)).json();
  expect(list.photos).toHaveLength(1);
  const image = await page.request.get(`/api/photos/${list.photos[0].id}`);
  expect(image.headers()["content-type"]).toBe("image/jpeg");
  const anonymous = await browser.newContext({ baseURL: new URL(page.url()).origin });
  expect((await anonymous.request.get(`/api/photos/${list.photos[0].id}`)).status()).toBe(401);
  await anonymous.close();

  // Another staff member can see the photo but cannot delete what someone else uploaded.
  const saved = await adminAction(page, "staff.save", { name: "사진 디자이너", phone: "", role: "designer", status: "active", workingDays: [0, 1, 2, 3, 4, 5, 6], startMinutes: 0, endMinutes: 1440, breakStart: null, breakEnd: null });
  const member = saved.data.staff.find((row) => row.name === "사진 디자이너");
  const created = await page.request.post("/api/users", { headers: await adminHeaders(page), data: { name: member.name, email: "photo@example.test", role: "designer", staffId: member.id, password: "Temporary-worker-2026!" } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const other = await browser.newContext({ baseURL: new URL(page.url()).origin });
  const login = await (await other.request.post("/api/auth/login", { data: { loginId: "photo@example.test", password: "Temporary-worker-2026!" } })).json();
  await other.request.post("/api/auth/password", { headers: { "X-CSRF-Token": login.csrfToken }, data: { currentPassword: "Temporary-worker-2026!", newPassword: "Worker-final-password-2026!" } });
  const me = await (await other.request.get("/api/auth/me")).json();
  expect((await other.request.get(`/api/photos/${list.photos[0].id}`)).status()).toBe(200);
  expect((await other.request.delete(`/api/photos/${list.photos[0].id}`, { headers: { "X-CSRF-Token": me.csrfToken }, data: {} })).status()).toBe(403);
  await other.close();

  await thumb.click();
  const viewer = page.getByRole("dialog", { name: /시술 전$/ });
  await expect(viewer.getByRole("img", { name: "사진 손님 님 시술 전 사진" })).toBeVisible();
  await viewer.getByRole("button", { name: "사진 지우기", exact: true }).click();
  await page.getByRole("dialog", { name: "이 사진을 지울까요?", exact: true }).getByRole("button", { name: "지우기", exact: true }).click();
  await expect(section).toContainText("아직 사진이 없어요");
});

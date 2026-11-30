"use strict";
const { test, expect, setupOwner, adminAction, adminState, adminHeaders, action, goTo, unlockOwner, today } = require("./ux-fixture.cjs");

test("출근 기록, 휴가 신청과 원장 승인이 화면에서 이어진다", async ({ page, browser }) => {
  await setupOwner(page);
  // The owner's attendance page is for the team: no own clock, requests or leave buttons.
  await goTo(page, "근태 · 휴가");
  await expect(page.getByRole("heading", { name: "근태와 휴가", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "오늘 팀 현황", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "출근하기", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "휴가 신청", exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "내 신청" })).toHaveCount(0);

  // A staff member clocks in and asks for leave from their own login.
  const saved = await adminAction(page, "staff.save", {
    name: "휴가 직원", phone: "", role: "manager", status: "active",
    workingDays: [0, 1, 2, 3, 4, 5, 6], startMinutes: 0, endMinutes: 1440, breakStart: null, breakEnd: null,
  });
  const member = saved.data.staff.find((row) => row.name === "휴가 직원");
  const created = await page.request.post("/api/users", {
    headers: await adminHeaders(page),
    data: { name: member.name, email: "leave@example.test", role: "manager", staffId: member.id, password: "Temporary-worker-2026!" },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const context = await browser.newContext({ baseURL: new URL(page.url()).origin, viewport: { width: 1440, height: 900 } });
  const p = await context.newPage();
  const login = await (await p.request.post("/api/auth/login", { data: { loginId: "leave@example.test", password: "Temporary-worker-2026!" } })).json();
  await p.request.post("/api/auth/password", {
    headers: { "X-CSRF-Token": login.csrfToken },
    data: { currentPassword: "Temporary-worker-2026!", newPassword: "Worker-final-password-2026!" },
  });
  await p.goto("/");
  await p.getByRole("navigation", { name: "주 메뉴" }).getByRole("button", { name: "근태" }).click();
  await p.getByRole("button", { name: "출근하기", exact: true }).click();
  await expect(p.getByText("출근을 기록했습니다.")).toBeVisible();
  await expect(p.getByRole("button", { name: "퇴근하기", exact: true })).toBeVisible();
  await expect(p.getByRole("list", { name: /월 날짜별 근태$/ })).toBeVisible();

  await p.getByRole("button", { name: "휴가 신청", exact: false }).first().click();
  const dialog = p.getByRole("dialog", { name: "휴가 신청", exact: true });
  await dialog.getByRole("radio", { name: "병가", exact: true }).click();
  await dialog.getByLabel("사유", { exact: true }).fill("병원 진료");
  await dialog.getByRole("button", { name: "신청하기", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(p.getByRole("region", { name: "내 신청" })).toContainText("승인 대기");
  await context.close();
  await page.reload();
  await expect(page.getByRole("region", { name: "오늘 팀 현황", exact: true })).toContainText("휴가 직원");

  // The owner dashboard lists the pending request and opens the HR area after re-authentication.
  await page.getByRole("navigation", { name: "주 메뉴" }).getByRole("button", { name: "오늘의 매장" }).click();
  await expect(page.getByText("휴가 신청 1건 승인 대기")).toBeVisible();
  await unlockOwner(page);
  await page.getByRole("navigation", { name: "원장 관리 메뉴" }).getByRole("button", { name: /근태와 휴가/ }).click();
  await page.getByRole("button", { name: "승인", exact: true }).click();
  const approve = page.getByRole("dialog", { name: /병가 신청/ });
  await approve.getByRole("button", { name: "승인", exact: true }).click();
  await expect(approve).toBeHidden();
  const admin = await adminState(page);
  expect(admin.data.staffRequests[0].status).toBe("approved");

  // Approved leave blocks bookings for that staff member on the server.
  const service = (await adminAction(page, "service.save", { name: "휴가 확인 시술", price: 1000, duration: 30, materials: [], active: true })).data.services[0];
  await page.getByRole("button", { name: "지금 잠그기", exact: true }).click();
  const staffId = member.id;
  const blocked = await page.request.post("/api/actions/appointment.save", {
    headers: { "X-CSRF-Token": (await (await page.request.get("/api/auth/me")).json()).csrfToken },
    data: {
      version: (await (await page.request.get("/api/state")).json()).version,
      requestId: `leave-check-${Date.now()}`,
      payload: { date: today(), start: 600, staffId, serviceIds: [service.id], guestName: "휴가 확인", guestPhone: "", notes: "" },
    },
  });
  expect(blocked.status()).toBe(409);
  expect((await blocked.json()).error.code).toBe("STAFF_ON_LEAVE");

});

test("재직증명서는 입사일이 있어야 발급된다", async ({ page }) => {
  await setupOwner(page);
  await unlockOwner(page);
  const nav = page.getByRole("navigation", { name: "원장 관리 메뉴" });
  await nav.getByRole("button", { name: /근태와 휴가/ }).click();
  await page.getByRole("button", { name: "증명서 발급", exact: true }).click();
  const owner = (await adminState(page)).data.staff[0];
  await page.getByLabel("직원", { exact: true }).selectOption(owner.id);
  await expect(page.getByText("직원 정보에 입사일이 없습니다.", { exact: false })).toBeVisible();
  await adminAction(page, "staff.save", { ...owner, hireDate: "2020-03-01", title: "원장" });
  await page.reload();
  await unlockOwner(page);
  await nav.getByRole("button", { name: /근태와 휴가/ }).click();
  await page.getByRole("button", { name: "증명서 발급", exact: true }).click();
  await page.getByLabel("직원", { exact: true }).selectOption(owner.id);
  await page.getByLabel("용도와 제출처", { exact: true }).fill("금융기관 제출");
  await page.evaluate(() => {
    window.print = () => {};
  });
  await page.getByRole("button", { name: "발급하고 인쇄", exact: true }).click();
  await expect(page.getByText(`제${today().slice(0, 4)}-0001호`)).toBeVisible();
});

test("작은 화면에서 새 화면들이 가로로 넘치지 않는다", async ({ page }) => {
  await setupOwner(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, heading] of [["근태 · 휴가", "근태와 휴가"], ["예약 일정", null], ["고객 관리", "고객"]]) {
    await page.getByRole("button", { name: "메뉴 열기", exact: true }).click();
    await page.getByRole("dialog", { name: "매장 메뉴" }).getByRole("button", { name, exact: false }).click();
    if (heading) await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await page.getByRole("button", { name: "메뉴 열기", exact: true }).click();
  await page.getByRole("dialog", { name: "매장 메뉴" }).getByRole("button", { name: "원장 관리", exact: true }).click();
  const gate = page.getByRole("dialog", { name: "원장 관리 열기", exact: true });
  await gate.getByLabel("비밀번호", { exact: true }).fill("Owner-test-password-2026!");
  await gate.getByRole("button", { name: "열기", exact: true }).click();
  const nav = page.getByRole("navigation", { name: "원장 관리 메뉴" });
  for (const [button, heading] of [[/근태와 휴가/, "근태와 휴가"], [/^매출$/, "매출"]]) {
    await nav.getByRole("button", { name: button }).click();
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});

test("원장 화면에서 로그인을 바꾸지 않고 직원 출퇴근을 대신 찍는다", async ({ page }) => {
  await setupOwner(page);
  const saved = await adminAction(page, "staff.save", {
    name: "대신 출근 디자이너", phone: "", role: "designer", status: "active",
    workingDays: [0, 1, 2, 3, 4, 5, 6], startMinutes: 0, endMinutes: 1440, breakStart: null, breakEnd: null,
  });
  const staff = saved.data.staff.find((row) => row.name === "대신 출근 디자이너");
  await page.reload();
  await goTo(page, "근태 · 휴가");
  await page.getByRole("button", { name: "대신 출근 디자이너 출근 기록", exact: true }).click();
  await expect(page.getByText("대신 출근 디자이너 님 출근을 기록했어요")).toBeVisible();
  await page.getByRole("button", { name: "대신 출근 디자이너 퇴근 기록", exact: true }).click();
  await expect(page.getByText("대신 출근 디자이너 님 퇴근을 기록했어요")).toBeVisible();
  const record = (await adminState(page)).data.attendance.find((row) => row.staffId === staff.id);
  expect(record.source).toBe("lead");
  expect(record.clockOut).not.toBeNull();
});

"use strict";
const { test, expect, setupOwner, adminAction, adminState, action, goTo, unlockOwner, today } = require("./ux-fixture.cjs");

test("기본(간편) 화면은 고급 메뉴를 숨기고, 오늘 화면에 목표와 분석 카드를 보여 준다", async ({ page }) => {
  await setupOwner(page, { advanced: false });

  // Home: goal prompt first, then the insight cards.
  await expect(page.getByText(/월 매출 목표를 정해 보세요/)).toBeVisible();
  for (const name of ["이번 달 인기 시술", "바쁜 시간대", "재방문 챙길 손님"])
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();

  // A goal and one payment make the goal card show progress.
  const admin = await adminState(page);
  await adminAction(page, "store.save", { ...admin.data.store, monthlyGoal: 1000000 });
  const service = (await adminAction(page, "service.save", { name: "목표 확인 커트", price: 250000, duration: 30, materials: [], active: true })).data.services[0];
  await action(page, "payment.create", {
    guestName: "목표 손님", staffId: admin.data.staff[0].id,
    lines: [{ type: "service", refId: service.id, quantity: 1 }], discount: 0, method: "card", reference: "", notes: "",
  });
  await page.reload();
  const goal = page.getByRole("region", { name: /월 매출 목표$/ });
  await expect(goal).toContainText("25%");
  await expect(goal).toContainText("목표 100만원 중 25만원");
  await expect(page.getByRole("region", { name: "이번 달 인기 시술" })).toContainText("목표 확인 커트");

  // Staff attendance view has no overtime request in simple mode (owner view has none either).
  await goTo(page, "근태 · 휴가");
  await expect(page.getByRole("button", { name: "연장 근무 신청", exact: true })).toHaveCount(0);

  // Owner area: HR shows three tabs, settings hides rates and the change log.
  await unlockOwner(page);
  const nav = page.getByRole("navigation", { name: "원장 관리 메뉴" });
  await nav.getByRole("button", { name: /근태와 휴가/ }).click();
  const hrTabs = page.getByRole("navigation", { name: "근태와 휴가 메뉴" }).getByRole("button");
  await expect(hrTabs).toHaveCount(3);
  await expect(hrTabs.filter({ hasText: "증명서 발급" })).toHaveCount(0);
  await nav.getByRole("button", { name: /설정/ }).click();
  const settingTabs = page.getByRole("navigation", { name: "설정 메뉴" });
  await expect(settingTabs.getByRole("button", { name: "4대보험 요율", exact: true })).toHaveCount(0);
  await expect(settingTabs.getByRole("button", { name: "변경 기록", exact: true })).toHaveCount(0);

  // Turning advanced features on brings them back.
  await page.getByRole("switch", { name: "고급 기능 보기" }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(settingTabs.getByRole("button", { name: "변경 기록", exact: true })).toBeVisible();
  expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

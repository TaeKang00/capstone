"use strict";
const { test, expect, setupOwner, goTo } = require("./ux-fixture.cjs");

test("홈, 수납, 근태 화면에 시간표와 그래프가 보인다", async ({ page }) => {
  await setupOwner(page);
  await expect(page.getByRole("heading", { name: "디자이너별 시간표", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "최근 7일 순매출", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /요일 순매출 0원$/ })).toHaveCount(7);

  await goTo(page, "수납 · 환불");
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  if (today.slice(8) !== "01")
    await expect(page.getByRole("img", { name: "날짜별 결제액 선 그래프", exact: true })).toBeVisible();

  await goTo(page, "근태 · 휴가");
  await expect(page.getByRole("img", { name: /^사용 0일, 승인 대기 0일$/ })).toBeVisible();
  await expect(page.getByRole("list", { name: /월 날짜별 근태$/ })).toBeVisible();
});

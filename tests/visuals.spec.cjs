"use strict";
const { test, expect, setupOwner, goTo } = require("./ux-fixture.cjs");

test("홈과 수납 화면에 시간표와 그래프가 보이고, 날짜 막대를 누르면 그날 기록으로 좁혀진다", async ({ page }) => {
  await setupOwner(page);
  await expect(page.getByRole("heading", { name: "디자이너별 시간표", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "최근 7일 순매출", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /요일 순매출 0원$/ })).toHaveCount(7);

  await goTo(page, "수납 · 환불");
  await expect(page.getByRole("heading", { name: "결제 수단별 비중", exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: /^결제 수단별 결제액: 카드 0원, 현금 0원, 계좌이체 0원$/ })).toBeVisible();
  const daily = page.getByRole("region", { name: "날짜별 결제액" });
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  if (today.slice(8) !== "01") {
    await daily.getByRole("button").first().click();
    await expect(page.getByRole("heading", { name: "날짜별 결제액", exact: true })).toHaveCount(0);
  }
});

"use strict";
const { test, expect, setupOwner, goTo } = require("./ux-fixture.cjs");

const shotDir = process.env.THEME_SHOT_DIR;
async function shot(page, name) {
  if (!shotDir) return;
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shotDir}/${name}.png` });
}

test.describe("화면 테마", () => {
  // The device asks for a light screen, but the app still starts in dark mode.
  test.use({ colorScheme: "light" });

  test("다크 모드로 시작하고, 헤더 버튼으로 바꾼 모드는 새로고침 뒤에도 유지된다", async ({ page }) => {
    await setupOwner(page);
    const root = page.locator("html");
    await expect(root).toHaveAttribute("data-theme", "dark");
    const darkBackground = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    await shot(page, "dark-dashboard");

    await page.getByRole("button", { name: "화이트 모드로 바꾸기" }).click();
    await expect(root).toHaveAttribute("data-theme", "light");
    const lightBackground = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    expect(lightBackground).not.toBe(darkBackground);
    await shot(page, "light-dashboard");
    for (const [menu, name] of [["고객 관리", "customers"], ["재고 · 입고", "inventory"], ["수납 · 환불", "payments"], ["매출 · 정산", "sales"]]) {
      await goTo(page, menu);
      await shot(page, `light-${name}`);
    }

    await expect(page.getByRole("button", { name: "다크 모드로 바꾸기" })).toBeVisible();
    await goTo(page, "고객 관리");
    await page.getByRole("button", { name: "+ 고객 등록", exact: true }).click();
    await shot(page, "light-customer-dialog");
    await page.keyboard.press("Escape");

    await page.reload();
    await expect(root).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: "다크 모드로 바꾸기" }).click();
    await expect(root).toHaveAttribute("data-theme", "dark");
  });
});

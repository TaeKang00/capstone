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

test("간편 급여는 직원별 한 줄로 저장하고 지급 완료까지 기록한다", async ({ page }) => {
  await setupOwner(page, { advanced: false });
  const admin = await adminState(page);
  const owner = admin.data.staff[0];
  const service = (await adminAction(page, "service.save", { name: "급여 확인 펌", price: 200000, duration: 60, materials: [], active: true })).data.services[0];
  await action(page, "payment.create", {
    guestName: "급여 손님", staffId: owner.id,
    lines: [{ type: "service", refId: service.id, quantity: 1 }], discount: 0, method: "card", reference: "", notes: "",
  });
  await page.reload();
  await unlockOwner(page);
  await page.getByRole("navigation", { name: "원장 관리 메뉴" }).getByRole("button", { name: /^급여/ }).click();
  await expect(page.getByRole("heading", { name: /월 지급 기록$/ })).toBeVisible();
  const row = page.getByRole("row", { name: new RegExp(owner.name) });
  await expect(row).toContainText("200,000원");
  await page.getByLabel(`${owner.name} 기본급`).fill("2000000");
  await page.getByLabel(`${owner.name} 인센티브 비율`).fill("10");
  await page.getByLabel(`${owner.name} 공제 합계`).fill("100000");
  await expect(row).toContainText("20,000원");
  await expect(row).toContainText("1,920,000원");
  await page.getByRole("button", { name: `${owner.name} 급여 저장`, exact: true }).click();
  await expect(row).toContainText("작성 중");
  await page.getByRole("button", { name: `${owner.name} 급여 지급 완료`, exact: true }).click();
  await expect(row).toContainText("지급 완료");
  const record = (await adminState(page)).data.payroll[0];
  expect(record.status).toBe("paid");
  expect(record.netPay).toBe(1920000);
  expect(record.commission).toBe(20000);
});

test("발주 등록에서 최근 발주를 불러오고, 간편 화면에서는 한 번에 지급 완료로 표시한다", async ({ page }) => {
  await setupOwner(page, { advanced: false });
  let r = await action(page, "supplier.save", { name: "다시 시킬 거래처", contact: "", phone: "", note: "", active: true });
  const supplierId = r.data.suppliers[0].id;
  r = await action(page, "inventory.item", { name: "다시 시킬 샴푸", kind: "판매 상품", unit: "개", min: 5, price: 10000, purchasePrice: 5000, supplierId, active: true });
  const item = r.data.items[0];
  await action(page, "purchase.create", { supplierId, date: today(), lines: [{ itemId: item.id, quantity: 7, unitCost: 4800 }] });
  await page.reload();
  await goTo(page, "발주 · 거래처");
  await page.getByRole("button", { name: "발주 등록", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "발주 등록", exact: true });
  await dialog.getByRole("button", { name: /다시 시킬 거래처 .* 발주 불러오기/ }).click();
  await expect(dialog.getByRole("status")).toContainText("1품목을 담았어요");
  await expect(dialog.getByLabel("발주 거래처", { exact: true })).toHaveValue(supplierId);
  await expect(dialog).toContainText("33,600");
  await dialog.getByRole("button", { name: "발주 저장", exact: true }).click();
  await expect(dialog).toBeHidden();
  const orders = (await adminState(page)).data.purchaseOrders;
  expect(orders).toHaveLength(2);
  expect(orders[1].lines.map((l) => [l.itemId, l.quantity, l.unitCost])).toEqual([[item.id, 7, 4800]]);

  await page.getByRole("button", { name: /다시 시킬 거래처 .* 발주 상세/ }).first().click();
  await expect(page.getByRole("button", { name: "분할 지급과 환급", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "발주서 인쇄", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "지급 완료로 표시", exact: true }).click();
  await expect(page.getByText("지급 완료로 표시했어요")).toBeVisible();
  expect((await adminState(page)).data.purchaseOrders.filter((o) => o.paid)).toHaveLength(1);
});

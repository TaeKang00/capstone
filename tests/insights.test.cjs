"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const load = () => import("../src/pages/insights.js");

const tx = (date, customerId, lines = [], extra = {}) => ({
  date, customerId, total: lines.reduce((s, l) => s + l.total, 0), lines, status: "paid", ...extra,
});
const service = (name, total, quantity = 1) => ({ type: "service", name, total, quantity });

test("monthly goal progress counts net sales and the pace by business days", async () => {
  const { goalProgress } = await load();
  const data = {
    store: { closedWeekdays: [1] }, // closed on Mondays
    transactions: [
      tx("2026-11-03", "c1", [service("커트", 300000)]),
      tx("2026-11-10", "c1", [service("펌", 200000)]),
      tx("2026-10-08", "c1", [service("커트", 100000)]),
      tx("2026-10-20", "c1", [service("커트", 900000)]),
    ],
    refunds: [{ date: "2026-11-11", amount: 100000 }],
  };
  const p = goalProgress(data, "2026-11-15", 1000000);
  assert.equal(p.net, 400000);
  assert.equal(p.ratio, 0.4);
  assert.equal(p.remaining, 600000);
  // November 2026 has 30 days, 5 of them Mondays: 25 business days, 13 of them by the 15th.
  assert.equal(p.daysLeft, 12);
  assert.equal(p.expected, 13 / 25);
  // Last month up to the 15th was 100,000.
  assert.equal(p.versusLastMonth, 300000);
});

test("top services ranks paid services and leaves out refunded and replaced payments", async () => {
  const { topServices } = await load();
  const data = {
    transactions: [
      tx("2026-11-01", "c1", [service("커트", 25000), { type: "product", name: "샴푸", total: 28000, quantity: 1 }]),
      tx("2026-11-02", "c2", [service("커트", 25000)]),
      tx("2026-11-03", "c3", [service("펌", 120000)]),
      tx("2026-11-04", "c4", [service("펌", 120000)], { status: "refunded" }),
      tx("2026-11-05", "c5", [service("염색", 70000)], { replacedBy: "T9" }),
      tx("2026-10-05", "c5", [service("염색", 70000)]),
    ],
  };
  assert.deepEqual(topServices(data, "2026-11"), [
    { name: "커트", count: 2, amount: 50000 },
    { name: "펌", count: 1, amount: 120000 },
  ]);
});

test("busy hours counts each hour a booking covers and skips cancelled ones", async () => {
  const { busyHours } = await load();
  const data = {
    store: { open: 600, close: 1200, closedWeekdays: [1] },
    appointments: [
      { date: "2026-11-28", start: 660, duration: 90, status: "completed" }, // Saturday 11:00-12:30
      { date: "2026-11-21", start: 690, duration: 30, status: "booked" }, // Saturday 11:30-12:00
      { date: "2026-11-28", start: 660, duration: 60, status: "cancelled" },
      { date: "2026-10-01", start: 660, duration: 60, status: "completed" }, // older than 4 weeks
    ],
  };
  const grid = busyHours(data, "2026-11-30");
  assert.deepEqual(grid.days, [2, 3, 4, 5, 6, 0]);
  assert.equal(grid.hours[0], 10);
  assert.equal(grid.hours.at(-1), 19);
  assert.equal(grid.counts["6-11"], 2);
  assert.equal(grid.counts["6-12"], 1);
  assert.deepEqual(grid.peak, { day: 6, hour: 11, count: 2 });
});

test("customers are due back only when a week past their usual cycle with no booking ahead", async () => {
  const { lapsedCustomers, visitCycle } = await load();
  assert.equal(visitCycle(["2026-11-01"], "2026-11-30"), null);
  assert.deepEqual(visitCycle(["2026-09-01", "2026-09-29", "2026-10-27"], "2026-11-30"), {
    cycle: 28, last: "2026-10-27", next: "2026-11-24", late: 6,
  });
  const data = {
    customers: [
      { id: "late", name: "늦은 손님" },
      { id: "booked", name: "예약한 손님" },
      { id: "fresh", name: "최근 손님" },
      { id: "gone", name: "보관 손님", archived: true },
    ],
    transactions: [
      tx("2026-08-01", "late"), tx("2026-08-29", "late"), tx("2026-09-26", "late"),
      tx("2026-08-01", "booked"), tx("2026-08-29", "booked"),
      tx("2026-10-20", "fresh"), tx("2026-11-17", "fresh"),
      tx("2026-06-01", "gone"), tx("2026-07-01", "gone"),
    ],
    appointments: [{ customerId: "booked", date: "2026-12-05", status: "booked" }],
  };
  const rows = lapsedCustomers(data, "2026-11-30");
  assert.deepEqual(rows.map((row) => row.customer.id), ["late"]);
  assert.equal(rows[0].cycle, 28);
  assert.equal(rows[0].late, 37);
});

// Numbers behind the home-screen insight cards and the customer revisit cycle.
// Pure functions over the shared state so they can be unit-tested without a browser.

const DAY = 86400000;
const time = (day) => Date.parse(`${day}T00:00:00Z`);
export const dayDiff = (later, earlier) => Math.round((time(later) - time(earlier)) / DAY);
export const addDays = (day, count) => new Date(time(day) + count * DAY).toISOString().slice(0, 10);
const weekdayOf = (day) => new Date(time(day)).getUTCDay();
const lastDayOf = (month) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
const previousMonth = (month) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
const counted = (tx) => tx.status !== "refunded" && !tx.replacedBy;

/** Net sales (payments minus refunds) inside one month, up to and including `until`. */
export function monthNet(data, month, until) {
  const inRange = (day) => day.startsWith(month) && day <= until;
  return (
    (data.transactions || []).filter((t) => inRange(t.date)).reduce((sum, t) => sum + t.total, 0) -
    (data.refunds || []).filter((r) => inRange(r.date)).reduce((sum, r) => sum + r.amount, 0)
  );
}

/** Progress toward the monthly goal, with the pace expected by today's share of business days. */
export function goalProgress(data, today, goal) {
  const month = today.slice(0, 7);
  const closed = data.store?.closedWeekdays || [];
  const days = Array.from({ length: lastDayOf(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const open = days.filter((day) => !closed.includes(weekdayOf(day)));
  const elapsed = open.filter((day) => day <= today).length;
  const net = monthNet(data, month, today);
  const before = previousMonth(month);
  const sameDay = `${before}-${String(Math.min(Number(today.slice(8, 10)), lastDayOf(before))).padStart(2, "0")}`;
  return {
    net,
    ratio: goal > 0 ? net / goal : 0,
    expected: open.length ? elapsed / open.length : 0,
    remaining: Math.max(0, goal - net),
    daysLeft: open.length - elapsed,
    versusLastMonth: net - monthNet(data, before, sameDay),
  };
}

/** Services paid for most often in a month: [{ name, count, amount }]. */
export function topServices(data, month, limit = 5) {
  const rows = new Map();
  for (const tx of (data.transactions || []).filter((t) => t.date.startsWith(month) && counted(t)))
    for (const line of tx.lines || []) {
      if (line.type !== "service") continue;
      const row = rows.get(line.name) || { name: line.name, count: 0, amount: 0 };
      row.count += line.quantity || 1;
      row.amount += line.total ?? 0;
      rows.set(line.name, row);
    }
  return [...rows.values()].sort((a, b) => b.count - a.count || b.amount - a.amount).slice(0, limit);
}

/** Bookings per weekday and hour over the last `weeks` weeks (cancelled and no-show left out). */
export function busyHours(data, today, weeks = 4) {
  const from = addDays(today, -7 * weeks + 1);
  const closed = data.store?.closedWeekdays || [];
  const open = Number.isFinite(data.store?.open) ? data.store.open : 600;
  const close = Number.isFinite(data.store?.close) ? data.store.close : 1200;
  const hours = [];
  for (let h = Math.floor(open / 60); h < Math.ceil(close / 60); h++) hours.push(h);
  // Monday first, closed weekdays left out.
  const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => !closed.includes(d));
  const counts = {};
  let max = 0;
  let peak = null;
  for (const a of data.appointments || []) {
    if (a.date < from || a.date > today || ["cancelled", "no_show"].includes(a.status)) continue;
    const day = weekdayOf(a.date);
    const first = Math.floor(a.start / 60);
    const last = Math.floor((a.start + Math.max(1, a.duration) - 1) / 60);
    for (let h = first; h <= last; h++) {
      const key = `${day}-${h}`;
      counts[key] = (counts[key] || 0) + 1;
      if (counts[key] > max) {
        max = counts[key];
        peak = { day, hour: h, count: max };
      }
    }
  }
  return { days, hours, counts, max, peak };
}

/** Distinct days a customer paid for a visit, oldest first. */
export function visitDays(data, customerId) {
  return [
    ...new Set(
      (data.transactions || [])
        .filter((t) => t.customerId === customerId && counted(t))
        .map((t) => t.date),
    ),
  ].sort();
}

/**
 * Usual gap between visits and how late the customer is now.
 * Needs at least two visit days; the cycle is the median gap, never under two weeks.
 */
export function visitCycle(days, today) {
  if (days.length < 2) return null;
  const gaps = days.slice(1).map((day, i) => dayDiff(day, days[i])).sort((a, b) => a - b);
  const middle = Math.floor(gaps.length / 2);
  const median = gaps.length % 2 ? gaps[middle] : (gaps[middle - 1] + gaps[middle]) / 2;
  const cycle = Math.max(14, Math.round(median));
  const last = days[days.length - 1];
  return { cycle, last, next: addDays(last, cycle), late: dayDiff(today, last) - cycle };
}

/** Customers at least a week past their usual cycle with no booking ahead, latest first. */
export function lapsedCustomers(data, today) {
  const booked = new Set(
    (data.appointments || [])
      .filter((a) => a.date >= today && ["booked", "checked_in", "in_service"].includes(a.status))
      .map((a) => a.customerId),
  );
  return (data.customers || [])
    .filter((c) => !c.archived && !booked.has(c.id))
    .map((c) => ({ customer: c, ...visitCycle(visitDays(data, c.id), today) }))
    .filter((row) => row.cycle && row.late >= 7)
    .sort((a, b) => b.late - a.late);
}

export const weeksLabel = (days) => `${Math.max(1, Math.round(days / 7))}주`;

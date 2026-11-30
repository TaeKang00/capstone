import React from "react";
import { timeLabel } from "../api";
import { STATUS, WEEKDAYS } from "./operations-utils";
import { Columns } from "../components/Charts";
import "./Dashboard.css";

// Visual blocks for the home dashboard: today's timetable, the last 7 days of sales,
// and stock against each item's refill level. Colors come from theme tokens only.

export const nowMinutes = () => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date())
    .split(":")
    .map(Number);
  return h * 60 + m;
};

export const shiftDay = (value, days) =>
  new Date(Date.parse(`${value}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/** Net sales for one day: payments minus refunds made that day. */
export const dayNet = (data, day) =>
  data.transactions.filter((t) => t.date === day).reduce((sum, t) => sum + t.total, 0) -
  data.refunds.filter((r) => r.date === day).reduce((sum, r) => sum + r.amount, 0);

const won = (value) => `${Math.round(value).toLocaleString("ko-KR")}원`;
const compactWon = (value) => {
  const abs = Math.abs(value);
  if (abs < 10000) return value.toLocaleString("ko-KR");
  const man = value / 10000;
  return `${Number.isInteger(man) || abs >= 1000000 ? Math.round(man) : man.toFixed(1)}만`;
};
const weekday = (day) => WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
const monthDay = (day) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;

const TIMELINE_ORDER = ["booked", "checked_in", "in_service", "completed"];

/** One row per designer with today's bookings laid out on the store's opening hours. */
export function TodayTimeline({ data, appointments, user, onOpen }) {
  const designer = user.role === "designer";
  const open = Number.isFinite(data.store?.open) ? data.store.open : 600;
  const close = Number.isFinite(data.store?.close) ? data.store.close : 1200;
  const first = Math.min(open, ...appointments.map((a) => a.start));
  const last = Math.max(close, ...appointments.map((a) => a.start + a.duration));
  const start = Math.floor(first / 60) * 60;
  const end = Math.max(start + 60, Math.ceil(last / 60) * 60);
  const span = end - start;
  const step = span > 12 * 60 ? 120 : 60;
  const ticks = [];
  for (let t = start; t <= end; t += step) ticks.push(t);
  const now = nowMinutes();
  const pct = (minutes) => `${((minutes - start) / span) * 100}%`;

  const staffRows = data.staff.filter(
    (s) =>
      (designer ? s.id === user.staffId : s.status === "active" && s.role !== "reception") ||
      appointments.some((a) => a.staffId === s.id),
  );
  const rows = staffRows.map((s) => ({
    id: s.id,
    name: s.name,
    items: appointments.filter((a) => a.staffId === s.id),
  }));
  const unassigned = appointments.filter((a) => !staffRows.some((s) => s.id === a.staffId));
  if (unassigned.length) rows.push({ id: "none", name: "담당 미정", items: unassigned });
  rows.sort((a, b) => (b.items.length > 0) - (a.items.length > 0));

  const counts = TIMELINE_ORDER.map((status) => [
    status,
    appointments.filter((a) => a.status === status).length,
  ]);
  const customerName = (a) =>
    data.customers.find((c) => c.id === a.customerId)?.name || a.guestName || "방문 고객";
  const serviceNames = (a) =>
    a.serviceIds
      .map((id) => data.services.find((s) => s.id === id)?.name)
      .filter(Boolean)
      .join(", ");

  return (
    <section className="card home-viz home-timeline" aria-labelledby="home-timeline-title">
      <div className="home-viz-head">
        <div>
          <h2 id="home-timeline-title">{designer ? "내 시간표" : "디자이너별 시간표"}</h2>
          <p className="small muted">
            영업 {timeLabel(open)}부터 {timeLabel(close)}까지, 막대를 누르면 예약을 열어요
          </p>
        </div>
        <ul className="tl-legend" aria-label="예약 상태별 건수">
          {counts.map(([status, count]) => (
            <li key={status}>
              <span className={`tl-swatch tl-${status}`} aria-hidden="true" />
              {STATUS[status].label} {count}
            </li>
          ))}
        </ul>
      </div>
      {rows.length === 0 ? (
        <p className="muted">예약을 받을 디자이너가 없어요</p>
      ) : (
        <div className="tl-scroll">
          <div className="tl-board">
            <div className="tl-axis" aria-hidden="true">
              <span className="tl-who" />
              <div className="tl-track">
                {ticks.map((t) => (
                  <span key={t} className="tl-tick" style={{ left: pct(t) }}>
                    {timeLabel(t)}
                  </span>
                ))}
              </div>
            </div>
            {rows.map((row) => (
              <div className="tl-row" key={row.id}>
                <span className="tl-who">
                  <strong>{row.name}</strong>
                  <small>{row.items.length ? `${row.items.length}건` : "비어 있음"}</small>
                </span>
                <div className="tl-track">
                  {ticks.map((t) => (
                    <span key={t} className="tl-grid" style={{ left: pct(t) }} aria-hidden="true" />
                  ))}
                  {now >= start && now <= end && (
                    <span className="tl-now" style={{ left: pct(now) }} aria-hidden="true" />
                  )}
                  {row.items.map((a) => {
                    const name = customerName(a);
                    const label = `${timeLabel(a.start)}부터 ${a.duration}분, ${name} 님, ${serviceNames(a) || "시술 미정"}, ${STATUS[a.status]?.label || ""}`;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        className={`tl-bar tl-${a.status}${(a.duration / span) * 100 < 7 ? " is-narrow" : ""}`}
                        style={{ left: pct(a.start), width: `${(a.duration / span) * 100}%` }}
                        aria-label={label}
                        title={label}
                        onClick={() => onOpen(a)}
                      >
                        <span className="tl-bar-time">{timeLabel(a.start)}</span>
                        <span className="tl-bar-name">{name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {now >= start && now <= end && (
              <div className="tl-now-label-row" aria-hidden="true">
                <span className="tl-who" />
                <div className="tl-track">
                  <span className="tl-now-label" style={{ left: pct(now) }}>
                    지금 {timeLabel(now)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** Column chart of net sales for the last 7 days, today highlighted. */
export function SalesWeek({ data, date, title, onOpenDay }) {
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(date, i - 6));
  const values = days.map((day) => dayNet(data, day));
  const total = values.reduce((sum, v) => sum + v, 0);
  const activeDays = values.filter((v) => v !== 0).length;
  return (
    <section className="card home-viz home-week" aria-labelledby="home-week-title">
      <div className="home-viz-head">
        <div>
          <h2 id="home-week-title">{title}</h2>
          <p className="small muted">
            7일 합계 {won(total)}
            {activeDays ? `, 결제 있는 날 평균 ${won(total / activeDays)}` : ""}
          </p>
        </div>
      </div>
      <Columns
        items={days.map((day, i) => ({
          key: day,
          label: i === days.length - 1 ? "오늘" : weekday(day),
          value: values[i],
          highlight: i === days.length - 1,
          aria: `${monthDay(day)} ${weekday(day)}요일 순매출 ${won(values[i])}`,
        }))}
        format={compactWon}
        onPick={(item) => onOpenDay(item.key)}
        empty="최근 7일 결제 기록이 없어요"
      />
    </section>
  );
}

/** Items closest to (or under) their refill level, as meters against 2x the level. */
export function StockStatus({ items, onOpen }) {
  const rows = items
    .filter((item) => item.active !== false && Number(item.min) > 0)
    .map((item) => ({ ...item, ratio: item.qty / item.min }))
    .sort((a, b) => a.ratio - b.ratio)
    .slice(0, 5);
  if (!rows.length) return null;
  const lowCount = items.filter((i) => i.active !== false && Number(i.min) > 0 && i.qty <= i.min).length;
  return (
    <section className="card home-viz home-stock" aria-labelledby="home-stock-title">
      <div className="home-viz-head">
        <div>
          <h2 id="home-stock-title">재고 상태</h2>
          <p className="small muted">
            {lowCount ? `보충 기준 이하 ${lowCount}품목` : "모든 품목이 보충 기준보다 많아요"}
          </p>
        </div>
      </div>
      <ul className="stock-list">
        {rows.map((item) => {
          const low = item.qty <= item.min;
          const fill = Math.max(0, Math.min(1, item.qty / (item.min * 2))) * 100;
          const unit = item.unit || "개";
          return (
            <li key={item.id}>
              <button
                type="button"
                className="stock-row"
                onClick={() => onOpen(low)}
                aria-label={`${item.name} ${item.qty}${unit}, 보충 기준 ${item.min}${unit}${low ? ", 보충 필요" : ""}`}
              >
                <span className="stock-top">
                  <span className="stock-name">{item.name}</span>
                  <span className={`stock-qty${low ? " is-low" : ""}`}>
                    {low && <span className="stock-flag">보충</span>}
                    {item.qty}
                    <small>/{item.min}{unit}</small>
                  </span>
                </span>
                <span className="stock-meter" aria-hidden="true">
                  <span className={`stock-fill${low ? " is-low" : ""}`} style={{ width: `${fill}%` }} />
                  <span className="stock-mark" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="small muted stock-note">세로선이 보충 기준 수량이에요</p>
    </section>
  );
}

/** Thin progress meter used inside the home stat tiles. */
export function Meter({ value, total, label }) {
  const width = total > 0 ? Math.min(1, value / total) * 100 : 0;
  return (
    <span className="home-meter-wrap">
      <span className="home-meter" aria-hidden="true">
        <span style={{ width: `${width}%` }} />
      </span>
      <span className="home-stat-sub">{label}</span>
    </span>
  );
}

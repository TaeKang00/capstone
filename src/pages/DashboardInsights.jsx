import React from "react";
import { HBars } from "../components/Charts";
import { WEEKDAYS } from "./operations-utils";
import { busyHours, goalProgress, lapsedCustomers, topServices, weeksLabel } from "./insights";
import "./Dashboard.css";

// Home-screen insight cards: monthly goal, popular services, busy hours, customers due back.

const man = (value) => {
  const abs = Math.abs(value);
  if (abs < 10000) return `${Math.round(value).toLocaleString("ko-KR")}원`;
  const v = value / 10000;
  return `${(Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString("ko-KR")}만원`;
};
const monthDay = (day) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
const pct = (ratio) => `${Math.round(ratio * 100)}%`;

/** Monthly net sales against the goal set in settings, with the pace expected by today. */
export function MonthGoal({ data, date, canSet, onOpen, onSet }) {
  const goal = Number(data.store?.monthlyGoal) || 0;
  const month = Number(date.slice(5, 7));
  if (!goal) {
    if (!canSet) return null;
    return (
      <section className="card goal-empty" aria-label="월 매출 목표">
        <span>
          <strong>{month}월 매출 목표를 정해 보세요</strong>
          <span className="small muted">목표를 정하면 여기에 달성률과 남은 금액이 보여요</span>
        </span>
        <button type="button" className="btn btn-secondary" onClick={onSet}>
          목표 정하기
        </button>
      </section>
    );
  }
  const p = goalProgress(data, date, goal);
  const fill = Math.max(0, Math.min(1, p.ratio)) * 100;
  const pace = Math.max(0, Math.min(1, p.expected)) * 100;
  const behind = p.ratio < p.expected;
  return (
    <section className="card goal" aria-labelledby="home-goal-title">
      <button type="button" className="goal-left" onClick={onOpen} aria-label={`${month}월 매출 목표 달성률 ${pct(p.ratio)}, 매출 화면 열기`}>
        <h2 id="home-goal-title">{month}월 매출 목표</h2>
        <span className="goal-pct">{pct(p.ratio)}</span>
        <span className="small muted">
          목표 {man(goal)} 중 {man(p.net)}
        </span>
      </button>
      <div className="goal-mid">
        <div
          className="goal-track"
          role="img"
          aria-label={`달성 ${pct(p.ratio)}, 오늘까지 예상 ${pct(p.expected)}`}
        >
          <span className="goal-fill" style={{ width: `${fill}%` }} />
          <span className="goal-pace" style={{ left: `${pace}%` }} />
          <span className="goal-pace-label" style={{ left: `${Math.max(10, Math.min(90, pace))}%` }}>
            오늘까지 예상선 {pct(p.expected)}
          </span>
        </div>
        <div className="goal-ends">
          <span>0</span>
          <span className={behind ? "tone-warn-text" : "tone-up"}>
            {behind ? "예상선보다 느려요" : "예상선보다 앞서 있어요"}
          </span>
          <span>{man(goal)}</span>
        </div>
      </div>
      <dl className="goal-right">
        <div>
          <dt>남은 금액</dt>
          <dd>{p.remaining > 0 ? man(p.remaining) : "달성"}</dd>
        </div>
        <div>
          <dt>남은 영업일</dt>
          <dd>{p.daysLeft}일</dd>
        </div>
        <div>
          <dt>지난달 같은 날보다</dt>
          <dd className={p.versusLastMonth > 0 ? "tone-up" : p.versusLastMonth < 0 ? "tone-down" : ""}>
            {p.versusLastMonth === 0 ? "같아요" : `${p.versusLastMonth > 0 ? "▲" : "▼"} ${man(Math.abs(p.versusLastMonth))}`}
          </dd>
        </div>
      </dl>
    </section>
  );
}

/** Most-paid services this month. */
export function TopServices({ data, date, mine }) {
  const rows = topServices(data, date.slice(0, 7));
  return (
    <section className="card home-viz" aria-labelledby="home-top-title">
      <div className="home-viz-head">
        <div>
          <h2 id="home-top-title">{mine ? "이번 달 내 인기 시술" : "이번 달 인기 시술"}</h2>
          <p className="small muted">결제 건수 기준 상위 {Math.max(rows.length, 1)}개</p>
        </div>
      </div>
      {rows.length ? (
        <HBars
          items={rows.map((row) => ({ key: row.name, label: row.name, value: row.count, amount: row.amount }))}
          format={(count, item) => (
            <>
              {count}회<span className="hbar-amount">{man(item.amount)}</span>
            </>
          )}
        />
      ) : (
        <p className="small muted">이번 달 시술 결제 기록이 없어요</p>
      )}
    </section>
  );
}

/** Weekday by hour grid of recent bookings; darker means busier. */
export function BusyHours({ data, date, mine }) {
  const grid = busyHours(data, date);
  const level = (count) => (grid.max > 0 && count > 0 ? Math.max(1, Math.ceil((count / grid.max) * 4)) : 0);
  return (
    <section className="card home-viz" aria-labelledby="home-busy-title">
      <div className="home-viz-head">
        <div>
          <h2 id="home-busy-title">{mine ? "내 바쁜 시간대" : "바쁜 시간대"}</h2>
          <p className="small muted">최근 4주 예약, 색이 진할수록 많아요</p>
        </div>
      </div>
      <div
        className="heat"
        style={{ gridTemplateColumns: `28px repeat(${grid.hours.length}, minmax(0, 1fr))` }}
        role="table"
        aria-label="요일과 시간별 예약 수"
      >
        <span role="presentation" />
        {grid.hours.map((h) => (
          <span key={h} className="heat-hour" role="presentation">
            {h}
          </span>
        ))}
        {grid.days.map((d) => (
          <React.Fragment key={d}>
            <span className="heat-day" role="presentation">
              {WEEKDAYS[d]}
            </span>
            {grid.hours.map((h) => {
              const count = grid.counts[`${d}-${h}`] || 0;
              const text = `${WEEKDAYS[d]}요일 ${h}시 예약 ${count}건`;
              return <i key={h} className={`heat-cell l${level(count)}`} role="cell" aria-label={text} title={text} />;
            })}
          </React.Fragment>
        ))}
      </div>
      <div className="heat-legend" aria-hidden="true">
        적음 <i className="heat-cell l0" />
        <i className="heat-cell l1" />
        <i className="heat-cell l2" />
        <i className="heat-cell l3" />
        <i className="heat-cell l4" /> 많음
      </div>
      <p className="small muted heat-peak">
        {grid.peak
          ? `가장 붐비는 때: ${WEEKDAYS[grid.peak.day]}요일 ${grid.peak.hour}시대 (4주 동안 ${grid.peak.count}건)`
          : "최근 4주 예약이 없어요"}
      </p>
    </section>
  );
}

/** Customers past their usual visit cycle with no booking ahead. */
export function LapsedCustomers({ data, date, onOpen, onAll }) {
  const rows = lapsedCustomers(data, date);
  return (
    <section className="card home-viz" aria-labelledby="home-lapsed-title">
      <div className="home-viz-head">
        <div>
          <h2 id="home-lapsed-title">재방문 챙길 손님</h2>
          <p className="small muted">평소 오던 간격보다 늦어진 손님</p>
        </div>
      </div>
      {rows.length ? (
        <>
          <ul className="lapsed">
            {rows.slice(0, 4).map((row) => (
              <li key={row.customer.id}>
                <button type="button" onClick={() => onOpen(row.customer)} aria-label={`${row.customer.name} 님, ${weeksLabel(row.late)} 늦음, 고객 화면 열기`}>
                  <span className="lapsed-avatar" aria-hidden="true">
                    {row.customer.name.slice(0, 1)}
                  </span>
                  <span className="lapsed-who">
                    <strong>{row.customer.name}</strong>
                    <span>
                      {monthDay(row.last)} 방문, {weeksLabel(row.cycle)} 주기
                    </span>
                  </span>
                  <span className="lapsed-late">{weeksLabel(row.late)} 늦음</span>
                </button>
              </li>
            ))}
          </ul>
          {rows.length > 4 && (
            <button type="button" className="lapsed-more" onClick={onAll}>
              고객 화면에서 모두 보기 ({rows.length}명) →
            </button>
          )}
        </>
      ) : (
        <p className="small muted">지금 챙길 손님이 없어요. 두 번 이상 온 손님이 평소보다 한 주 넘게 늦으면 여기에 나와요</p>
      )}
    </section>
  );
}

import React from "react";
import "./Charts.css";

// Small chart pieces shared by pages. Colors come from theme tokens, so every chart
// works in dark mode and white mode. Each mark has an accessible label with its value.

const won = (value) => `${Math.round(value).toLocaleString("ko-KR")}원`;

/** Vertical columns. items: [{ key, label, value, aria, highlight }]. */
export function Columns({ items, format = (v) => v.toLocaleString("ko-KR"), onPick, height = 200, empty }) {
  const max = Math.max(0, ...items.map((item) => item.value));
  const dense = items.length > 12;
  const Cell = onPick ? "button" : "div";
  return (
    <>
      <div
        className={`cols${dense ? " is-dense" : ""}`}
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, minHeight: height }}
      >
        {items.map((item) => {
          const h = max > 0 && item.value > 0 ? Math.max(3, (item.value / max) * 100) : 0;
          const top = max > 0 && item.value === max;
          return (
            <Cell
              key={item.key}
              {...(onPick ? { type: "button", onClick: () => onPick(item) } : { role: "img", tabIndex: 0 })}
              className={`col${item.highlight ? " is-on" : ""}${top ? " is-max" : ""}`}
              style={{ "--h": `${h}%` }}
              aria-label={item.aria || `${item.label} ${format(item.value)}`}
              title={item.aria || `${item.label} ${format(item.value)}`}
            >
              <span className="col-plot">
                <span className="col-value">{format(item.value)}</span>
                <span className="col-bar" />
              </span>
              <span className="col-label">{item.label}</span>
            </Cell>
          );
        })}
      </div>
      {max <= 0 && empty && <p className="small muted chart-empty">{empty}</p>}
    </>
  );
}

/** One segmented bar that shows how a total splits into up to three parts. */
export function ShareBar({ items, label, format = won, empty = "기록이 없어요" }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  return (
    <div className="share">
      <div className="share-bar" role="img" aria-label={`${label}: ${items.map((i) => `${i.label} ${format(i.value)}`).join(", ")}`}>
        {total > 0 ? (
          items
            .filter((item) => item.value > 0)
            .map((item) => (
              <span
                key={item.key}
                className={`share-seg cat-${items.indexOf(item) + 1}`}
                style={{ flexGrow: item.value }}
                title={`${item.label} ${format(item.value)}`}
              />
            ))
        ) : (
          <span className="share-seg is-empty" style={{ flexGrow: 1 }} />
        )}
      </div>
      <ul className="share-legend">
        {items.map((item, index) => (
          <li key={item.key}>
            <span className={`share-dot cat-${index + 1}`} aria-hidden="true" />
            <span className="share-name">{item.label}</span>
            <strong className="num">{format(item.value)}</strong>
            <span className="share-pct num">{total > 0 ? `${Math.round((item.value / total) * 100)}%` : "0%"}</span>
          </li>
        ))}
      </ul>
      {total <= 0 && <p className="small muted chart-empty">{empty}</p>}
    </div>
  );
}

/** Ranked horizontal bars. items: [{ key, label, value, note }]. */
export function HBars({ items, format = (v) => `${v}회` }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="hbars">
      {items.map((item) => (
        <li key={item.key}>
          <span className="hbar-top">
            <span className="hbar-name">{item.label}</span>
            <strong className="num">{format(item.value)}</strong>
          </span>
          <span className="hbar-track" aria-hidden="true">
            <span style={{ width: `${(item.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Thin progress bar with a caption. */
export function Progress({ value, total, label, tone = "accent" }) {
  const width = total > 0 ? Math.max(0, Math.min(1, value / total)) * 100 : 0;
  return (
    <span className="prog">
      <span className="prog-track" aria-hidden="true">
        <span className={`prog-fill tone-fill-${tone}`} style={{ width: `${width}%` }} />
      </span>
      {label && <span className="prog-label">{label}</span>}
    </span>
  );
}

/** One square per day of a month. days: [{ key, label, state, aria }]; legend: [[state, label]]. */
export function DayStrip({ days, legend, label }) {
  return (
    <div className="daystrip">
      <ol className="daystrip-days" aria-label={label}>
        {days.map((day) => (
          <li
            key={day.key}
            className={`day day-${day.state}${day.today ? " is-today" : ""}`}
            title={day.aria}
            aria-label={day.aria}
          >
            <span aria-hidden="true">{day.label}</span>
          </li>
        ))}
      </ol>
      <ul className="daystrip-legend">
        {legend.map(([state, text]) => (
          <li key={state}>
            <span className={`day day-${state} is-swatch`} aria-hidden="true" />
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}

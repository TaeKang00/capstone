import React, { useEffect, useRef, useState } from "react";
import "./Charts.css";

// Small chart pieces shared by pages. Colors come from theme tokens, so every chart
// works in dark mode and white mode. Each mark has an accessible label with its value.

const won = (value) => `${Math.round(value).toLocaleString("ko-KR")}원`;
const short = (n) =>
  Math.abs(n) >= 10000 ? `${Math.round(n / 10000).toLocaleString("ko-KR")}만` : String(Math.round(n));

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

/** Ranked horizontal bars. items: [{ key, label, value, note }]. */
export function HBars({ items, format = (v) => `${v}회` }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="hbars">
      {items.map((item) => (
        <li key={item.key}>
          <span className="hbar-top">
            <span className="hbar-name">{item.label}</span>
            <strong className="num">{format(item.value, item)}</strong>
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

/**
 * Line chart with a soft area, three grid lines and a hover tooltip.
 * points: [{ key, label, tick, v, c }]. onPick makes each point clickable.
 */
export function TrendChart({ name, points, ariaLabel, onPick, unit = "건" }) {
  const [hover, setHover] = useState(null);
  const W = 1200, left = 56, right = 1188, top = 16, bottom = 248;
  // The SVG scales with its box, so tick labels are sized in view units to render at 14px.
  const plotRef = useRef(null);
  const [tick, setTick] = useState(14);
  useEffect(() => {
    const node = plotRef.current;
    if (!node || typeof ResizeObserver === "undefined") return undefined;
    const update = () => node.clientWidth && setTick((14 * W) / node.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const vmax = Math.max(0, ...points.map((p) => p.v));
  const vmin = Math.min(0, ...points.map((p) => p.v));
  const range = vmax - vmin || 1;
  const nice = Math.pow(10, Math.floor(Math.log10(range)));
  const ymax = vmax > 0 ? Math.ceil(vmax / nice) * nice : 0;
  const ymin = vmin < 0 ? Math.floor(vmin / nice) * nice : 0;
  const yspan = ymax - ymin || 1;
  const step = points.length > 1 ? (right - left) / (points.length - 1) : 0;
  const xy = points.map((p, i) => ({
    x: points.length > 1 ? left + i * step : (left + right) / 2,
    y: bottom - ((p.v - ymin) / yspan) * (bottom - top),
  }));
  const zero = bottom - ((0 - ymin) / yspan) * (bottom - top);
  const line = xy.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = xy.length
    ? `${line} L${xy.at(-1).x.toFixed(1)} ${zero.toFixed(1)} L${xy[0].x.toFixed(1)} ${zero.toFixed(1)} Z`
    : "";
  const every = Math.max(1, Math.ceil(points.length / 10));
  const grid = [0, 0.5, 1].map((f) => {
    const value = ymin + yspan * f;
    const y = bottom - f * (bottom - top);
    return { y, value };
  });
  const hit = Math.max(step, 24);
  const h = hover != null && hover < points.length ? hover : null;
  return (
    <div className="sales-trend-plot" ref={plotRef} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} 280`} role="img" aria-label={ariaLabel || `${name} 순매출 선 그래프`}>
        {grid.map((g) => (
          <g key={g.y}>
            <line x1={left} x2={right} y1={g.y} y2={g.y} style={{ stroke: "var(--line)" }} strokeWidth="1" />
            <text x={left - 8} y={g.y + 4} textAnchor="end" style={{ fill: "var(--text-meta)" }} fontSize={tick}>
              {short(g.value)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % every === 0 ? (
            <text key={p.key} x={xy[i].x} y="276" textAnchor="middle" style={{ fill: "var(--text-meta)" }} fontSize={tick}>
              {p.tick}
            </text>
          ) : null,
        )}
        <path d={area} style={{ fill: "color-mix(in srgb, var(--accent) 10%, transparent)" }} stroke="none" />
        <path d={line} fill="none" style={{ stroke: "var(--accent)" }} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {points.length === 1 && <circle cx={xy[0].x} cy={xy[0].y} r="4" style={{ fill: "var(--accent)" }} />}
        {h != null && (
          <>
            <line x1={xy[h].x} x2={xy[h].x} y1={top} y2={bottom} style={{ stroke: "var(--line-strong)" }} strokeWidth="1" />
            <circle cx={xy[h].x} cy={xy[h].y} r="6" style={{ fill: "var(--accent)", stroke: "var(--panel)" }} strokeWidth="2" />
          </>
        )}
        {points.map((p, i) => (
          <rect
            key={p.key}
            x={xy[i].x - hit / 2}
            y="0"
            width={hit}
            height="256"
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onClick={onPick ? () => onPick(p) : undefined}
            style={onPick ? { cursor: "pointer" } : undefined}
          />
        ))}
      </svg>
      {h != null && (
        <div
          className="sales-trend-tip"
          role="status"
          style={{ left: `${Math.min(90, Math.max(10, (xy[h].x / W) * 100)).toFixed(1)}%` }}
        >
          <span>{points[h].label}</span>
          <strong>{won(points[h].v)}</strong>
          <span>{points[h].c ? `${points[h].c}${unit}` : "기록 없음"}</span>
        </div>
      )}
    </div>
  );
}

/** Ring that splits a total into parts. items: [{ key, label, value, color }]. */
export function Donut({ items, label, size = 132, children }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const r = 46;
  const C = 2 * Math.PI * r;
  const shown = items.filter((item) => item.value > 0);
  const gap = shown.length > 1 ? 3 : 0;
  let offset = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" role="img" aria-label={label}>
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="14" style={{ stroke: "var(--chip)" }} />
        {total > 0 &&
          shown.map((item) => {
            const length = (item.value / total) * C;
            const dash = Math.max(0.5, length - gap);
            const node = (
              <circle
                key={item.key}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                strokeWidth="14"
                strokeDasharray={`${dash} ${C - dash}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 60 60)"
                style={{ stroke: item.color }}
              >
                <title>{`${item.label} ${Math.round((item.value / total) * 100)}%`}</title>
              </circle>
            );
            offset += length;
            return node;
          })}
      </svg>
      <div className="donut-center">{children}</div>
    </div>
  );
}

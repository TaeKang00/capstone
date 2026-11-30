import React, { useEffect, useMemo, useState } from "react";
import { roleLabel, today } from "../api";
import { Badge, Button } from "../components/ui";
import { Icon } from "../components/Icon";
import { useViewState } from "../components/ViewState";
import "./Payroll.css";

// Simple payroll for small shops: one row per staff member with base pay, incentive rate
// and one deduction total. It uses the same payroll records and server rules as the full
// payslip screen, so turning on advanced features later shows the same data.

const format = (value) => Number(value || 0).toLocaleString("ko-KR");
// Tiles show very large totals in 억/만 units so they never outgrow the card; tables keep exact won.
const compact = (value) => {
  const v = Math.round(Number(value) || 0);
  if (Math.abs(v) < 100_000_000) return `${format(v)}원`;
  const eok = Math.trunc(v / 100_000_000);
  const man = Math.round(Math.abs(v % 100_000_000) / 10_000);
  return man ? `${format(eok)}억 ${format(man)}만원` : `${format(eok)}억원`;
};
const digits = (value) => Number(String(value).replace(/[^0-9]/g, "")) || 0;
const shiftMonth = (month, offset) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + offset, 1))
    .toISOString()
    .slice(0, 7);
const monthLabel = (month) => `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;
const dayLabel = (day) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
const STATUS = {
  none: ["미작성", "muted"],
  draft: ["작성 중", "warning"],
  finalized: ["확정", "muted"],
  paid: ["지급 완료", "success"],
};

/** Service sales net of refunds for one staff member in a month (the incentive base). */
function serviceSales(data, staffId, month) {
  let total = 0;
  for (const tx of data.transactions || []) {
    if (tx.staffId !== staffId) continue;
    const lines = (tx.lines || []).filter((line) => line.type === "service");
    if (tx.date.startsWith(month)) total += lines.reduce((sum, line) => sum + (line.total || 0), 0);
    for (const refund of data.refunds || [])
      if (refund.transactionId === tx.id && refund.date.startsWith(month))
        total -= (refund.lines || [])
          .filter((line) => lines.some((service) => service.id === line.lineId))
          .reduce((sum, line) => sum + (line.amount || 0), 0);
  }
  return total;
}

function Row({ data, staff, month, record, previous, runAction, notify }) {
  const source = record || previous;
  const initial = {
    basePay: source?.basePay || 0,
    rate: source?.commissionRate ?? 0,
    deduction: record ? record.deductionTotal || 0 : 0,
  };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  useEffect(() => setForm(initial), [record?.id, record?.updatedAt, month]);
  const status = record?.status || "none";
  const locked = status === "finalized" || status === "paid";
  const sales = record?.revenue?.net ?? serviceSales(data, staff.id, month);
  const incentive = locked
    ? record.commission
    : Math.round((Math.max(0, sales) * Math.round(Number(form.rate) * 100)) / 10000);
  const extra = record?.allowanceTotal || 0;
  const net = locked ? record.netPay : form.basePay + incentive + extra - form.deduction;
  const dirty =
    !record ||
    form.basePay !== (record.basePay || 0) ||
    Number(form.rate) !== Number(record.commissionRate ?? 0) ||
    form.deduction !== (record.deductionTotal || 0);
  const day = today();
  const monthStart = `${month}-01`;
  const future = month > day.slice(0, 7);

  const save = async () => {
    const keepDeductions = record && form.deduction === (record.deductionTotal || 0);
    const result = await runAction("payroll.save", {
      id: record?.id,
      staffId: staff.id,
      month,
      payDate: record?.payDate || (day > monthStart ? day : monthStart),
      basePay: form.basePay,
      commissionRate: Number(form.rate) || 0,
      allowances: record?.allowances || [],
      deductions: keepDeductions
        ? record.deductions
        : form.deduction > 0
          ? [{ name: "공제 합계", amount: form.deduction }]
          : [],
      workDays: record?.workDays ?? null,
      workHours: record?.workHours ?? null,
      overtimeHours: record?.overtimeHours ?? null,
      basis: record?.basis || "",
      notes: record?.notes || "",
    });
    return (result?.data?.payroll || []).find((row) => row.staffId === staff.id && row.month === month);
  };
  const run = async (work, message) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      notify(message);
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setBusy(false);
    }
  };
  const pay = () =>
    run(async () => {
      let target = record;
      if (!locked && dirty) target = await save();
      if (target.status === "draft") await runAction("payroll.finalize", { id: target.id });
      await runAction("payroll.paid", { id: target.id, paidDate: day });
    }, `${staff.name} 님 급여를 지급 완료로 기록했어요`);

  const numberInput = (key, label, suffix) => (
    <label className="pays-input">
      <span className="sr-only">
        {staff.name} {label}
      </span>
      <input
        inputMode="decimal"
        disabled={locked || busy}
        value={key === "rate" ? form.rate : format(form[key])}
        onChange={(e) =>
          setForm({
            ...form,
            [key]:
              key === "rate"
                ? e.target.value.replace(/[^0-9.]/g, "").slice(0, 5)
                : Math.min(digits(e.target.value), 1_000_000_000),
          })
        }
      />
      <span aria-hidden="true">{suffix}</span>
    </label>
  );

  return (
    <tr>
      <th scope="row">
        <strong>{staff.name}</strong>
        <span className="small muted">{staff.title || roleLabel(staff.role)}</span>
      </th>
      <td>{numberInput("basePay", "기본급", "원")}</td>
      <td className="num pays-muted">{format(sales)}원</td>
      <td>{numberInput("rate", "인센티브 비율", "%")}</td>
      <td className="num">{format(incentive)}원</td>
      <td>{numberInput("deduction", "공제 합계", "원")}</td>
      <td className="num">
        <strong>{format(net)}원</strong>
        {extra > 0 && <span className="small muted pays-sub">추가 지급 {format(extra)}원 포함</span>}
      </td>
      <td>
        <Badge tone={STATUS[status][1]}>{STATUS[status][0]}</Badge>
        {status === "paid" && record.paidDate && (
          <span className="small muted pays-sub">{dayLabel(record.paidDate)}</span>
        )}
      </td>
      <td className="pays-actions">
        {!locked && (
          <Button
            variant="secondary"
            busy={busy}
            disabled={!dirty || net < 0}
            aria-label={`${staff.name} 급여 저장`}
            onClick={() => run(save, `${staff.name} 님 급여를 저장했어요`)}
          >
            저장
          </Button>
        )}
        {status !== "paid" && (
          <Button
            variant="primary"
            busy={busy}
            disabled={future || net < 0 || (!record && form.basePay + incentive <= 0)}
            aria-label={`${staff.name} 급여 지급 완료`}
            onClick={pay}
          >
            지급 완료
          </Button>
        )}
      </td>
    </tr>
  );
}

export default function PayrollSimple({ data, runAction, notify }) {
  const [month, setMonth] = useViewState("payroll-simple", "month", () => today().slice(0, 7));
  const records = data.payroll || [];
  const rows = useMemo(
    () =>
      (data.staff || [])
        .filter((staff) => staff.status === "active" || records.some((r) => r.staffId === staff.id && r.month === month))
        .map((staff) => ({
          staff,
          record: records.find((r) => r.staffId === staff.id && r.month === month),
          previous: records
            .filter((r) => r.staffId === staff.id && r.month < month)
            .sort((a, b) => b.month.localeCompare(a.month))[0],
        })),
    [data.staff, records, month],
  );
  const paid = rows.filter((row) => row.record?.status === "paid");
  const total = rows.reduce((sum, row) => sum + (row.record?.netPay || 0), 0);
  const tiles = [
    ["이번 달 지급 합계", compact(total), total >= 100_000_000 ? `정확히 ${format(total)}원` : "저장한 급여 기준"],
    ["지급 완료", `${paid.length}명`, `전체 ${rows.length}명 중`],
    ["지급 전", `${rows.length - paid.length}명`, rows.length - paid.length ? "아래에서 지급 완료를 눌러 주세요" : "모두 지급했어요"],
  ];
  return (
    <div className="pay-page pays-page">
      <header className="pay-head">
        <div className="pay-head-text">
          <span className="muted">{monthLabel(month)} 귀속</span>
          <h1 className="page-title pay-title">급여</h1>
        </div>
        <div className="pays-month" role="group" aria-label="귀속월">
          <button type="button" className="icon-btn" aria-label="이전 달" onClick={() => setMonth(shiftMonth(month, -1))}>
            <Icon name="chevron-left" />
          </button>
          <strong>{monthLabel(month)}</strong>
          <button
            type="button"
            className="icon-btn"
            aria-label="다음 달"
            disabled={month >= today().slice(0, 7)}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <Icon name="chevron-right" />
          </button>
        </div>
      </header>
      <div className="home-stats">
        {tiles.map(([label, value, note]) => (
          <div key={label} className="home-stat">
            <span className="home-stat-label">{label}</span>
            <strong className="home-stat-value">{value}</strong>
            <span className="small muted">{note}</span>
          </div>
        ))}
      </div>
      <section className="panel" aria-labelledby="pays-title">
        <div className="panel-head">
          <h2 id="pays-title">{Number(month.slice(5, 7))}월 지급 기록</h2>
          <span className="small muted">인센티브는 그 달 시술 매출에 비율을 곱해 자동으로 계산해요</span>
        </div>
        {rows.length ? (
          <div className="pays-scroll">
            <table className="pays-table">
              <thead>
                <tr>
                  <th scope="col">직원</th>
                  <th scope="col">기본급</th>
                  <th scope="col">시술 매출</th>
                  <th scope="col">인센티브 비율</th>
                  <th scope="col">인센티브</th>
                  <th scope="col">공제 합계</th>
                  <th scope="col">지급액</th>
                  <th scope="col">상태</th>
                  <th scope="col">
                    <span className="sr-only">작업</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Row key={row.staff.id} data={data} month={month} runAction={runAction} notify={notify} {...row} />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">등록된 직원이 없어요. 직원 메뉴에서 먼저 등록해 주세요</p>
        )}
        <span className="small muted">
          공제 합계에는 세무사가 알려 준 세금과 4대보험 금액을 한 번에 적어요. 항목별 명세서와 인쇄가 필요하면
          설정에서 고급 기능 보기를 켜 주세요. 실제 이체와 세금 신고는 따로 처리해요
        </span>
      </section>
    </div>
  );
}

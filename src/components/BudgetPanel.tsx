import { useMemo } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Coins,
  Info,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import type { DayPlan, ExpenseItem, TripBudget } from '../types/trip';
import {
  computeBudgetRollover,
  formatHkd,
  formatJpy,
} from '../utils/finance';

interface BudgetPanelProps {
  days: DayPlan[];
  expenses: ExpenseItem[];
  budget: TripBudget;
  rate: number;
  onOpenEditor: () => void;
  onQuickAddExpense: (date: string) => void;
}

export function BudgetPanel({
  days,
  expenses,
  budget,
  rate,
  onOpenEditor,
  onQuickAddExpense,
}: BudgetPanelProps) {
  const summary = useMemo(
    () => computeBudgetRollover(days, expenses, budget),
    [days, expenses, budget]
  );

  return (
    <div className="stack-md">
      {/* Empty / Onboarding State */}
      {!summary.isConfigured ? (
        <section className="paper-panel stack-sm" style={{ textAlign: 'center', padding: '24px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--indigo)' }}>
            <Coins size={28} strokeWidth={1.6} />
          </div>
          <h2 className="section-title">設定你哋嘅當地現金預算</h2>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', lineHeight: 1.55 }}>
            填好整趟同每日預算後，系統會自動按日期讀取「公數分帳」消費——<strong>今日慳咗自動加落聽日，用多咗自動扣落聽日</strong>，行前支出唔會扣減當地現金！
          </p>
          {summary.totalInTripSpentJpy > 0 && (
            <p className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--indigo)' }}>
              目前已記錄行程日消費 {formatJpy(summary.totalInTripSpentJpy)}（≈ {formatHkd(summary.totalInTripSpentJpy * rate)}），設定預算後會自動開始結轉。
            </p>
          )}
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 4 }}>
            <button type="button" className="btn btn--primary" onClick={onOpenEditor}>
              <SlidersHorizontal size={15} strokeWidth={1.75} />
              立即設定總預算與每日預算
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Trip Cash Budget Summary */}
          <section className="stack-sm">
            <div className="colophon-grid">
              <div className="colophon-cell">
                <span className="colophon-key">整趟當地現金預算</span>
                <span className="colophon-val mono">{formatJpy(summary.totalTripBudgetJpy)}</span>
                <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  ≈ {formatHkd(summary.totalTripBudgetJpy * rate)}
                </span>
              </div>

              <div className="colophon-cell">
                <span className="colophon-key">
                  {summary.remainingTripJpy >= 0 ? '尚餘可用現金' : '整趟已超支'}
                </span>
                <span
                  className="colophon-val mono"
                  style={{
                    color: summary.remainingTripJpy >= 0 ? 'var(--pine)' : 'var(--accent-ink)',
                  }}
                >
                  {formatJpy(summary.remainingTripJpy)}
                </span>
                <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  ≈ {formatHkd(summary.remainingTripJpy * rate)}
                </span>
              </div>
            </div>

            {/* Progress Bar Panel */}
            <div className="paper-panel">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  gap: 8,
                  fontSize: 'var(--text-xs)',
                }}
              >
                <span style={{ color: 'var(--ink-2)', fontWeight: 600 }}>
                  行程日累計已用 {formatJpy(summary.totalInTripSpentJpy)}（{summary.spentPct}%）
                </span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={onOpenEditor}
                >
                  <SlidersHorizontal size={12} strokeWidth={1.75} />
                  修改預算
                </button>
              </div>
              <div className="budget-bar-track" aria-hidden="true">
                <div
                  className={`budget-bar-fill ${
                    summary.remainingTripJpy < 0 ? 'budget-bar-fill--over' : ''
                  }`}
                  style={{ width: `${summary.spentPct}%` }}
                />
              </div>
              {summary.unallocatedPoolJpy !== 0 && (
                <div
                  className="mono"
                  style={{
                    marginTop: 8,
                    fontSize: 'var(--text-xs)',
                    color: summary.unallocatedPoolJpy > 0 ? 'var(--pine)' : 'var(--accent-ink)',
                  }}
                >
                  {summary.unallocatedPoolJpy > 0
                    ? `備用未分配現金池：${formatJpy(summary.unallocatedPoolJpy)}（7 日合計 ${formatJpy(summary.allocatedDaysTotalJpy)}）`
                    : `留意：7 日原定預算合計（${formatJpy(summary.allocatedDaysTotalJpy)}）高於總預算 ${formatJpy(Math.abs(summary.unallocatedPoolJpy))}`}
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {/* Informational notice when pre-trip / out-of-range expenses exist */}
      {summary.ignoredOtherDateCount > 0 && (
        <div className="notice-strip">
          <Info size={15} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
          <span style={{ fontSize: 'var(--text-xs)', lineHeight: 1.5 }}>
            已自動忽略 <strong>{summary.ignoredOtherDateCount}</strong> 筆非行程日／出發前支出（共{' '}
            <span className="mono">{formatJpy(summary.ignoredOtherDateJpy)}</span>），只計算 12/11–12/17 當地現金消費。
          </span>
        </div>
      )}

      {/* Day-by-Day Rollover Cards */}
      <section className="stack-sm">
        <div className="section-head">
          <h2 className="section-title">
            {summary.isConfigured ? '每日預算自動結轉' : '每日消費概覽（未設預算）'}
          </h2>
          <span className="section-meta">
            {summary.isConfigured ? 'AUTO ROLLOVER' : 'DAILY LOG'}
          </span>
        </div>

        <div className="stack-sm">
          {summary.dayRows.map((row, idx) => {
            const isOver = summary.isConfigured && row.remainingJpy < 0;
            const isLastDay = idx === summary.dayRows.length - 1;
            const dayPct =
              row.availableJpy > 0
                ? Math.min(100, Math.max(0, Math.round((row.spentJpy / row.availableJpy) * 100)))
                : row.spentJpy > 0
                ? 100
                : 0;

            return (
              <article
                key={row.dayId}
                className={`budget-day-card ${isOver ? 'budget-day-card--over' : ''}`}
              >
                <div className="budget-day-head">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="tag tag--neutral mono">
                        Day {row.dayNumber} · {row.date.slice(5)} ({row.weekdayLabel})
                      </span>
                      <span className="tag tag--indigo">{row.region}</span>
                      {summary.isConfigured && row.isCustomBase && (
                        <span className="tag tag--ochre">自訂</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => onQuickAddExpense(row.date)}
                  >
                    <Plus size={12} strokeWidth={2} />
                    記呢日
                  </button>
                </div>

                {!summary.isConfigured ? (
                  <div className="budget-carry-foot">
                    <span style={{ color: 'var(--ink-2)' }}>
                      當日已記消費（{row.expenseCount} 筆）
                    </span>
                    <span className="mono" style={{ fontWeight: 600, color: 'var(--ink)' }}>
                      {row.spentJpy > 0
                        ? `${formatJpy(row.spentJpy)}（≈ ${formatHkd(row.spentJpy * rate)}）`
                        : '未有消費記錄'}
                    </span>
                  </div>
                ) : (
                  <>
                    {/* 4-cell breakdown */}
                    <div className="budget-metrics-grid">
                      <div className="budget-metric">
                        <span className="budget-metric-label">原定預算</span>
                        <span className="budget-metric-val mono">{formatJpy(row.baseJpy)}</span>
                      </div>

                      <div className="budget-metric">
                        <span className="budget-metric-label">
                          {idx === 0 ? '首日起步' : '上日結轉'}
                        </span>
                        <span
                          className="budget-metric-val mono"
                          style={{
                            color:
                              idx === 0 || row.carryInJpy === 0
                                ? 'var(--ink-muted)'
                                : row.carryInJpy > 0
                                ? 'var(--pine)'
                                : 'var(--accent-ink)',
                          }}
                        >
                          {idx === 0
                            ? '—'
                            : `${row.carryInJpy > 0 ? '+' : ''}${formatJpy(row.carryInJpy)}`}
                        </span>
                      </div>

                      <div className="budget-metric">
                        <span className="budget-metric-label">今日可用</span>
                        <span
                          className="budget-metric-val mono"
                          style={{
                            fontWeight: 700,
                            color: row.availableJpy < 0 ? 'var(--accent-ink)' : 'var(--ink)',
                          }}
                        >
                          {formatJpy(row.availableJpy)}
                        </span>
                      </div>

                      <div className="budget-metric">
                        <span className="budget-metric-label">
                          已用（{row.expenseCount} 筆）
                        </span>
                        <span className="budget-metric-val mono">{formatJpy(row.spentJpy)}</span>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="budget-bar-track budget-bar-track--sm" aria-hidden="true">
                      <div
                        className={`budget-bar-fill ${isOver ? 'budget-bar-fill--over' : ''}`}
                        style={{ width: `${dayPct}%` }}
                      />
                    </div>

                    {/* Carry-forward footer */}
                    <div
                      className={`budget-carry-foot ${
                        isOver ? 'budget-carry-foot--over' : 'budget-carry-foot--surplus'
                      }`}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {isOver ? (
                          <ArrowDownRight size={14} strokeWidth={2} />
                        ) : (
                          <ArrowUpRight size={14} strokeWidth={2} />
                        )}
                        {isLastDay
                          ? isOver
                            ? '旅程最終超支'
                            : '旅程最終現金結餘'
                          : isOver
                          ? `超支扣落 Day ${row.dayNumber + 1}`
                          : `餘額加落 Day ${row.dayNumber + 1}`}
                      </span>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {row.remainingJpy > 0 ? '+' : ''}
                        {formatJpy(row.remainingJpy)}（{formatHkd(row.remainingJpy * rate)}）
                      </span>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

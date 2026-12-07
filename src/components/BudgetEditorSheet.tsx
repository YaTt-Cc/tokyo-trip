import { useEffect, useState } from 'react';
import { Check, Divide, RotateCcw, X } from 'lucide-react';
import type { DayPlan, TripBudget } from '../types/trip';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { formatHkd, formatJpy } from '../utils/finance';

interface BudgetEditorSheetProps {
  open: boolean;
  budget: TripBudget;
  days: DayPlan[];
  jpyToHkdRate: number;
  onClose: () => void;
  onSave: (next: TripBudget) => void;
}

export function BudgetEditorSheet({
  open,
  budget,
  days,
  jpyToHkdRate,
  onClose,
  onSave,
}: BudgetEditorSheetProps) {
  const rate = jpyToHkdRate > 0 ? jpyToHkdRate : 0.052;
  const [currency, setCurrency] = useState<'jpy' | 'hkd'>('jpy');
  const [totalRaw, setTotalRaw] = useState('');
  const [dailyRaw, setDailyRaw] = useState('');
  const [overridesRaw, setOverridesRaw] = useState<Record<string, string>>({});

  const toDisplay = (jpy: number, curr: 'jpy' | 'hkd'): string => {
    if (!jpy || jpy <= 0) return '';
    return curr === 'jpy' ? String(Math.round(jpy)) : String(Math.round(jpy * rate));
  };

  const toJpy = (raw: string, curr: 'jpy' | 'hkd'): number => {
    const n = Number.parseFloat(raw.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(n) || n <= 0) return 0;
    return curr === 'jpy' ? Math.round(n) : Math.round(n / rate);
  };

  useEffect(() => {
    if (!open) return;
    const initCurr = budget.inputCurrency ?? 'jpy';
    setCurrency(initCurr);
    setTotalRaw(toDisplay(budget.totalTripBudgetJpy, initCurr));
    setDailyRaw(toDisplay(budget.defaultDailyBudgetJpy, initCurr));
    const map: Record<string, string> = {};
    for (const [date, amt] of Object.entries(budget.dailyOverridesJpy ?? {})) {
      map[date] = toDisplay(amt, initCurr);
    }
    setOverridesRaw(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, budget]);

  useEscapeClose(open, onClose);

  if (!open) return null;

  const sortedDays = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const dayCount = Math.max(1, sortedDays.length);

  const handleSwitchCurrency = (nextCurr: 'jpy' | 'hkd') => {
    if (nextCurr === currency) return;
    const curTotalJpy = toJpy(totalRaw, currency);
    const curDailyJpy = toJpy(dailyRaw, currency);
    const nextOverrides: Record<string, string> = {};
    for (const [date, raw] of Object.entries(overridesRaw)) {
      if (raw.trim() !== '') {
        nextOverrides[date] = toDisplay(toJpy(raw, currency), nextCurr);
      }
    }
    setCurrency(nextCurr);
    setTotalRaw(toDisplay(curTotalJpy, nextCurr));
    setDailyRaw(toDisplay(curDailyJpy, nextCurr));
    setOverridesRaw(nextOverrides);
  };

  const handleAutoSplitEvenly = () => {
    const totalJpy = toJpy(totalRaw, currency);
    if (totalJpy <= 0) return;
    const perDayJpy = Math.round(totalJpy / dayCount);
    setDailyRaw(toDisplay(perDayJpy, currency));
    setOverridesRaw({});
  };

  const totalJpy = toJpy(totalRaw, currency);
  const defaultDailyJpy = toJpy(dailyRaw, currency);

  const allocatedSumJpy = sortedDays.reduce((acc, day) => {
    const raw = overridesRaw[day.date];
    const hasCustom = raw !== undefined && raw.trim() !== '';
    return acc + (hasCustom ? toJpy(raw, currency) : defaultDailyJpy);
  }, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOverrides: Record<string, number> = {};
    for (const day of sortedDays) {
      const raw = overridesRaw[day.date];
      if (raw !== undefined && raw.trim() !== '') {
        cleanedOverrides[day.date] = toJpy(raw, currency);
      }
    }

    const finalTotalJpy = totalJpy > 0 ? totalJpy : allocatedSumJpy;
    onSave({
      totalTripBudgetJpy: finalTotalJpy,
      defaultDailyBudgetJpy: defaultDailyJpy,
      dailyOverridesJpy: cleanedOverrides,
      inputCurrency: currency,
    });
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="budget-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="budget-editor-title" style={{ fontSize: 'var(--text-xl)' }}>
            設定當地現金預算
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          {days.length > 0 && (
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.5 }}>
              只計算 <strong className="mono">{days[0].date} 至 {days[days.length - 1].date}</strong>（共 {days.length} 日）行程內嘅公數消費，行前機票／住宿訂金唔會扣減當地現金。
            </p>
          )}

          {/* Input Currency Switch */}
          <div className="field-group">
            <span className="field-label">輸入貨幣（儲存後會自動雙幣顯示）</span>
            <div className="chip-row">
              <button
                type="button"
                className={`chip ${currency === 'jpy' ? 'chip--active' : ''}`}
                onClick={() => handleSwitchCurrency('jpy')}
              >
                日圓 JPY (¥)
              </button>
              <button
                type="button"
                className={`chip ${currency === 'hkd' ? 'chip--active' : ''}`}
                onClick={() => handleSwitchCurrency('hkd')}
              >
                港幣 HKD (HK$)
              </button>
            </div>
          </div>

          {/* Total Trip Budget */}
          <div className="field-group">
            <label className="field-label" htmlFor="budget-total">
              整趟當地現金總預算（{currency === 'jpy' ? 'JPY' : 'HKD'}）
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                id="budget-total"
                type="text"
                inputMode="numeric"
                className="input mono"
                style={{ fontSize: '1.15rem', fontWeight: 500 }}
                placeholder={currency === 'jpy' ? '例如：210000' : '例如：10000'}
                value={totalRaw}
                onChange={(e) => setTotalRaw(e.target.value.replace(/[^\d.]/g, ''))}
              />
              <button
                type="button"
                className="btn btn--outline"
                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                disabled={totalJpy <= 0}
                onClick={handleAutoSplitEvenly}
                title="將總預算平均分俾每日"
              >
                <Divide size={14} strokeWidth={1.75} />
                均分 {dayCount} 日
              </button>
            </div>
            {totalJpy > 0 && (
              <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--indigo)' }}>
                {formatJpy(totalJpy)} ≈ {formatHkd(totalJpy * rate)}（日均 {formatJpy(totalJpy / dayCount)}）
              </span>
            )}
          </div>

          {/* Default Daily Budget */}
          <div className="field-group">
            <label className="field-label" htmlFor="budget-daily">
              每日預設預算（{currency === 'jpy' ? 'JPY' : 'HKD'}）
            </label>
            <input
              id="budget-daily"
              type="text"
              inputMode="numeric"
              className="input mono"
              placeholder={currency === 'jpy' ? '例如：30000' : '例如：1500'}
              value={dailyRaw}
              onChange={(e) => setDailyRaw(e.target.value.replace(/[^\d.]/g, ''))}
            />
            {defaultDailyJpy > 0 && (
              <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                每日原定 {formatJpy(defaultDailyJpy)} ≈ {formatHkd(defaultDailyJpy * rate)}
              </span>
            )}
          </div>

          {/* Per-Day Custom Overrides */}
          <section className="stack-sm">
            <div className="section-head">
              <h3 className="section-title" style={{ fontSize: 'var(--text-base)' }}>
                逐日微調原定預算（選填）
              </h3>
              {Object.keys(overridesRaw).length > 0 && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setOverridesRaw({})}
                >
                  <RotateCcw size={12} strokeWidth={1.75} />
                  全部用預設
                </button>
              )}
            </div>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)', lineHeight: 1.45 }}>
              留空即自動套用「每日預設預算」；例如 Day 3 輕井澤掃貨可填高啲，Day 7 返香港可填低啲。
            </p>

            <div className="budget-override-list">
              {sortedDays.map((day) => {
                const rawVal = overridesRaw[day.date] ?? '';
                return (
                  <div key={day.id} className="budget-override-row">
                    <div className="budget-override-label">
                      <span className="mono" style={{ fontWeight: 600 }}>
                        Day {day.dayNumber} · {day.date.slice(5)}
                      </span>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                        {day.region}
                      </span>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="input mono budget-override-input"
                      placeholder={dailyRaw || '0'}
                      aria-label={`Day ${day.dayNumber} 原定預算`}
                      value={rawVal}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/[^\d.]/g, '');
                        setOverridesRaw((prev) => ({
                          ...prev,
                          [day.date]: clean,
                        }));
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Allocation Preview */}
          <div className="notice-strip">
            <div style={{ fontSize: 'var(--text-xs)', lineHeight: 1.55 }}>
              <strong>{dayCount} 日原定預算總和：</strong>
              <span className="mono">
                {formatJpy(allocatedSumJpy)}（≈ {formatHkd(allocatedSumJpy * rate)}）
              </span>
              {totalJpy > 0 && totalJpy !== allocatedSumJpy && (
                <div style={{ marginTop: 2, color: totalJpy > allocatedSumJpy ? 'var(--pine)' : 'var(--accent-ink)' }}>
                  {totalJpy > allocatedSumJpy
                    ? `尚有 ${formatJpy(totalJpy - allocatedSumJpy)} 未分配備用現金`
                    : `7 日合計超出總預算 ${formatJpy(allocatedSumJpy - totalJpy)}`}
                </div>
              )}
            </div>
          </div>

          <div className="action-row">
            <button type="submit" className="btn btn--primary">
              <Check size={15} strokeWidth={2} />
              儲存預算設定
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

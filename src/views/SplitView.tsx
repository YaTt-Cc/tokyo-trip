import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Edit3,
  Plus,
  Receipt,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { BudgetEditorSheet } from '../components/BudgetEditorSheet';
import { BudgetPanel } from '../components/BudgetPanel';
import { ExpenseEditorSheet } from '../components/ExpenseEditorSheet';
import { createDefaultBudget } from '../data/defaultTrip';
import { useTrip } from '../context/TripContext';
import {
  fetchLiveJpyToHkdRate,
  readCachedFxRate,
  type FxRateResult,
} from '../services/exchangeRate';
import type { ExpenseItem } from '../types/trip';
import {
  computeSettlement,
  computeTaxFree,
  EXPENSE_CATEGORIES,
  formatHkd,
  formatJpy,
  formatSettlementReport,
} from '../utils/finance';

type SplitMode = 'ledger' | 'budget' | 'calculator';

const PRESET_JPY = [1000, 3000, 5500, 10000, 30000];

export function SplitView() {
  const { doc, activeTravelerId, setExpenses, setBudget, updateMeta } = useTrip();

  const [mode, setMode] = useState<SplitMode>('ledger');
  const [catFilter, setCatFilter] = useState<string>('all');

  // Expense sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);
  const [prefillJpy, setPrefillJpy] = useState<number | undefined>(undefined);
  const [prefillTaxFree, setPrefillTaxFree] = useState<boolean>(false);
  const [prefillDate, setPrefillDate] = useState<string | undefined>(undefined);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);

  // FX rate state
  const [fxInfo, setFxInfo] = useState<FxRateResult | null>(() => readCachedFxRate());
  const [fxLoading, setFxLoading] = useState(false);
  const [fxNotice, setFxNotice] = useState<string | null>(null);
  const [manualRateOpen, setManualRateOpen] = useState(false);
  const [manualRateInput, setManualRateInput] = useState(String(doc.meta.jpyToHkdRate));

  // Calculator state
  const [calcInputMode, setCalcInputMode] = useState<'jpy' | 'hkd'>('jpy');
  const [calcRaw, setCalcRaw] = useState('11000');
  const [inputIsTaxIncluded, setInputIsTaxIncluded] = useState(true);
  const [taxRatePercent, setTaxRatePercent] = useState<10 | 8>(10);

  const [copiedReport, setCopiedReport] = useState(false);

  const rate = doc.meta.jpyToHkdRate;

  // Fetch live rate softly once if cache is absent
  useEffect(() => {
    if (fxInfo) return;
    let cancelled = false;
    setFxLoading(true);
    fetchLiveJpyToHkdRate(false)
      .then((res) => {
        if (cancelled) return;
        setFxInfo(res);
        updateMeta({ jpyToHkdRate: Number(res.rate.toFixed(5)) });
        setFxLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFxLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fxInfo, updateMeta]);

  const handleRefreshFx = () => {
    setFxLoading(true);
    setFxNotice(null);
    fetchLiveJpyToHkdRate(true)
      .then((res) => {
        setFxInfo(res);
        updateMeta({ jpyToHkdRate: Number(res.rate.toFixed(5)) });
        setFxNotice(`已更新即時匯率：100 JPY = HK$${(res.rate * 100).toFixed(2)}`);
        setFxLoading(false);
      })
      .catch((err: unknown) => {
        setFxNotice(err instanceof Error ? err.message : '無法更新即時匯率');
        setFxLoading(false);
      });
  };

  const handleSaveManualRate = () => {
    const num = Number.parseFloat(manualRateInput);
    if (!Number.isFinite(num) || num <= 0) return;
    // Allow users to type either 0.052 or 5.2 (5.2算)
    const normalized = num > 1 ? num / 100 : num;
    updateMeta({ jpyToHkdRate: Number(normalized.toFixed(5)) });
    setManualRateOpen(false);
    setFxNotice(`已套用手動匯率：${(normalized * 100).toFixed(2)} 算`);
  };

  const settlement = useMemo(
    () => computeSettlement(doc.expenses, doc.meta.travelers),
    [doc.expenses, doc.meta.travelers]
  );

  const travelerNameMap = useMemo(() => {
    const map = new Map<string, string>();
    doc.meta.travelers.forEach((t) => map.set(t.id, t.name));
    return map;
  }, [doc.meta.travelers]);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    EXPENSE_CATEGORIES.forEach((c) => map.set(c.value, c.label));
    return map;
  }, []);

  const filteredExpenses = useMemo(() => {
    const list =
      catFilter === 'all'
        ? doc.expenses
        : doc.expenses.filter((e) => e.category === catFilter);
    return [...list].sort((a, b) => b.date.localeCompare(a.date));
  }, [doc.expenses, catFilter]);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  const handleSaveExpense = (saved: ExpenseItem) => {
    const isEditing = doc.expenses.some((e) => e.id === saved.id);
    setExpenses((prev) => {
      const exists = prev.some((e) => e.id === saved.id);
      return exists ? prev.map((e) => (e.id === saved.id ? saved : e)) : [saved, ...prev];
    });
    showToast(isEditing ? `已更新公數「${saved.title}」` : `已記入公數「${saved.title}」`);
  };

  const handleDeleteExpense = (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    showToast('已刪除公數記錄');
  };

  const handleCopySettlement = async () => {
    const text = formatSettlementReport(settlement, rate, doc.meta.title);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  // Calculator derived values
  const numericCalc = Number.parseFloat(calcRaw) || 0;
  const effectiveJpy =
    calcInputMode === 'jpy' ? numericCalc : rate > 0 ? Math.round(numericCalc / rate) : 0;

  const taxFree = useMemo(
    () =>
      computeTaxFree({
        inputJpy: effectiveJpy,
        inputIsTaxIncluded,
        taxRatePercent,
        jpyToHkdRate: rate,
      }),
    [effectiveJpy, inputIsTaxIncluded, taxRatePercent, rate]
  );

  const defaultExpenseDate = prefillDate || doc.meta.startDate || new Date().toISOString().slice(0, 10);
  const activeBudget = doc.budget ?? createDefaultBudget();

  return (
    <div className="view-frame">
      <div className="page-head">
        <div className="page-head-row">
          <h1 className="page-title">公數與預算</h1>
          <span className="page-jp">会計・予算</span>
        </div>
      </div>

      {toast && (
        <div
          className="notice-strip notice-strip--pine"
          role="status"
          aria-live="polite"
          style={{ marginBottom: 'var(--space-3)' }}
        >
          <Check size={15} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{toast}</span>
        </div>
      )}

      {/* Mode Toggle (3 Tabs) */}
      <div className="mode-switch mode-switch--3" role="tablist" aria-label="切換公數、預算或免稅計算機">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'ledger'}
          className={`mode-switch-btn ${mode === 'ledger' ? 'mode-switch-btn--active' : ''}`}
          onClick={() => setMode('ledger')}
        >
          <Wallet size={14} strokeWidth={1.75} />
          公數 ({doc.expenses.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'budget'}
          className={`mode-switch-btn ${mode === 'budget' ? 'mode-switch-btn--active' : ''}`}
          onClick={() => setMode('budget')}
        >
          <Coins size={14} strokeWidth={1.75} />
          預算滾存
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'calculator'}
          className={`mode-switch-btn ${mode === 'calculator' ? 'mode-switch-btn--active' : ''}`}
          onClick={() => setMode('calculator')}
        >
          <Calculator size={14} strokeWidth={1.75} />
          免稅換算
        </button>
      </div>

      {/* ================================================================
          MODE 2: TRIP & DAILY AUTO-ROLLOVER BUDGET
         ================================================================ */}
      {mode === 'budget' && (
        <BudgetPanel
          days={doc.days}
          expenses={doc.expenses}
          budget={activeBudget}
          rate={rate}
          onOpenEditor={() => setBudgetEditorOpen(true)}
          onQuickAddExpense={(date) => {
            setEditingExpense(null);
            setPrefillJpy(undefined);
            setPrefillTaxFree(false);
            setPrefillDate(date);
            setSheetOpen(true);
          }}
        />
      )}

      {/* ================================================================
          MODE 1: EXPENSE LEDGER & AUTO-SETTLEMENT
         ================================================================ */}
      {mode === 'ledger' && (
        <div>
          {/* Summary Colophon Grid */}
          <div className="colophon-grid">
            <div className="colophon-cell">
              <span className="colophon-key">公數總支出</span>
              <span className="colophon-val mono">{formatJpy(settlement.totalJpy)}</span>
              <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                ≈ {formatHkd(settlement.totalJpy * rate)}
              </span>
            </div>
            <div className="colophon-cell">
              <span className="colophon-key">人均支出（{(rate * 100).toFixed(2)} 算）</span>
              <span className="colophon-val mono">{formatJpy(settlement.perPersonAvgJpy)}</span>
              <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                ≈ {formatHkd(settlement.perPersonAvgJpy * rate)}
              </span>
            </div>
          </div>

          {/* Automatic Settlement Result */}
          <div className="settlement-box">
            <div className="section-head" style={{ marginBottom: 8 }}>
              <h2 className="section-title">自動分帳結算</h2>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={handleCopySettlement}
              >
                {copiedReport ? <Check size={13} strokeWidth={2} /> : <Copy size={13} strokeWidth={1.75} />}
                {copiedReport ? '已複製' : '複製結算單'}
              </button>
            </div>

            {settlement.transfers.length === 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 'var(--text-sm)', color: 'var(--pine)' }}>
                <CheckCircle2 size={16} strokeWidth={1.75} />
                <span>目前已經平手，暫時無需互相轉帳。</span>
              </div>
            ) : (
              settlement.transfers.map((tr) => (
                <div key={`${tr.fromId}_${tr.toId}`} className="settlement-transfer-row">
                  <div className="settlement-names">
                    <span>{tr.fromName}</span>
                    <ArrowRight size={14} strokeWidth={2} style={{ color: 'var(--ink-muted)' }} />
                    <span>{tr.toName}</span>
                  </div>
                  <div className="settlement-amount">
                    <div className="settlement-jpy">{formatJpy(tr.amountJpy)}</div>
                    <div className="settlement-hkd">≈ {formatHkd(tr.amountJpy * rate)}</div>
                  </div>
                </div>
              ))
            )}

            <div className="balance-grid">
              {settlement.balances.map((b) => (
                <div key={b.travelerId} className="balance-pill">
                  <div className="balance-pill-top">
                    <strong style={{ fontSize: 'var(--text-sm)' }}>{b.name}</strong>
                    <span
                      className={`balance-pill-net ${
                        b.netJpy > 0
                          ? 'balance-pill-net--pos'
                          : b.netJpy < 0
                            ? 'balance-pill-net--neg'
                            : ''
                      }`}
                    >
                      {b.netJpy > 0 ? '+' : ''}
                      {formatJpy(b.netJpy)}
                    </span>
                  </div>
                  <div className="balance-pill-sub">
                    墊 {formatJpy(b.paidJpy)} · 應付 {formatJpy(b.owedJpy)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Action Row & Category Filters */}
          <section className="section-block">
            <div className="section-head">
              <h2 className="section-title">記帳明細</h2>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => {
                  setEditingExpense(null);
                  setPrefillJpy(undefined);
                  setPrefillTaxFree(false);
                  setSheetOpen(true);
                }}
              >
                <Plus size={14} strokeWidth={2} />
                記一筆
              </button>
            </div>

            {settlement.byCategory.length > 0 && (
              <div className="cat-strip">
                <button
                  type="button"
                  className={`chip ${catFilter === 'all' ? 'chip--active' : ''}`}
                  onClick={() => setCatFilter('all')}
                >
                  全部
                </button>
                {settlement.byCategory.map((c) => (
                  <button
                    key={c.category}
                    type="button"
                    className={`chip ${catFilter === c.category ? 'chip--active' : ''}`}
                    onClick={() => setCatFilter(c.category)}
                  >
                    {c.label} · <span className="mono">{formatJpy(c.totalJpy)}</span>
                  </button>
                ))}
              </div>
            )}

            {filteredExpenses.length === 0 ? (
              <div className="empty-timeline">
                <p>暫時未有公數記帳，買完飛或食完飯可以即刻記低！</p>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => {
                    setEditingExpense(null);
                    setPrefillJpy(undefined);
                    setPrefillTaxFree(false);
                    setSheetOpen(true);
                  }}
                >
                  <Plus size={14} strokeWidth={2} />
                  新增第一筆公數
                </button>
              </div>
            ) : (
              <div className="ledger-list">
                {filteredExpenses.map((exp) => {
                  const payerName = travelerNameMap.get(exp.paidBy) ?? exp.paidBy;
                  const splitLabel =
                    exp.splitAmong.length === doc.meta.travelers.length
                      ? '全員平分'
                      : `${exp.splitAmong.map((id) => travelerNameMap.get(id) ?? id).join('、')}分攤`;

                  return (
                    <article key={exp.id} className="ledger-row">
                      <div className="ledger-main">
                        <div className="ledger-title-line">
                          <span className="ledger-title">{exp.title}</span>
                          <span className="tag tag--neutral">
                            {categoryLabelMap.get(exp.category) ?? exp.category}
                          </span>
                          {exp.isTaxFree && (
                            <span className="tag tag--pine">
                              <Receipt size={10} strokeWidth={2} />
                              免稅
                            </span>
                          )}
                        </div>
                        <div className="ledger-meta">
                          <span className="mono">{exp.date}</span>
                          <span>·</span>
                          <span>{payerName}先俾</span>
                          <span>·</span>
                          <span>{splitLabel}</span>
                        </div>
                        {exp.notes && (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: 3 }}>
                            {exp.notes}
                          </div>
                        )}
                      </div>

                      <div className="ledger-right">
                        <span className="ledger-jpy">{formatJpy(exp.amountJpy)}</span>
                        <span className="ledger-hkd">≈ {formatHkd(exp.amountJpy * rate)}</span>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ marginTop: 2 }}
                          onClick={() => {
                            setEditingExpense(exp);
                            setSheetOpen(true);
                          }}
                          aria-label="編輯公數"
                          title="編輯公數"
                        >
                          <Edit3 size={12} strokeWidth={1.75} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================
          MODE 2: LIVE FX & 10% TAX-FREE CALCULATOR
         ================================================================ */}
      {mode === 'calculator' && (
        <div className="stack-md">
          {/* Live Rate Bar */}
          <div className="fx-banner">
            <div>
              <div className="fx-rate-big">
                100 JPY ≈ HK${(rate * 100).toFixed(2)}
                <span style={{ whiteSpace: 'nowrap' }}>（{(rate * 100).toFixed(2)} 算）</span>
              </div>
              <div className="fx-rate-sub mono">
                1 JPY = {rate.toFixed(5)} HKD · {fxInfo ? `${fxInfo.source} (${fxInfo.dateLabel})` : '預設匯率'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setManualRateInput(String((rate * 100).toFixed(2)));
                  setManualRateOpen((prev) => !prev);
                }}
              >
                自訂
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={handleRefreshFx}
                aria-label="更新即時匯率"
                title="更新即時匯率"
              >
                <RefreshCw size={14} strokeWidth={1.75} className={fxLoading ? 'spin' : ''} />
              </button>
            </div>
          </div>

          {fxNotice && (
            <div className="notice-strip notice-strip--pine">
              <Check size={15} strokeWidth={2} />
              <span>{fxNotice}</span>
            </div>
          )}

          {manualRateOpen && (
            <div className="paper-panel stack-sm">
              <label className="field-label" htmlFor="manual-rate-in">
                輸入自訂匯率（可輸入 5.15 代表 5.15 算，或 0.0515）
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="manual-rate-in"
                  type="number"
                  step="0.01"
                  className="input mono"
                  value={manualRateInput}
                  onChange={(e) => setManualRateInput(e.target.value)}
                />
                <button type="button" className="btn btn--ink" onClick={handleSaveManualRate}>
                  套用
                </button>
              </div>
            </div>
          )}

          {/* Main Input Box */}
          <div className="calc-input-box stack-sm">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div className="chip-row">
                <button
                  type="button"
                  className={`chip ${calcInputMode === 'jpy' ? 'chip--active' : ''}`}
                  onClick={() => setCalcInputMode('jpy')}
                >
                  輸入日圓 (JPY)
                </button>
                <button
                  type="button"
                  className={`chip ${calcInputMode === 'hkd' ? 'chip--active' : ''}`}
                  onClick={() => setCalcInputMode('hkd')}
                >
                  輸入港幣 (HKD)
                </button>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setCalcRaw('')}
              >
                清除
              </button>
            </div>

            <div className="calc-amount-wrap">
              <span className="calc-currency-prefix">
                {calcInputMode === 'jpy' ? '¥' : 'HK$'}
              </span>
              <input
                type="text"
                inputMode="decimal"
                aria-label="輸入換算金額"
                className="calc-amount-input"
                placeholder="0"
                value={calcRaw}
                onChange={(e) => setCalcRaw(e.target.value.replace(/[^0-9.]/g, ''))}
              />
            </div>

            {calcInputMode === 'jpy' && (
              <div className="chip-row" style={{ marginTop: 4 }}>
                {PRESET_JPY.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className="chip mono"
                    onClick={() => setCalcRaw(String(amt))}
                  >
                    ¥{amt.toLocaleString()}
                  </button>
                ))}
              </div>
            )}

            {/* Tax Options */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              <button
                type="button"
                className={`chip ${inputIsTaxIncluded ? 'chip--active' : ''}`}
                onClick={() => setInputIsTaxIncluded(true)}
              >
                標價已含稅 (税込)
              </button>
              <button
                type="button"
                className={`chip ${!inputIsTaxIncluded ? 'chip--active' : ''}`}
                onClick={() => setInputIsTaxIncluded(false)}
              >
                標價未含稅 (税抜)
              </button>
              <button
                type="button"
                className={`chip ${taxRatePercent === 10 ? 'chip--active' : ''}`}
                onClick={() => setTaxRatePercent(10)}
              >
                10% 一般商品
              </button>
              <button
                type="button"
                className={`chip ${taxRatePercent === 8 ? 'chip--active' : ''}`}
                onClick={() => setTaxRatePercent(8)}
              >
                8% 食品外賣
              </button>
            </div>
          </div>

          {/* Threshold Notice */}
          {effectiveJpy > 0 && (
            <div
              className={`notice-strip ${
                taxFree.meetsThreshold ? 'notice-strip--pine' : 'notice-strip--ochre'
              }`}
            >
              <Receipt size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                {taxFree.meetsThreshold
                  ? `已達日本退稅門檻（未稅 ≥ ¥5,000）！免稅實付 ${formatJpy(taxFree.taxFreeJpy)}，慳咗 ${formatJpy(taxFree.taxSavedJpy)}（≈ ${formatHkd(taxFree.taxSavedHkd)}）。`
                  : `未達日本退稅門檻（未稅 ¥5,000／含稅 ¥${taxRatePercent === 10 ? '5,500' : '5,400'}），仲差未稅 ${formatJpy(taxFree.shortfallTaxFreeJpy)} 先可以免稅。`}
              </span>
            </div>
          )}

          {/* Result Breakdown Grid */}
          <div className="calc-result-grid" style={{ marginTop: 0 }}>
            <div className="calc-result-cell calc-result-cell--highlight">
              <span className="calc-result-label">免稅實付價（税抜）</span>
              <span className="calc-result-jpy">{formatJpy(taxFree.taxFreeJpy)}</span>
              <span className="calc-result-hkd">≈ {formatHkd(taxFree.taxFreeHkd)}</span>
            </div>
            <div className="calc-result-cell">
              <span className="calc-result-label">含稅原價（税込 {taxRatePercent}%）</span>
              <span className="calc-result-jpy">{formatJpy(taxFree.taxIncludedJpy)}</span>
              <span className="calc-result-hkd">≈ {formatHkd(taxFree.taxIncludedHkd)}</span>
            </div>
            <div className="calc-result-cell">
              <span className="calc-result-label">退稅慳到</span>
              <span className="calc-result-jpy" style={{ color: 'var(--accent-ink)' }}>
                {formatJpy(taxFree.taxSavedJpy)}
              </span>
              <span className="calc-result-hkd">≈ {formatHkd(taxFree.taxSavedHkd)}</span>
            </div>
            <div className="calc-result-cell">
              <span className="calc-result-label">兩人平分（免稅後每人）</span>
              <span className="calc-result-jpy">
                {formatJpy(taxFree.taxFreeJpy / Math.max(1, doc.meta.travelers.length))}
              </span>
              <span className="calc-result-hkd">
                ≈ {formatHkd(taxFree.taxFreeHkd / Math.max(1, doc.meta.travelers.length))}
              </span>
            </div>
          </div>

          {/* Direct push to Split Ledger */}
          {effectiveJpy > 0 && (
            <div className="action-row">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setEditingExpense(null);
                  setPrefillJpy(taxFree.meetsThreshold ? taxFree.taxFreeJpy : taxFree.taxIncludedJpy);
                  setPrefillTaxFree(taxFree.meetsThreshold);
                  setSheetOpen(true);
                }}
              >
                <Plus size={15} strokeWidth={2} />
                將 {formatJpy(taxFree.meetsThreshold ? taxFree.taxFreeJpy : taxFree.taxIncludedJpy)} 直接記入公數
              </button>
            </div>
          )}
        </div>
      )}

      <ExpenseEditorSheet
        open={sheetOpen}
        initialExpense={editingExpense}
        prefillAmountJpy={prefillJpy}
        prefillTaxFree={prefillTaxFree}
        travelers={doc.meta.travelers}
        defaultPayerId={activeTravelerId}
        defaultDate={defaultExpenseDate}
        tripDates={doc.days.map((d) => d.date)}
        jpyToHkdRate={rate}
        onClose={() => {
          setSheetOpen(false);
          setPrefillDate(undefined);
        }}
        onSave={handleSaveExpense}
        onDelete={handleDeleteExpense}
      />

      <BudgetEditorSheet
        open={budgetEditorOpen}
        budget={activeBudget}
        days={doc.days}
        jpyToHkdRate={rate}
        onClose={() => setBudgetEditorOpen(false)}
        onSave={(next) => {
          setBudget(next);
          showToast('已更新旅費現金預算並同步');
        }}
      />
    </div>
  );
}

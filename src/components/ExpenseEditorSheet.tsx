import { useEffect, useState } from 'react';
import { Check, Receipt, Trash2, X } from 'lucide-react';
import type { ExpenseItem, Traveler } from '../types/trip';
import { EXPENSE_CATEGORIES, formatHkd } from '../utils/finance';

interface ExpenseEditorSheetProps {
  open: boolean;
  initialExpense: ExpenseItem | null;
  prefillAmountJpy?: number;
  prefillTaxFree?: boolean;
  travelers: Traveler[];
  defaultPayerId: string;
  defaultDate: string;
  jpyToHkdRate: number;
  onClose: () => void;
  onSave: (expense: ExpenseItem) => void;
  onDelete?: (id: string) => void;
}

export function ExpenseEditorSheet({
  open,
  initialExpense,
  prefillAmountJpy,
  prefillTaxFree,
  travelers,
  defaultPayerId,
  defaultDate,
  jpyToHkdRate,
  onClose,
  onSave,
  onDelete,
}: ExpenseEditorSheetProps) {
  const [title, setTitle] = useState('');
  const [amountRaw, setAmountRaw] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [category, setCategory] = useState<ExpenseItem['category']>('food');
  const [paidBy, setPaidBy] = useState(defaultPayerId);
  const [splitAmong, setSplitAmong] = useState<string[]>(travelers.map((t) => t.id));
  const [isTaxFree, setIsTaxFree] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialExpense) {
      setTitle(initialExpense.title);
      setAmountRaw(String(initialExpense.amountJpy));
      setDate(initialExpense.date);
      setCategory(initialExpense.category);
      setPaidBy(initialExpense.paidBy);
      setSplitAmong(initialExpense.splitAmong);
      setIsTaxFree(Boolean(initialExpense.isTaxFree));
      setNotes(initialExpense.notes ?? '');
    } else {
      setTitle('');
      setAmountRaw(prefillAmountJpy && prefillAmountJpy > 0 ? String(prefillAmountJpy) : '');
      setDate(defaultDate);
      setCategory(prefillTaxFree ? 'shopping' : 'food');
      setPaidBy(defaultPayerId);
      setSplitAmong(travelers.map((t) => t.id));
      setIsTaxFree(Boolean(prefillTaxFree));
      setNotes('');
    }
  }, [open, initialExpense, prefillAmountJpy, prefillTaxFree, travelers, defaultPayerId, defaultDate]);

  if (!open) return null;

  const parsedJpy = Number.parseInt(amountRaw.replace(/[^\d]/g, ''), 10) || 0;

  const toggleSplitMember = (id: string) => {
    setSplitAmong((prev) => {
      if (prev.includes(id)) {
        // Require at least 1 participant
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || parsedJpy <= 0) return;

    onSave({
      id: initialExpense?.id ?? `exp_${Date.now().toString(36)}`,
      date,
      title: title.trim(),
      amountJpy: parsedJpy,
      paidBy,
      splitAmong: splitAmong.length > 0 ? splitAmong : travelers.map((t) => t.id),
      category,
      isTaxFree,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="expense-editor-title" style={{ fontSize: 'var(--text-xl)' }}>
            {initialExpense ? '編輯公數項目' : '記一筆 JPY 公數'}
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          <div className="field-group">
            <label className="field-label" htmlFor="exp-amount">
              日圓金額（JPY）*
            </label>
            <input
              id="exp-amount"
              type="text"
              inputMode="numeric"
              className="input mono"
              style={{ fontSize: '1.25rem', fontWeight: 500 }}
              placeholder="例如：4800"
              value={amountRaw}
              onChange={(e) => setAmountRaw(e.target.value.replace(/[^\d]/g, ''))}
              required
            />
            {parsedJpy > 0 && (
              <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--indigo)' }}>
                約 {formatHkd(parsedJpy * jpyToHkdRate)}（人均約 ¥
                {Math.round(parsedJpy / Math.max(1, splitAmong.length)).toLocaleString()}）
              </span>
            )}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="exp-title">
              消費項目 *
            </label>
            <input
              id="exp-title"
              type="text"
              className="input"
              placeholder="例如：大室山纜車、牛舌晚餐、Donki 藥妝"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="exp-date">
                日期
              </label>
              <input
                id="exp-date"
                type="date"
                className="input mono"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="exp-cat">
                分類
              </label>
              <select
                id="exp-cat"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseItem['category'])}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Paid By */}
          <div className="field-group">
            <span className="field-label">邊個先俾錢？</span>
            <div className="chip-row">
              {travelers.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`chip ${paidBy === t.id ? 'chip--active' : ''}`}
                  onClick={() => setPaidBy(t.id)}
                >
                  {t.name}先俾
                </button>
              ))}
            </div>
          </div>

          {/* Split Among */}
          <div className="field-group">
            <span className="field-label">邊幾個一齊攤分？（可單選作幫對方墊支）</span>
            <div className="chip-row">
              {travelers.map((t) => {
                const included = splitAmong.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`chip ${included ? 'chip--active' : ''}`}
                    onClick={() => toggleSplitMember(t.id)}
                  >
                    {included && <Check size={12} strokeWidth={2.2} />}
                    {t.name}
                  </button>
                );
              })}
              <button
                type="button"
                className="chip"
                onClick={() => setSplitAmong(travelers.map((t) => t.id))}
              >
                全部平分
              </button>
            </div>
          </div>

          <label className="toggle-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Receipt size={16} strokeWidth={1.75} style={{ color: 'var(--pine)' }} />
              <div>
                <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>已辦理退稅／免稅</div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  方便日後翻查免稅購物單據
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={isTaxFree}
              onChange={(e) => setIsTaxFree(e.target.checked)}
            />
          </label>

          <div className="field-group">
            <label className="field-label" htmlFor="exp-notes">
              備註（選填）
            </label>
            <input
              id="exp-notes"
              type="text"
              className="input"
              placeholder="現金／Suica／信用卡…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="action-row" style={{ justifyContent: 'space-between', paddingTop: 4 }}>
            <div className="action-row">
              <button
                type="submit"
                className="btn btn--primary"
                disabled={!title.trim() || parsedJpy <= 0}
              >
                <Check size={15} strokeWidth={2} />
                儲存公數
              </button>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                取消
              </button>
            </div>

            {initialExpense && onDelete && (
              <button
                type="button"
                className="btn btn--ghost"
                style={{ color: 'var(--accent)', borderColor: 'var(--accent-soft)' }}
                onClick={() => {
                  onDelete(initialExpense.id);
                  onClose();
                }}
              >
                <Trash2 size={14} strokeWidth={1.75} />
                刪除
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

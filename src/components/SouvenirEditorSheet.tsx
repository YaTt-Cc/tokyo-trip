import { useEffect, useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import type { SouvenirItem } from '../types/trip';
import { formatHkd } from '../utils/finance';

const RECIPIENT_PRESETS = ['自用', '情侶紀念', '屋企人', '朋友', '同事', '代購'];
const SHOP_PRESETS = [
  '7-11 便利店',
  '唐吉訶德 / 藥妝',
  '東京站',
  '舊輕井澤銀座通',
  '草津溫泉街',
  '成田機場免稅店',
];

interface SouvenirEditorSheetProps {
  open: boolean;
  initialItem: SouvenirItem | null;
  jpyToHkdRate: number;
  onClose: () => void;
  onSave: (item: SouvenirItem) => void;
  onDelete?: (id: string) => void;
}

export function SouvenirEditorSheet({
  open,
  initialItem,
  jpyToHkdRate,
  onClose,
  onSave,
  onDelete,
}: SouvenirEditorSheetProps) {
  const [name, setName] = useState('');
  const [recipient, setRecipient] = useState('自用');
  const [shop, setShop] = useState('');
  const [budgetRaw, setBudgetRaw] = useState('');
  const [bought, setBought] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialItem) {
      setName(initialItem.name);
      setRecipient(initialItem.recipient || '自用');
      setShop(initialItem.shop ?? '');
      setBudgetRaw(initialItem.budgetJpy ? String(initialItem.budgetJpy) : '');
      setBought(initialItem.bought);
      setNotes(initialItem.notes ?? '');
    } else {
      setName('');
      setRecipient('自用');
      setShop('');
      setBudgetRaw('');
      setBought(false);
      setNotes('');
    }
  }, [open, initialItem]);

  if (!open) return null;

  const parsedBudget = Number.parseInt(budgetRaw.replace(/[^\d]/g, ''), 10) || 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onSave({
      id: initialItem?.id ?? `sov_${Date.now().toString(36)}`,
      name: name.trim(),
      recipient: recipient.trim() || '自用',
      shop: shop.trim() || undefined,
      budgetJpy: parsedBudget > 0 ? parsedBudget : undefined,
      bought,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="souvenir-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="souvenir-editor-title" style={{ fontSize: 'var(--text-xl)' }}>
            {initialItem ? '編輯手信／購物項目' : '新增手信／購物項目'}
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          <div className="field-group">
            <label className="field-label" htmlFor="sov-name">
              品名／想買物品 *
            </label>
            <input
              id="sov-name"
              type="text"
              className="input"
              placeholder="例如：EVE 止痛藥、NY Perfect Cheese、輕井澤果醬"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="sov-recipient">
              送禮對象／用途 *
            </label>
            <input
              id="sov-recipient"
              type="text"
              className="input"
              placeholder="例如：屋企人、同事、自用"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              required
            />
            <div className="chip-row" style={{ marginTop: 4 }}>
              {RECIPIENT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`chip ${recipient === preset ? 'chip--active' : ''}`}
                  onClick={() => setRecipient(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="sov-shop">
              購買店舖／地點（選填）
            </label>
            <input
              id="sov-shop"
              type="text"
              className="input"
              placeholder="例如：東京站、成田機場免稅店、松本清"
              value={shop}
              onChange={(e) => setShop(e.target.value)}
            />
            <div className="chip-row" style={{ marginTop: 4 }}>
              {SHOP_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`chip ${shop === preset ? 'chip--active' : ''}`}
                  onClick={() => setShop(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="sov-budget">
              預算金額 JPY（選填）
            </label>
            <input
              id="sov-budget"
              type="text"
              inputMode="numeric"
              className="input mono"
              placeholder="例如：2000"
              value={budgetRaw}
              onChange={(e) => setBudgetRaw(e.target.value.replace(/[^\d]/g, ''))}
            />
            {parsedBudget > 0 && (
              <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--indigo)' }}>
                約 {formatHkd(parsedBudget * jpyToHkdRate)}
              </span>
            )}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="sov-notes">
              備註（口味、尺碼、數量、免稅提醒）
            </label>
            <textarea
              id="sov-notes"
              rows={2}
              className="textarea"
              placeholder="例如：要 12 入裝、留意保質期…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <label className="toggle-row">
            <div>
              <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>已買齊</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                標記為已購入並計入進度
              </div>
            </div>
            <input
              type="checkbox"
              checked={bought}
              onChange={(e) => setBought(e.target.checked)}
            />
          </label>

          <div className="action-row" style={{ justifyContent: 'space-between', paddingTop: 4 }}>
            <div className="action-row">
              <button type="submit" className="btn btn--primary" disabled={!name.trim()}>
                <Check size={15} strokeWidth={2} />
                儲存項目
              </button>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                取消
              </button>
            </div>

            {initialItem && onDelete && (
              <button
                type="button"
                className="btn btn--ghost"
                style={{ color: 'var(--accent)', borderColor: 'var(--accent-soft)' }}
                onClick={() => {
                  onDelete(initialItem.id);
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

import { useEffect, useState } from 'react';
import { Check, CloudRain, Sparkles, Trash2, X } from 'lucide-react';
import type { FoodSpot } from '../types/trip';
import { parseGoogleMapsShare } from '../utils/maps';
import {
  FOOD_AREAS,
  FOOD_CUISINES,
  inferFoodArea,
  inferFoodCuisine,
} from '../utils/takeoutCsv';

interface FoodEditorSheetProps {
  open: boolean;
  initialSpot: FoodSpot | null;
  onClose: () => void;
  onSave: (spot: FoodSpot) => void;
  onDelete?: (id: string) => void;
}

export function FoodEditorSheet({
  open,
  initialSpot,
  onClose,
  onSave,
  onDelete,
}: FoodEditorSheetProps) {
  const [pasteInput, setPasteInput] = useState('');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [jpName, setJpName] = useState('');
  const [area, setArea] = useState<string>('東京');
  const [cuisine, setCuisine] = useState<string>('拉麵');
  const [priceTier, setPriceTier] = useState<'$' | '$$' | '$$$' | ''>('$$');
  const [mapsUrl, setMapsUrl] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [notes, setNotes] = useState('');
  const [isRainBackup, setIsRainBackup] = useState(false);
  const [status, setStatus] = useState<FoodSpot['status']>('pocket');

  useEffect(() => {
    if (!open) return;
    setPasteInput('');
    setPasteNotice(null);

    if (initialSpot) {
      setName(initialSpot.name);
      setJpName(initialSpot.jpName ?? '');
      setArea(initialSpot.area);
      setCuisine(initialSpot.cuisine);
      setPriceTier(initialSpot.priceTier ?? '');
      setMapsUrl(initialSpot.mapsUrl ?? '');
      setTagsRaw(initialSpot.tags.join(', '));
      setNotes(initialSpot.notes ?? '');
      setIsRainBackup(initialSpot.isRainBackup);
      setStatus(initialSpot.status);
    } else {
      setName('');
      setJpName('');
      setArea('東京');
      setCuisine('拉麵');
      setPriceTier('$$');
      setMapsUrl('');
      setTagsRaw('');
      setNotes('');
      setIsRainBackup(false);
      setStatus('pocket');
    }
  }, [open, initialSpot]);

  if (!open) return null;

  const handleSmartParse = (rawValue?: string) => {
    const src = rawValue ?? pasteInput;
    const parsed = parseGoogleMapsShare(src);
    if (!parsed.mapsUrl && !parsed.title) {
      setPasteNotice('請貼入 Google Maps 分享文字或餐廳網址');
      return;
    }
    if (parsed.title) {
      if (!name.trim()) setName(parsed.title);
      setArea(inferFoodArea(parsed.title));
      setCuisine(inferFoodCuisine(parsed.title));
    }
    if (parsed.mapsUrl) {
      setMapsUrl(parsed.mapsUrl);
    }
    setPasteNotice(
      parsed.title
        ? `已拆解餐廳「${parsed.title}」並自動推斷地區與菜系`
        : '已填入 Google Maps 連結，請補充餐廳名稱'
    );
    setPasteInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const tags = tagsRaw
      .split(/[,，、]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    onSave({
      id: initialSpot?.id ?? `food_${Date.now().toString(36)}`,
      name: name.trim(),
      jpName: jpName.trim() || undefined,
      area,
      cuisine,
      priceTier: priceTier || undefined,
      mapsUrl: mapsUrl.trim() || undefined,
      tags,
      notes: notes.trim() || undefined,
      votes: initialSpot?.votes ?? [],
      isRainBackup,
      status,
      scheduledDayId: status === 'scheduled' ? initialSpot?.scheduledDayId : undefined,
    });
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="food-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="food-editor-title" style={{ fontSize: 'var(--text-xl)' }}>
            {initialSpot ? '編輯餐廳資料' : '手動加入口袋餐廳'}
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          <div className="smart-paste-box">
            <div className="smart-paste-title">
              <Sparkles size={14} strokeWidth={1.75} />
              <span>Google Maps 餐廳連結一貼即拆</span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                className="input"
                placeholder="貼上 Google Maps 複製嘅店名＋連結…"
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text');
                  if (pasted.includes('http')) {
                    e.preventDefault();
                    handleSmartParse(pasted);
                  }
                }}
              />
              <button
                type="button"
                className="btn btn--ink btn--sm"
                onClick={() => handleSmartParse()}
                disabled={!pasteInput.trim()}
              >
                拆解
              </button>
            </div>
            {pasteNotice && (
              <span style={{ fontSize: '0.75rem', color: 'var(--indigo)' }}>{pasteNotice}</span>
            )}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="fd-name">
              餐廳名稱 *
            </label>
            <input
              id="fd-name"
              type="text"
              className="input"
              placeholder="例如：麵屋一燈、根室花丸迴轉壽司"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="fd-jp">
              日文店名（選填）
            </label>
            <input
              id="fd-jp"
              type="text"
              className="input"
              placeholder="例如：回転寿司 根室花まる"
              value={jpName}
              onChange={(e) => setJpName(e.target.value)}
            />
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="fd-area">
                地區
              </label>
              <select
                id="fd-area"
                className="select"
                value={area}
                onChange={(e) => setArea(e.target.value)}
              >
                {FOOD_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="fd-cuisine">
                菜系分類
              </label>
              <select
                id="fd-cuisine"
                className="select"
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
              >
                {FOOD_CUISINES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="fd-price">
                預算級別
              </label>
              <select
                id="fd-price"
                className="select"
                value={priceTier}
                onChange={(e) => setPriceTier(e.target.value as '$' | '$$' | '$$$' | '')}
              >
                <option value="$">$（約 ¥1,500 內）</option>
                <option value="$$">$$（約 ¥1,500–¥4,000）</option>
                <option value="$$$">$$$（¥4,000 以上）</option>
                <option value="">不標記</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="fd-status">
                狀態
              </label>
              <select
                id="fd-status"
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value as FoodSpot['status'])}
              >
                <option value="pocket">口袋候選</option>
                <option value="scheduled">已排入行程</option>
                <option value="visited">已食過</option>
              </select>
            </div>
          </div>

          <label className="toggle-row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CloudRain size={16} strokeWidth={1.75} style={{ color: 'var(--indigo)' }} />
              <div>
                <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>列為落雨／落雪室內備案</div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  天氣變差時可一鍵喺「落雨備案」池搵出嚟頂上
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={isRainBackup}
              onChange={(e) => setIsRainBackup(e.target.checked)}
            />
          </label>

          <div className="field-group">
            <label className="field-label" htmlFor="fd-url">
              Google Maps 連結
            </label>
            <input
              id="fd-url"
              type="url"
              className="input mono"
              style={{ fontSize: 'var(--text-xs)' }}
              placeholder="https://maps.app.goo.gl/..."
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="fd-tags">
              自訂標籤（逗號分隔）
            </label>
            <input
              id="fd-tags"
              type="text"
              className="input"
              placeholder="例如：要排隊, 開到深夜, 必點抹茶"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="fd-notes">
              備註／必食菜式
            </label>
            <textarea
              id="fd-notes"
              rows={2}
              className="textarea"
              placeholder="營業時間、預約連結或推薦菜式…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="action-row" style={{ justifyContent: 'space-between', paddingTop: 4 }}>
            <div className="action-row">
              <button type="submit" className="btn btn--primary" disabled={!name.trim()}>
                <Check size={15} strokeWidth={2} />
                儲存餐廳
              </button>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                取消
              </button>
            </div>

            {initialSpot && onDelete && (
              <button
                type="button"
                className="btn btn--ghost"
                style={{ color: 'var(--accent)', borderColor: 'var(--accent-soft)' }}
                onClick={() => {
                  onDelete(initialSpot.id);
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

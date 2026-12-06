import { useEffect, useState } from 'react';
import { Check, Link2, Sparkles, Trash2, X } from 'lucide-react';
import type { ItineraryCategory, ItineraryItem, TravelMode } from '../types/trip';
import { parseGoogleMapsShare } from '../utils/maps';

const CATEGORIES: { value: ItineraryCategory; label: string }[] = [
  { value: 'sightseeing', label: '景點' },
  { value: 'food', label: '美食' },
  { value: 'transit', label: '交通' },
  { value: 'onsen', label: '溫泉' },
  { value: 'hotel', label: '住宿' },
  { value: 'shopping', label: '購物' },
  { value: 'note', label: '備忘' },
];

interface ItemEditorSheetProps {
  open: boolean;
  initialItem: ItineraryItem | null;
  onClose: () => void;
  onSave: (item: ItineraryItem) => void;
  onDelete?: (id: string) => void;
}

export function ItemEditorSheet({
  open,
  initialItem,
  onClose,
  onSave,
  onDelete,
}: ItemEditorSheetProps) {
  const [pasteInput, setPasteInput] = useState('');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const [time, setTime] = useState('10:00');
  const [endTime, setEndTime] = useState('');
  const [title, setTitle] = useState('');
  const [jpName, setJpName] = useState('');
  const [area, setArea] = useState('');
  const [category, setCategory] = useState<ItineraryCategory>('sightseeing');
  const [transitNote, setTransitNote] = useState('');
  const [mapsQuery, setMapsQuery] = useState('');
  const [mapsUrl, setMapsUrl] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lon: number } | undefined>(undefined);
  const [travelMinutesToNext, setTravelMinutesToNext] = useState('');
  const [travelModeToNext, setTravelModeToNext] = useState<TravelMode | ''>('');
  const [costJpy, setCostJpy] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setPasteInput('');
    setPasteNotice(null);

    if (initialItem) {
      setTime(initialItem.time);
      setEndTime(initialItem.endTime ?? '');
      setTitle(initialItem.title);
      setJpName(initialItem.jpName ?? '');
      setArea(initialItem.area ?? '');
      setCategory(initialItem.category);
      setTransitNote(initialItem.transitNote ?? '');
      setMapsQuery(initialItem.mapsQuery ?? '');
      setMapsUrl(initialItem.mapsUrl ?? '');
      setCoords(initialItem.coords);
      setTravelMinutesToNext(
        initialItem.travelMinutesToNext ? String(initialItem.travelMinutesToNext) : ''
      );
      setTravelModeToNext(initialItem.travelModeToNext ?? '');
      setCostJpy(initialItem.costJpy ? String(initialItem.costJpy) : '');
      setNotes(initialItem.notes ?? '');
    } else {
      setTime('10:00');
      setEndTime('');
      setTitle('');
      setJpName('');
      setArea('');
      setCategory('sightseeing');
      setTransitNote('');
      setMapsQuery('');
      setMapsUrl('');
      setCoords(undefined);
      setTravelMinutesToNext('');
      setTravelModeToNext('');
      setCostJpy('');
      setNotes('');
    }
  }, [open, initialItem]);

  if (!open) return null;

  const handleSmartParse = (rawValue?: string) => {
    const src = rawValue ?? pasteInput;
    const parsed = parseGoogleMapsShare(src);
    if (!parsed.mapsUrl && !parsed.title) {
      setPasteNotice('請貼入 Google Maps 分享文字或網址');
      return;
    }
    if (parsed.title && !title.trim()) {
      setTitle(parsed.title);
    }
    if (parsed.mapsUrl) {
      setMapsUrl(parsed.mapsUrl);
    }
    if (parsed.mapsQuery) {
      setMapsQuery(parsed.mapsQuery);
    }
    if (parsed.coords) {
      setCoords(parsed.coords);
    }
    setPasteNotice(
      parsed.title
        ? `已自動拆解地點「${parsed.title}」及地圖連結`
        : '已自動填入 Google Maps 連結，請補充顯示名稱'
    );
    setPasteInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const numericCost = Number.parseInt(costJpy, 10);
    const numericTravel = Number.parseInt(travelMinutesToNext, 10);

    onSave({
      id: initialItem?.id ?? `item_${Date.now().toString(36)}`,
      time: time.trim() || '09:00',
      endTime: endTime.trim() || undefined,
      title: title.trim(),
      jpName: jpName.trim() || undefined,
      area: area.trim() || undefined,
      category,
      transitNote: transitNote.trim() || undefined,
      mapsQuery: mapsQuery.trim() || undefined,
      mapsUrl: mapsUrl.trim() || undefined,
      coords,
      travelMinutesToNext:
        Number.isFinite(numericTravel) && numericTravel > 0 ? numericTravel : undefined,
      travelModeToNext: travelModeToNext || undefined,
      costJpy: Number.isFinite(numericCost) && numericCost > 0 ? numericCost : undefined,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="item-editor-title" style={{ fontSize: 'var(--text-xl)' }}>
            {initialItem ? '編輯行程項目' : '新增行程項目'}
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          {/* Smart Google Maps Share Paste Box */}
          <div className="smart-paste-box">
            <div className="smart-paste-title">
              <Sparkles size={14} strokeWidth={1.75} />
              <span>Google Maps 分享文字一貼即用</span>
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

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="ed-time">
                開始時間
              </label>
              <input
                id="ed-time"
                type="time"
                className="input mono"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="ed-endtime">
                結束時間（選填）
              </label>
              <input
                id="ed-endtime"
                type="time"
                className="input mono"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ed-title">
              站點／活動名稱 *（建議 1 張卡只放 1 個地點，車程估算最準確）
            </label>
            <input
              id="ed-title"
              type="text"
              className="input"
              placeholder="例如：大室山登山纜車、晴空塔聖誕市集"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="ed-cat">
                分類
              </label>
              <select
                id="ed-cat"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItineraryCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="ed-area">
                地區
              </label>
              <input
                id="ed-area"
                type="text"
                className="input"
                placeholder="例如：伊東・大室山"
                value={area}
                onChange={(e) => setArea(e.target.value)}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ed-jp">
              日文名／站名（方便當地對照與導航）
            </label>
            <input
              id="ed-jp"
              type="text"
              className="input"
              placeholder="例如：大室山リフト"
              value={jpName}
              onChange={(e) => setJpName(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ed-transit">
              交通備註（車次／巴士線）
            </label>
            <input
              id="ed-transit"
              type="text"
              className="input"
              placeholder="例如：伊東站搭東海巴士約 25 分鐘"
              value={transitNote}
              onChange={(e) => setTransitNote(e.target.value)}
            />
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="ed-query">
                導航搜尋關鍵字
              </label>
              <input
                id="ed-query"
                type="text"
                className="input"
                placeholder="站對站導航用（中/英/日）"
                value={mapsQuery}
                onChange={(e) => setMapsQuery(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="ed-cost">
                預計費用（JPY）
              </label>
              <input
                id="ed-cost"
                type="number"
                min="0"
                className="input mono"
                placeholder="1000"
                value={costJpy}
                onChange={(e) => setCostJpy(e.target.value)}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ed-url">
              <Link2 size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
              Google Maps 連結（支援 maps.app.goo.gl）
            </label>
            <input
              id="ed-url"
              type="url"
              className="input mono"
              style={{ fontSize: 'var(--text-xs)' }}
              placeholder="https://maps.app.goo.gl/..."
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ed-notes">
              備註
            </label>
            <textarea
              id="ed-notes"
              rows={2}
              className="textarea"
              placeholder="預約時間、營業時間或注意事項…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="action-row" style={{ justifyContent: 'space-between', paddingTop: 4 }}>
            <div className="action-row">
              <button type="submit" className="btn btn--primary" disabled={!title.trim()}>
                <Check size={15} strokeWidth={2} />
                儲存行程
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

import { useEffect, useState } from 'react';
import { Check, Hotel, Sparkles, X } from 'lucide-react';
import { useEscapeClose } from '../hooks/useEscapeClose';
import type { DayPlan } from '../types/trip';
import { parseGoogleMapsShare } from '../utils/maps';

interface HotelEditorSheetProps {
  open: boolean;
  day: DayPlan;
  onClose: () => void;
  onSave: (patch: { hotelName: string; hotelAddressJp: string; hotelMapsUrl?: string }) => void;
}

export function HotelEditorSheet({ open, day, onClose, onSave }: HotelEditorSheetProps) {
  const [pasteInput, setPasteInput] = useState('');
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [hotelName, setHotelName] = useState('');
  const [hotelAddressJp, setHotelAddressJp] = useState('');
  const [hotelMapsUrl, setHotelMapsUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    setPasteInput('');
    setPasteNotice(null);
    setHotelName(day.hotelName ?? '');
    setHotelAddressJp(day.hotelAddressJp ?? '');
    setHotelMapsUrl(day.hotelMapsUrl ?? '');
  }, [open, day]);

  useEscapeClose(open, onClose);

  if (!open) return null;

  const handleSmartParse = (rawValue?: string) => {
    const src = rawValue ?? pasteInput;
    const parsed = parseGoogleMapsShare(src);
    if (!parsed.mapsUrl && !parsed.title) {
      setPasteNotice('請貼入 Google Maps 複製出嚟嘅酒店文字或連結');
      return;
    }
    if (parsed.title) {
      setHotelName(parsed.title);
      if (!hotelAddressJp.trim() || hotelAddressJp.length <= 8) {
        setHotelAddressJp(parsed.title);
      }
    }
    if (parsed.mapsUrl) {
      setHotelMapsUrl(parsed.mapsUrl);
    }
    setPasteNotice('已成功拆解酒店連結！儲存後即可用「一鍵返酒店」直接導航。');
    setPasteInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      hotelName: hotelName.trim() || '今晚住宿',
      hotelAddressJp: hotelAddressJp.trim(),
      hotelMapsUrl: hotelMapsUrl.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hotel-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="hotel-editor-title" style={{ fontSize: 'var(--text-xl)' }}>
            Day {day.dayNumber} 今晚酒店設定
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          <div className="smart-paste-box">
            <div className="smart-paste-title">
              <Sparkles size={14} strokeWidth={1.75} />
              <span>由 Google Maps 直接貼上酒店（最快捷）</span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                className="input"
                placeholder="貼上 Google Maps「分享 → 複製」內容…"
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
            <label className="field-label" htmlFor="ht-name">
              <Hotel size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
              酒店名稱
            </label>
            <input
              id="ht-name"
              type="text"
              className="input"
              placeholder="例如：成田東武機場酒店 / APA Hotel"
              value={hotelName}
              onChange={(e) => setHotelName(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ht-addr">
              日文地址／導航目的地（一鍵返酒店＋的士卡用）
            </label>
            <input
              id="ht-addr"
              type="text"
              className="input"
              placeholder="例如：千葉県成田市取香320-1 成田東武ホテルエアポート"
              value={hotelAddressJp}
              onChange={(e) => setHotelAddressJp(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="ht-url">
              Google Maps 連結
            </label>
            <input
              id="ht-url"
              type="url"
              className="input mono"
              style={{ fontSize: 'var(--text-xs)' }}
              placeholder="https://maps.app.goo.gl/..."
              value={hotelMapsUrl}
              onChange={(e) => setHotelMapsUrl(e.target.value)}
            />
          </div>

          <div className="action-row">
            <button type="submit" className="btn btn--primary">
              <Check size={15} strokeWidth={2} />
              儲存酒店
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

import { useEffect, useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import type { FlightInfo, PhraseCard, TaxiCard } from '../types/trip';

export type ToolkitEditorTarget =
  | { kind: 'flight'; item: FlightInfo | null }
  | { kind: 'taxi'; item: TaxiCard | null }
  | { kind: 'phrase'; item: PhraseCard | null }
  | null;

const PHRASE_CATEGORY_OPTIONS: { value: PhraseCard['category']; label: string }[] = [
  { value: 'dining', label: '餐廳點餐' },
  { value: 'transit', label: '交通問路' },
  { value: 'shopping', label: '購物免稅' },
  { value: 'hotel', label: '酒店溫泉' },
  { value: 'emergency', label: '緊急求助' },
];

interface ToolkitEditorSheetProps {
  target: ToolkitEditorTarget;
  onClose: () => void;
  onSaveFlight: (flight: FlightInfo) => void;
  onDeleteFlight: (id: string) => void;
  onSaveTaxi: (card: TaxiCard) => void;
  onDeleteTaxi: (id: string) => void;
  onSavePhrase: (card: PhraseCard) => void;
  onDeletePhrase: (id: string) => void;
}

export function ToolkitEditorSheet({
  target,
  onClose,
  onSaveFlight,
  onDeleteFlight,
  onSaveTaxi,
  onDeleteTaxi,
  onSavePhrase,
  onDeletePhrase,
}: ToolkitEditorSheetProps) {
  // Flight form state
  const [direction, setDirection] = useState<'outbound' | 'inbound'>('outbound');
  const [flightDate, setFlightDate] = useState('2026-12-11');
  const [flightNo, setFlightNo] = useState('');
  const [departAirport, setDepartAirport] = useState('HKG');
  const [arriveAirport, setArriveAirport] = useState('NRT');
  const [departTime, setDepartTime] = useState('08:10');
  const [arriveTime, setArriveTime] = useState('13:20');
  const [terminal, setTerminal] = useState('');
  const [flightNotes, setFlightNotes] = useState('');

  // Taxi form state
  const [taxiLabel, setTaxiLabel] = useState('');
  const [taxiNameJp, setTaxiNameJp] = useState('');
  const [taxiAddressJp, setTaxiAddressJp] = useState('');
  const [taxiPhone, setTaxiPhone] = useState('');
  const [taxiNoteJp, setTaxiNoteJp] = useState('');

  // Phrase form state
  const [phraseCategory, setPhraseCategory] = useState<PhraseCard['category']>('dining');
  const [phraseZh, setPhraseZh] = useState('');
  const [phraseJp, setPhraseJp] = useState('');
  const [phraseRomaji, setPhraseRomaji] = useState('');

  useEffect(() => {
    if (!target) return;
    if (target.kind === 'flight') {
      const f = target.item;
      setDirection(f?.direction ?? 'outbound');
      setFlightDate(f?.date ?? '2026-12-11');
      setFlightNo(f?.flightNo ?? '');
      setDepartAirport(f?.departAirport ?? 'HKG');
      setArriveAirport(f?.arriveAirport ?? 'NRT');
      setDepartTime(f?.departTime ?? '08:10');
      setArriveTime(f?.arriveTime ?? '13:20');
      setTerminal(f?.terminal ?? '');
      setFlightNotes(f?.notes ?? '');
    } else if (target.kind === 'taxi') {
      const t = target.item;
      setTaxiLabel(t?.label ?? '');
      setTaxiNameJp(t?.nameJp ?? '');
      setTaxiAddressJp(t?.addressJp ?? '');
      setTaxiPhone(t?.phone ?? '');
      setTaxiNoteJp(t?.noteJp ?? '');
    } else if (target.kind === 'phrase') {
      const p = target.item;
      setPhraseCategory(p?.category ?? 'dining');
      setPhraseZh(p?.zhLabel ?? '');
      setPhraseJp(p?.jpText ?? '');
      setPhraseRomaji(p?.romaji ?? '');
    }
  }, [target]);

  if (!target) return null;

  const heading =
    target.kind === 'flight'
      ? target.item
        ? '編輯航班資料'
        : '新增航班資料'
      : target.kind === 'taxi'
      ? target.item
        ? '編輯的士地址卡'
        : '新增的士地址卡'
      : target.item
      ? '編輯日文指差卡'
      : '新增日文指差卡';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (target.kind === 'flight') {
      onSaveFlight({
        id: target.item?.id ?? `fl_${Date.now().toString(36)}`,
        direction,
        date: flightDate,
        flightNo: flightNo.trim() || undefined,
        departAirport: departAirport.trim().toUpperCase() || 'HKG',
        arriveAirport: arriveAirport.trim().toUpperCase() || 'NRT',
        departTime: departTime || '08:00',
        arriveTime: arriveTime || '13:00',
        terminal: terminal.trim() || undefined,
        notes: flightNotes.trim() || undefined,
      });
    } else if (target.kind === 'taxi') {
      if (!taxiNameJp.trim() || !taxiAddressJp.trim()) return;
      onSaveTaxi({
        id: target.item?.id ?? `tx_${Date.now().toString(36)}`,
        label: taxiLabel.trim() || '自訂地點',
        nameJp: taxiNameJp.trim(),
        addressJp: taxiAddressJp.trim(),
        phone: taxiPhone.trim() || undefined,
        noteJp: taxiNoteJp.trim() || undefined,
      });
    } else {
      if (!phraseZh.trim() || !phraseJp.trim()) return;
      onSavePhrase({
        id: target.item?.id ?? `ph_${Date.now().toString(36)}`,
        category: phraseCategory,
        zhLabel: phraseZh.trim(),
        jpText: phraseJp.trim(),
        romaji: phraseRomaji.trim() || undefined,
      });
    }
    onClose();
  };

  const handleDelete = () => {
    if (!target.item) return;
    if (target.kind === 'flight') onDeleteFlight(target.item.id);
    if (target.kind === 'taxi') onDeleteTaxi(target.item.id);
    if (target.kind === 'phrase') onDeletePhrase(target.item.id);
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="toolkit-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="toolkit-editor-title" style={{ fontSize: 'var(--text-xl)' }}>
            {heading}
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          {target.kind === 'flight' && (
            <>
              <div className="chip-row">
                <button
                  type="button"
                  className={`chip ${direction === 'outbound' ? 'chip--active' : ''}`}
                  onClick={() => setDirection('outbound')}
                >
                  去程（香港 → 日本）
                </button>
                <button
                  type="button"
                  className={`chip ${direction === 'inbound' ? 'chip--active' : ''}`}
                  onClick={() => setDirection('inbound')}
                >
                  回程（日本 → 香港）
                </button>
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="fl-date">日期</label>
                  <input
                    id="fl-date"
                    type="date"
                    className="input mono"
                    value={flightDate}
                    onChange={(e) => setFlightDate(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="fl-no">航班編號</label>
                  <input
                    id="fl-no"
                    type="text"
                    className="input mono"
                    placeholder="例如：CX504 / UO646"
                    value={flightNo}
                    onChange={(e) => setFlightNo(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="fl-dep-ap">出發機場</label>
                  <input
                    id="fl-dep-ap"
                    type="text"
                    className="input mono"
                    value={departAirport}
                    onChange={(e) => setDepartAirport(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="fl-arr-ap">抵達機場</label>
                  <input
                    id="fl-arr-ap"
                    type="text"
                    className="input mono"
                    value={arriveAirport}
                    onChange={(e) => setArriveAirport(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="fl-dep-t">起飛時間</label>
                  <input
                    id="fl-dep-t"
                    type="time"
                    className="input mono"
                    value={departTime}
                    onChange={(e) => setDepartTime(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="fl-arr-t">降落時間</label>
                  <input
                    id="fl-arr-t"
                    type="time"
                    className="input mono"
                    value={arriveTime}
                    onChange={(e) => setArriveTime(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="fl-term">航廈／登機口（選填）</label>
                <input
                  id="fl-term"
                  type="text"
                  className="input"
                  placeholder="例如：T1 → NRT T2"
                  value={terminal}
                  onChange={(e) => setTerminal(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="fl-notes">備忘（行李額度、巴士班次等）</label>
                <textarea
                  id="fl-notes"
                  rows={2}
                  className="textarea"
                  value={flightNotes}
                  onChange={(e) => setFlightNotes(e.target.value)}
                />
              </div>
            </>
          )}

          {target.kind === 'taxi' && (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="tx-label">卡片標題（中文識別）*</label>
                <input
                  id="tx-label"
                  type="text"
                  className="input"
                  placeholder="例如：Day 1 東京日本橋酒店"
                  value={taxiLabel}
                  onChange={(e) => setTaxiLabel(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="tx-jp">日文酒店／地點名稱（大字顯示）*</label>
                <input
                  id="tx-jp"
                  type="text"
                  className="input"
                  placeholder="例如：アルモントイン東京日本橋"
                  value={taxiNameJp}
                  onChange={(e) => setTaxiNameJp(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="tx-addr">完整日文地址 *</label>
                <textarea
                  id="tx-addr"
                  rows={2}
                  className="textarea"
                  placeholder="例如：〒103-0016 東京都中央区日本橋小網町4-6"
                  value={taxiAddressJp}
                  onChange={(e) => setTaxiAddressJp(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="tx-phone">電話（方便司機導航輸入）</label>
                <input
                  id="tx-phone"
                  type="text"
                  className="input mono"
                  placeholder="例如：03-5643-3211"
                  value={taxiPhone}
                  onChange={(e) => setTaxiPhone(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="tx-note">司機／車站備註（選填）</label>
                <input
                  id="tx-note"
                  type="text"
                  className="input"
                  placeholder="例如：水天宮前駅近く"
                  value={taxiNoteJp}
                  onChange={(e) => setTaxiNoteJp(e.target.value)}
                />
              </div>
            </>
          )}

          {target.kind === 'phrase' && (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="ph-cat">情境分類</label>
                <select
                  id="ph-cat"
                  className="select"
                  value={phraseCategory}
                  onChange={(e) => setPhraseCategory(e.target.value as PhraseCard['category'])}
                >
                  {PHRASE_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ph-zh">中文意思 *</label>
                <input
                  id="ph-zh"
                  type="text"
                  className="input"
                  placeholder="例如：我唔食生嘢／唔該走蔥"
                  value={phraseZh}
                  onChange={(e) => setPhraseZh(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ph-jp">日文句子（全螢幕大字顯示）*</label>
                <textarea
                  id="ph-jp"
                  rows={2}
                  className="textarea"
                  placeholder="例如：ネギ抜きでお願いします。"
                  value={phraseJp}
                  onChange={(e) => setPhraseJp(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ph-romaji">羅馬拼音（選填）</label>
                <input
                  id="ph-romaji"
                  type="text"
                  className="input mono"
                  placeholder="例如：Negi nuki de onegaishimasu."
                  value={phraseRomaji}
                  onChange={(e) => setPhraseRomaji(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="action-row" style={{ justifyContent: 'space-between', paddingTop: 4 }}>
            <div className="action-row">
              <button type="submit" className="btn btn--primary">
                <Check size={15} strokeWidth={2} />
                儲存
              </button>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                取消
              </button>
            </div>

            {target.item && (
              <button
                type="button"
                className="btn btn--ghost"
                style={{ color: 'var(--accent)', borderColor: 'var(--accent-soft)' }}
                onClick={handleDelete}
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

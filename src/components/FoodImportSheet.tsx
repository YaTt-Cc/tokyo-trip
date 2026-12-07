import { useMemo, useState, type ChangeEvent } from 'react';
import { Check, FileSpreadsheet, Upload, X } from 'lucide-react';
import { useEscapeClose } from '../hooks/useEscapeClose';
import type { FoodSpot } from '../types/trip';
import {
  convertDraftsToNewSpots,
  parseBatchMapsPaste,
  parseGoogleTakeoutCsv,
  type ParsedFoodDraft,
} from '../utils/takeoutCsv';

interface FoodImportSheetProps {
  open: boolean;
  existingSpots: FoodSpot[];
  onClose: () => void;
  onImport: (newSpots: FoodSpot[]) => void;
}

export function FoodImportSheet({
  open,
  existingSpots,
  onClose,
  onImport,
}: FoodImportSheetProps) {
  const [rawPaste, setRawPaste] = useState('');
  const [fileDrafts, setFileDrafts] = useState<ParsedFoodDraft[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [onlyFoodFilter, setOnlyFoodFilter] = useState(true);

  const pasteDrafts = useMemo(() => {
    if (!rawPaste.trim()) return [];
    return parseBatchMapsPaste(rawPaste);
  }, [rawPaste]);

  const combinedDrafts = useMemo(
    () => [...fileDrafts, ...pasteDrafts],
    [fileDrafts, pasteDrafts]
  );

  const hasNonFoodEntries = useMemo(
    () => combinedDrafts.some((d) => d.kind !== 'food'),
    [combinedDrafts]
  );

  const filteredDrafts = useMemo(() => {
    if (!onlyFoodFilter || !hasNonFoodEntries) return combinedDrafts;
    return combinedDrafts.filter((d) => d.kind === 'food');
  }, [combinedDrafts, onlyFoodFilter, hasNonFoodEntries]);

  const { newSpots, skippedCount } = useMemo(
    () => convertDraftsToNewSpots(filteredDrafts, existingSpots),
    [filteredDrafts, existingSpots]
  );

  useEscapeClose(open, onClose);

  if (!open) return null;

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseGoogleTakeoutCsv(content);
      setFileDrafts(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = () => {
    if (newSpots.length === 0) return;
    onImport(newSpots);
    setRawPaste('');
    setFileDrafts([]);
    setFileName(null);
    onClose();
  };

  const handleClose = () => {
    setRawPaste('');
    setFileDrafts([]);
    setFileName(null);
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="food-import-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="food-import-title" style={{ fontSize: 'var(--text-xl)' }}>
            匯入美食清單
          </h2>
          <button type="button" className="sheet-close" onClick={handleClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="stack-md">
          {/* Method 1: Google Takeout CSV Upload */}
          <section className="stack-sm">
            <div className="section-head">
              <h3 className="section-title">方式一：Google Takeout CSV</h3>
              <span className="section-meta">SAVED LIST</span>
            </div>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.55 }}>
              前往 <strong>takeout.google.com</strong> → 取消全選 → 只勾選「已儲存（Saved）」→ 下載解壓後上傳內裡嘅 <code>.csv</code>，系統會自動去重並推斷地區同菜系。
            </p>
            <div className="action-row" style={{ alignItems: 'center' }}>
              <label className="btn btn--outline" style={{ cursor: 'pointer' }}>
                <Upload size={15} strokeWidth={1.75} />
                選擇 Takeout CSV 檔
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
              {fileName && (
                <span className="tag tag--indigo">
                  <FileSpreadsheet size={12} strokeWidth={1.75} />
                  {fileName}（讀到 {fileDrafts.length} 筆）
                </span>
              )}
            </div>
          </section>

          {/* Method 2: Batch Paste Maps Share Links */}
          <section className="stack-sm">
            <div className="section-head">
              <h3 className="section-title">方式二：一次貼上多條 Google Maps 連結</h3>
              <span className="section-meta">BATCH PASTE</span>
            </div>
            <textarea
              rows={4}
              className="textarea"
              style={{ fontSize: 'var(--text-sm)' }}
              placeholder={
                '可直接由 WhatsApp / Notes 貼上多間餐廳（每行一間，或店名＋連結）：\nAFURI 原宿 https://maps.app.goo.gl/...\n根室花丸壽司 https://maps.app.goo.gl/...'
              }
              value={rawPaste}
              onChange={(e) => setRawPaste(e.target.value)}
            />
          </section>

          {/* Live Preview */}
          {combinedDrafts.length > 0 && (
            <section className="stack-sm">
              <div className="section-head">
                <h3 className="section-title">預覽待匯入餐廳</h3>
                <span className="section-meta">
                  新增 {newSpots.length} · 重複略過 {skippedCount}
                </span>
              </div>

              {hasNonFoodEntries && (
                <div className="chip-row">
                  <button
                    type="button"
                    className={`chip ${onlyFoodFilter ? 'chip--active' : ''}`}
                    onClick={() => setOnlyFoodFilter(true)}
                  >
                    只匯入餐廳／食物（{combinedDrafts.filter((d) => d.kind === 'food').length}）
                  </button>
                  <button
                    type="button"
                    className={`chip ${!onlyFoodFilter ? 'chip--active' : ''}`}
                    onClick={() => setOnlyFoodFilter(false)}
                  >
                    包含酒店及景點（{combinedDrafts.length}）
                  </button>
                </div>
              )}

              {newSpots.length > 0 ? (
                <div className="import-preview">
                  {newSpots.slice(0, 30).map((s) => (
                    <div key={s.id} className="import-preview-row">
                      <span style={{ fontWeight: 600, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.name}
                      </span>
                      <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                        <span className="tag tag--neutral">{s.area}</span>
                        <span className="tag tag--indigo">{s.cuisine}</span>
                      </div>
                    </div>
                  ))}
                  {newSpots.length > 30 && (
                    <div className="import-preview-row" style={{ color: 'var(--ink-muted)' }}>
                      …以及其餘 {newSpots.length - 30} 間餐廳
                    </div>
                  )}
                </div>
              ) : (
                <div className="notice-strip">
                  <span>所有讀到嘅餐廳已經喺口袋庫入面，無重複匯入。</span>
                </div>
              )}
            </section>
          )}

          <div className="action-row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={newSpots.length === 0}
              onClick={handleConfirmImport}
            >
              <Check size={15} strokeWidth={2} />
              匯入 {newSpots.length} 間餐廳
            </button>
            <button type="button" className="btn btn--ghost" onClick={handleClose}>
              取消
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

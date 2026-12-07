import { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  ExternalLink,
  LocateFixed,
  MapPin,
  Store,
  X,
} from 'lucide-react';
import { useEscapeClose } from '../hooks/useEscapeClose';
import {
  buildKonbiniGoogleMapsUrl,
  KONBINI_BRANDS,
  type KonbiniBrand,
  type KonbiniRegion,
} from '../services/konbini';
import type { DayPlan } from '../types/trip';

export type KonbiniSearchMode = 'gps' | 'anchor';

interface AnchorOption {
  id: string;
  group: 'hotel' | 'stop';
  label: string;
  queryText: string;
}

interface NearbyKonbiniSheetProps {
  open: boolean;
  initialMode: KonbiniSearchMode;
  initialDayId?: string;
  days: DayPlan[];
  onClose: () => void;
}

export function NearbyKonbiniSheet({
  open,
  initialMode,
  initialDayId,
  days,
  onClose,
}: NearbyKonbiniSheetProps) {
  useEscapeClose(open, onClose);

  const anchorOptions = useMemo<AnchorOption[]>(() => {
    const hotels: AnchorOption[] = [];
    const stops: AnchorOption[] = [];

    for (const day of days) {
      if (
        day.hotelName &&
        !day.hotelName.includes('待貼上') &&
        !day.hotelName.includes('退房')
      ) {
        const cleanAddress = day.hotelAddressJp?.replace(/^〒?\d{3}-\d{4}\s*/, '').trim();
        const queryText = cleanAddress || day.hotelName;
        hotels.push({
          id: `hotel_${day.id}`,
          group: 'hotel',
          label: `Day ${day.dayNumber} 酒店 · ${day.hotelName}`,
          queryText,
        });
      }

      for (const item of day.items) {
        if (item.category === 'note') continue;
        if (item.area?.trim() === '香港') continue;
        stops.push({
          id: `stop_${item.id}`,
          group: 'stop',
          label: `Day ${day.dayNumber} ${item.time} · ${item.title}`,
          queryText: item.mapsQuery || item.jpName || `${item.title} ${item.area ?? ''}`.trim(),
        });
      }
    }

    return [...hotels, ...stops];
  }, [days]);

  const defaultAnchorId = useMemo(() => {
    if (initialDayId) {
      const hotelMatch = anchorOptions.find((a) => a.id === `hotel_${initialDayId}`);
      if (hotelMatch) return hotelMatch.id;
    }
    return anchorOptions[0]?.id ?? '';
  }, [anchorOptions, initialDayId]);

  const [mode, setMode] = useState<KonbiniSearchMode>(initialMode);
  const [selectedAnchorId, setSelectedAnchorId] = useState<string>(defaultAnchorId);
  const [customAnchor, setCustomAnchor] = useState('');
  const [gpsRegion, setGpsRegion] = useState<KonbiniRegion>('jp');

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setSelectedAnchorId(defaultAnchorId);
    setCustomAnchor('');
  }, [open, initialMode, defaultAnchorId]);

  const selectedAnchor = useMemo(
    () => anchorOptions.find((a) => a.id === selectedAnchorId) ?? anchorOptions[0] ?? null,
    [anchorOptions, selectedAnchorId]
  );

  if (!open) return null;

  const hotelAnchors = anchorOptions.filter((a) => a.group === 'hotel');
  const stopAnchors = anchorOptions.filter((a) => a.group === 'stop');

  const effectiveAnchorQuery = customAnchor.trim() || selectedAnchor?.queryText || '';
  const targetDescription =
    mode === 'gps'
      ? `我而家手機即時位置（${gpsRegion === 'jp' ? '日本搜尋' : '香港搜尋'}）`
      : customAnchor.trim()
      ? `「${customAnchor.trim()}」附近`
      : selectedAnchor
      ? `${selectedAnchor.label.replace(/^Day \d+ 酒店 · /, '')} 附近`
      : '日本行程附近';

  const makeUrl = (brand: KonbiniBrand) =>
    buildKonbiniGoogleMapsUrl({
      brand,
      mode,
      region: gpsRegion,
      anchorQuery: effectiveAnchorQuery,
    });

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="konbini-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="konbini-sheet-title" style={{ fontSize: 'var(--text-xl)' }}>
            附近便利店（Google Maps）
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="stack-sm">
          {/* 2-Mode Switcher */}
          <div className="konbini-mode-bar" role="tablist" aria-label="選擇搜尋定位方式">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'gps'}
              className={`mode-switch-btn ${mode === 'gps' ? 'mode-switch-btn--active' : ''}`}
              onClick={() => setMode('gps')}
            >
              <LocateFixed size={14} strokeWidth={1.75} />
              我而家位置
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'anchor'}
              className={`mode-switch-btn ${mode === 'anchor' ? 'mode-switch-btn--active' : ''}`}
              onClick={() => setMode('anchor')}
            >
              <BedDouble size={14} strokeWidth={1.75} />
              酒店／站點附近
            </button>
          </div>

          {/* Context Panel */}
          <div className="konbini-anchor-panel">
            {mode === 'gps' ? (
              <>
                <div className="konbini-gps-row">
                  <span className="konbini-gps-status">
                    <LocateFixed size={14} strokeWidth={1.85} style={{ color: 'var(--indigo)', flexShrink: 0 }} />
                    直接由 Google Maps 用你手機實時 GPS 定位
                  </span>
                </div>
                <div className="konbini-controls-row">
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                    搜尋地區關鍵字
                  </span>
                  <div className="konbini-radius-group" role="group" aria-label="選擇搜尋語言地區">
                    <button
                      type="button"
                      className={`chip ${gpsRegion === 'jp' ? 'chip--active' : ''}`}
                      onClick={() => setGpsRegion('jp')}
                    >
                      日本（コンビニ）
                    </button>
                    <button
                      type="button"
                      className={`chip ${gpsRegion === 'hk' ? 'chip--active' : ''}`}
                      onClick={() => setGpsRegion('hk')}
                    >
                      香港（便利店）
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="stack-xs">
                <div className="field-group">
                  <label className="field-label" htmlFor="konbini-anchor-select">
                    揀選 6 晚酒店或行程站點
                  </label>
                  <select
                    id="konbini-anchor-select"
                    className="select"
                    value={selectedAnchorId}
                    onChange={(e) => {
                      setSelectedAnchorId(e.target.value);
                      setCustomAnchor('');
                    }}
                  >
                    {hotelAnchors.length > 0 && (
                      <optgroup label="6 晚住宿酒店">
                        {hotelAnchors.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {stopAnchors.length > 0 && (
                      <optgroup label="行程站點">
                        {stopAnchors.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="konbini-custom-anchor">
                    或自訂任何車站／地名（選填）
                  </label>
                  <input
                    id="konbini-custom-anchor"
                    type="text"
                    className="input konbini-manual-input"
                    placeholder="例如：新宿站、湯畑、輕井澤站…"
                    value={customAnchor}
                    onChange={(e) => setCustomAnchor(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Primary 1-Tap Launch CTA */}
          <a
            href={makeUrl('all')}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--primary konbini-primary-launch"
          >
            <Store size={16} strokeWidth={1.9} />
            <span>一鍵開 Google Maps 搜全部便利店</span>
            <ExternalLink size={14} strokeWidth={1.85} />
          </a>

          {/* 2x2 Brand Quick Cards */}
          <div className="stack-xs">
            <div className="konbini-target-line">
              <MapPin size={12} strokeWidth={1.85} style={{ color: 'var(--indigo)', flexShrink: 0 }} />
              <span>或指定品牌搜尋（{targetDescription}）：</span>
            </div>

            <div className="konbini-brand-grid">
              {KONBINI_BRANDS.map((brand) => {
                const label =
                  mode === 'gps' && gpsRegion === 'hk' && brand.id === 'newdays'
                    ? 'Circle K / OK'
                    : brand.label;
                const sublabel =
                  mode === 'gps' && gpsRegion === 'hk' && brand.id === 'newdays'
                    ? '香港 OK 便利店'
                    : brand.sublabel;

                return (
                  <a
                    key={brand.id}
                    href={makeUrl(brand.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="konbini-brand-card"
                  >
                    <div className="konbini-brand-card-top">
                      <span className={`tag ${brand.tagClass}`}>{label}</span>
                      <ExternalLink size={13} strokeWidth={1.75} style={{ color: 'var(--ink-muted)' }} />
                    </div>
                    <span className="konbini-brand-card-sub">{sublabel}</span>
                  </a>
                );
              })}
            </div>
          </div>

          <p className="konbini-footnote">
            直接跳轉 Google Maps：100% 齊全門店、即時顯示「營業中／關門時間」與步行導航，免等載入、永無限流。
          </p>
        </div>
      </div>
    </div>
  );
}

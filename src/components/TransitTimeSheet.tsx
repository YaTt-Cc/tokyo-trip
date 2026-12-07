import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bus,
  CarTaxiFront,
  Check,
  Clock,
  ExternalLink,
  Footprints,
  Navigation,
  RefreshCw,
  RotateCcw,
  TrainFront,
  X,
} from 'lucide-react';
import type { DayPlan, FoodSpot, ItineraryItem, TravelMode } from '../types/trip';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { buildTransitDirectionsUrl, resolveLocationQuery } from '../utils/maps';
import {
  estimateTravelBetweenCoords,
  formatDurationZh,
  geocodeJapanPlace,
  resolveKnownCoords,
  TRAVEL_MODE_META,
  type GeoPoint,
  type LegTravelEstimate,
} from '../utils/travelTime';

const MINUTE_PRESETS = [5, 10, 15, 25, 40, 60, 90];

const TRAVEL_MODES: TravelMode[] = ['transit', 'walk', 'bus', 'shinkansen', 'taxi'];

export function TravelModeGlyph({ mode, size = 13 }: { mode: TravelMode; size?: number }) {
  switch (mode) {
    case 'walk':
      return <Footprints size={size} strokeWidth={1.75} />;
    case 'bus':
      return <Bus size={size} strokeWidth={1.75} />;
    case 'taxi':
      return <CarTaxiFront size={size} strokeWidth={1.75} />;
    default:
      return <TrainFront size={size} strokeWidth={1.75} />;
  }
}

export type TransitSheetTarget =
  | {
      kind: 'leg';
      fromItem: ItineraryItem;
      toItem: ItineraryItem;
      autoEstimate: LegTravelEstimate | null;
    }
  | {
      kind: 'compare';
      currentDay: DayPlan;
    }
  | null;

interface PlaceOption {
  id: string;
  group: string;
  label: string;
  query: string;
  coords: GeoPoint | null;
}

interface TransitTimeSheetProps {
  target: TransitSheetTarget;
  days: DayPlan[];
  foodSpots: FoodSpot[];
  onClose: () => void;
  onSaveLeg: (
    fromItemId: string,
    patch: { travelMinutesToNext?: number; travelModeToNext?: TravelMode }
  ) => void;
}

export function TransitTimeSheet({
  target,
  days,
  foodSpots,
  onClose,
  onSaveLeg,
}: TransitTimeSheetProps) {
  useEscapeClose(Boolean(target), onClose);

  // === Mode A: Leg Editor state ===
  const [minutesRaw, setMinutesRaw] = useState('');
  const [mode, setMode] = useState<TravelMode>('transit');

  // === Mode B: Arbitrary 2-Point Compare state ===
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareResult, setCompareResult] = useState<{
    minutes: number;
    distanceKm: number;
    mode: TravelMode;
    fromLabel: string;
    toLabel: string;
  } | null>(null);

  const placeOptions = useMemo<PlaceOption[]>(() => {
    const list: PlaceOption[] = [];
    const seen = new Set<string>();

    const push = (group: string, label: string, query: string, coords: GeoPoint | null) => {
      const key = `${group}:${label}`;
      if (seen.has(key) || !label.trim()) return;
      seen.add(key);
      list.push({ id: key, group, label, query, coords });
    };

    if (target?.kind === 'compare') {
      if (target.currentDay.hotelName) {
        push(
          '今晚酒店',
          target.currentDay.hotelName,
          target.currentDay.hotelAddressJp || target.currentDay.hotelName,
          resolveKnownCoords(target.currentDay.hotelName)
        );
      }
      target.currentDay.items.forEach((it) => {
        push(
          `Day ${target.currentDay.dayNumber} 行程`,
          it.title,
          resolveLocationQuery(it),
          resolveKnownCoords(it)
        );
      });
    }

    days.forEach((d) => {
      if (d.hotelName && d.dayNumber < 7) {
        push(
          '6 晚住宿',
          `Day ${d.dayNumber} ${d.hotelName}`,
          d.hotelAddressJp || d.hotelName,
          resolveKnownCoords(d.hotelName)
        );
      }
    });

    foodSpots.forEach((f) => {
      push(
        `美食庫（${f.area}）`,
        f.name,
        f.jpName || f.name,
        resolveKnownCoords(`${f.name} ${f.jpName ?? ''} ${f.area}`)
      );
    });

    return list;
  }, [target, days, foodSpots]);

  useEffect(() => {
    if (!target) return;
    if (target.kind === 'leg') {
      const manual = target.fromItem.travelMinutesToNext;
      setMinutesRaw(
        manual && manual > 0
          ? String(manual)
          : target.autoEstimate
          ? String(target.autoEstimate.minutes)
          : ''
      );
      setMode(
        target.fromItem.travelModeToNext ?? target.autoEstimate?.mode ?? 'transit'
      );
    } else {
      const defaultFrom =
        target.currentDay.hotelName || target.currentDay.items[0]?.title || '東京站';
      const defaultTo = target.currentDay.items[1]?.title || target.currentDay.items[0]?.title || '晴空塔';
      setFromText(defaultFrom);
      setToText(defaultTo);
      setCompareResult(null);
      setCompareError(null);
    }
  }, [target]);

  if (!target) return null;

  const handleSaveLegSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (target.kind !== 'leg') return;
    const mins = Number.parseInt(minutesRaw.replace(/[^\d]/g, ''), 10);
    onSaveLeg(target.fromItem.id, {
      travelMinutesToNext: Number.isFinite(mins) && mins > 0 ? mins : undefined,
      travelModeToNext: mode,
    });
    onClose();
  };

  const handleResetLegAuto = () => {
    if (target.kind !== 'leg') return;
    onSaveLeg(target.fromItem.id, {
      travelMinutesToNext: undefined,
      travelModeToNext: undefined,
    });
    onClose();
  };

  const handleRunCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    const fromQ = fromText.trim();
    const toQ = toText.trim();
    if (!fromQ || !toQ) return;

    setComparing(true);
    setCompareError(null);

    const optA = placeOptions.find((o) => o.label === fromQ || o.query === fromQ);
    const optB = placeOptions.find((o) => o.label === toQ || o.query === toQ);

    const [ptA, ptB] = await Promise.all([
      geocodeJapanPlace(optA?.query ?? fromQ, optA?.coords),
      geocodeJapanPlace(optB?.query ?? toQ, optB?.coords),
    ]);

    setComparing(false);

    if (!ptA || !ptB) {
      setCompareResult(null);
      setCompareError(
        `暫未能自動定位「${!ptA ? fromQ : toQ}」，請試試輸入更完整日文／英文地名，或直接撳下方開 Google Maps 查路線。`
      );
      return;
    }

    const est = estimateTravelBetweenCoords(ptA, ptB);
    setCompareResult({
      ...est,
      fromLabel: fromQ,
      toLabel: toQ,
    });
  };

  const compareMapsUrl =
    fromText.trim() && toText.trim()
      ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
          fromText.trim()
        )}&destination=${encodeURIComponent(toText.trim())}&travelmode=transit`
      : null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transit-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="transit-sheet-title" style={{ fontSize: 'var(--text-xl)' }}>
            {target.kind === 'leg' ? '微調站對站車程時間' : '任意兩點快速測車程'}
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        {target.kind === 'leg' ? (
          <form onSubmit={handleSaveLegSubmit} className="stack-md">
            <div className="paper-panel paper-panel--tinted" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>路段</div>
              <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600, marginTop: 2 }}>
                {target.fromItem.title} → {target.toItem.title}
              </div>
              {target.autoEstimate && (
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--indigo)', marginTop: 4 }}>
                  系統參考：約 {formatDurationZh(target.autoEstimate.minutes)}
                  {target.autoEstimate.distanceKm !== undefined
                    ? `（直線約 ${target.autoEstimate.distanceKm} km）`
                    : ''}
                </div>
              )}
            </div>

            <div className="field-group">
              <span className="field-label">交通方式</span>
              <div className="chip-row">
                {TRAVEL_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip ${mode === m ? 'chip--active' : ''}`}
                    onClick={() => setMode(m)}
                  >
                    <TravelModeGlyph mode={m} size={12} />
                    {TRAVEL_MODE_META[m].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="leg-minutes">
                預計需時（分鐘）
              </label>
              <input
                id="leg-minutes"
                type="text"
                inputMode="numeric"
                className="input mono"
                style={{ fontSize: '1.1rem', fontWeight: 600 }}
                placeholder="例如：25"
                value={minutesRaw}
                onChange={(e) => setMinutesRaw(e.target.value.replace(/[^\d]/g, ''))}
              />
              <div className="chip-row" style={{ marginTop: 4 }}>
                {MINUTE_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip mono ${minutesRaw === String(m) ? 'chip--active' : ''}`}
                    onClick={() => setMinutesRaw(String(m))}
                  >
                    {m >= 60 ? `${m / 60}h` : `${m}m`}
                  </button>
                ))}
              </div>
            </div>

            <div className="action-row" style={{ justifyContent: 'space-between' }}>
              <div className="action-row">
                <button type="submit" className="btn btn--primary">
                  <Check size={15} strokeWidth={2} />
                  儲存車程
                </button>
                {target.fromItem.travelMinutesToNext !== undefined && (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={handleResetLegAuto}
                  >
                    <RotateCcw size={14} strokeWidth={1.75} />
                    還原自動估算
                  </button>
                )}
              </div>

              <a
                href={buildTransitDirectionsUrl(target.fromItem, target.toItem)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--outline btn--sm"
                style={{ textDecoration: 'none' }}
              >
                <Navigation size={13} strokeWidth={1.75} />
                開 Maps 查班次
                <ExternalLink size={11} strokeWidth={1.75} />
              </a>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRunCompare} className="stack-md">
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.5 }}>
              未決定排唔排入行程？揀兩個收藏地點或直接輸入任何日本景點／站名，免費即時估算大概車程同距離。
            </p>

            <div className="field-group">
              <label className="field-label" htmlFor="cmp-from">
                出發地點（起點）
              </label>
              <input
                id="cmp-from"
                type="text"
                className="input"
                placeholder="輸入地名，或從下方清單速選"
                value={fromText}
                onChange={(e) => setFromText(e.target.value)}
                required
              />
              <select
                className="select"
                aria-label="從行程或美食庫速選起點"
                value=""
                onChange={(e) => {
                  if (e.target.value) setFromText(e.target.value);
                }}
              >
                <option value="">＋ 從酒店／行程／美食庫速選起點…</option>
                {placeOptions.map((opt) => (
                  <option key={`from-${opt.id}`} value={opt.label}>
                    [{opt.group}] {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  setFromText(toText);
                  setToText(fromText);
                }}
              >
                <ArrowLeftRight size={13} strokeWidth={1.75} />
                對調起點與終點
              </button>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="cmp-to">
                目的地（終點）
              </label>
              <input
                id="cmp-to"
                type="text"
                className="input"
                placeholder="輸入地名，或從下方清單速選"
                value={toText}
                onChange={(e) => setToText(e.target.value)}
                required
              />
              <select
                className="select"
                aria-label="從行程或美食庫速選終點"
                value=""
                onChange={(e) => {
                  if (e.target.value) setToText(e.target.value);
                }}
              >
                <option value="">＋ 從酒店／行程／美食庫速選終點…</option>
                {placeOptions.map((opt) => (
                  <option key={`to-${opt.id}`} value={opt.label}>
                    [{opt.group}] {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="action-row">
              <button
                type="submit"
                className="btn btn--primary"
                disabled={comparing || !fromText.trim() || !toText.trim()}
              >
                {comparing ? (
                  <RefreshCw size={14} strokeWidth={2} className="spin" />
                ) : (
                  <Clock size={14} strokeWidth={2} />
                )}
                {comparing ? '估算中…' : '估算大概車程'}
              </button>

              {compareMapsUrl && (
                <a
                  href={compareMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--outline"
                  style={{ textDecoration: 'none' }}
                >
                  <Navigation size={14} strokeWidth={1.75} />
                  開 Google Maps 查準確班次
                  <ExternalLink size={12} strokeWidth={1.75} />
                </a>
              )}
            </div>

            {compareError && (
              <div className="notice-strip notice-strip--ochre" style={{ fontSize: 'var(--text-xs)' }}>
                {compareError}
              </div>
            )}

            {compareResult && (
              <div className="paper-panel" style={{ borderColor: 'var(--indigo)' }}>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  {compareResult.fromLabel} → {compareResult.toLabel}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginTop: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    className="mono"
                    style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--indigo)' }}
                  >
                    約 {formatDurationZh(compareResult.minutes)}
                  </span>
                  <div style={{ display: 'inline-flex', gap: 6 }}>
                    <span className="tag tag--indigo">
                      <TravelModeGlyph mode={compareResult.mode} size={11} />
                      建議{TRAVEL_MODE_META[compareResult.mode].shortLabel}
                    </span>
                    <span className="tag tag--neutral mono">
                      直線約 {compareResult.distanceKm} km
                    </span>
                  </div>
                </div>
                <p style={{ marginTop: 6, fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  此為免 API 免費參考估算（已計入一般轉乘緩衝），實際發車班次請按上方開 Google Maps 確認。
                </p>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

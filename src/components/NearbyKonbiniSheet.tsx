import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BedDouble,
  Clock,
  CreditCard,
  ExternalLink,
  Globe,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Store,
  X,
} from 'lucide-react';
import { useEscapeClose } from '../hooks/useEscapeClose';
import {
  buildGoogleMapsNearbyKonbiniUrl,
  buildKonbiniPinUrl,
  buildKonbiniWalkUrl,
  fetchApproximateIpPosition,
  fetchNearbyKonbini,
  formatDistanceM,
  KONBINI_BRAND_META,
  requestCurrentPosition,
  resolveManualCurrentLocation,
  type KonbiniBrand,
  type NearbyKonbini,
} from '../services/konbini';
import type { DayPlan } from '../types/trip';
import {
  geocodeJapanPlace,
  resolveKnownCoords,
  type GeoPoint,
} from '../utils/travelTime';

export type KonbiniSearchMode = 'gps' | 'anchor';

interface AnchorOption {
  id: string;
  group: 'hotel' | 'stop';
  label: string;
  queryText: string;
  point: GeoPoint | null;
}

interface NearbyKonbiniSheetProps {
  open: boolean;
  initialMode: KonbiniSearchMode;
  initialDayId?: string;
  days: DayPlan[];
  onClose: () => void;
}

const RADIUS_OPTIONS = [300, 500, 1000] as const;
const BRAND_ORDER: KonbiniBrand[] = ['seven', 'lawson', 'familymart', 'newdays', 'other'];

export function NearbyKonbiniSheet({
  open,
  initialMode,
  initialDayId,
  days,
  onClose,
}: NearbyKonbiniSheetProps) {
  useEscapeClose(open, onClose);

  // Build selectable hotel & stop anchors from trip days
  const anchorOptions = useMemo<AnchorOption[]>(() => {
    const hotels: AnchorOption[] = [];
    const stops: AnchorOption[] = [];

    for (const day of days) {
      if (
        day.hotelName &&
        !day.hotelName.includes('待貼上') &&
        !day.hotelName.includes('退房')
      ) {
        const query = [day.hotelAddressJp, day.hotelName].filter(Boolean).join(' ');
        const point =
          resolveKnownCoords({
            mapsUrl: day.hotelMapsUrl,
            mapsQuery: day.hotelName,
            jpName: day.hotelAddressJp,
            title: day.hotelName,
            area: day.region,
          }) ??
          (day.weatherCoords ? { lat: day.weatherCoords.lat, lon: day.weatherCoords.lon } : null);

        hotels.push({
          id: `hotel_${day.id}`,
          group: 'hotel',
          label: `Day ${day.dayNumber} 酒店 · ${day.hotelName}`,
          queryText: query || day.region,
          point,
        });
      }

      for (const item of day.items) {
        if (item.category === 'note') continue;
        if (item.area?.trim() === '香港') continue;
        const point = resolveKnownCoords(item);
        stops.push({
          id: `stop_${item.id}`,
          group: 'stop',
          label: `Day ${day.dayNumber} ${item.time} · ${item.title}`,
          queryText: item.mapsQuery || item.jpName || `${item.title} ${item.area ?? ''}`.trim(),
          point,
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
  const [radiusM, setRadiusM] = useState<number>(500);
  const [brandFilter, setBrandFilter] = useState<KonbiniBrand | 'all'>('all');

  const [gpsPoint, setGpsPoint] = useState<GeoPoint | null>(null);
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | null>(null);
  const [gpsOutsideJapan, setGpsOutsideJapan] = useState(false);
  const [gpsSource, setGpsSource] = useState<'gps' | 'ip' | 'manual'>('gps');
  const [gpsSourceLabel, setGpsSourceLabel] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [manualQuery, setManualQuery] = useState('');

  const [resolvedAnchorPoint, setResolvedAnchorPoint] = useState<GeoPoint | null>(null);
  const [stores, setStores] = useState<NearbyKonbini[]>([]);
  const [loadingStores, setLoadingStores] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);

  const selectedAnchor = useMemo(
    () => anchorOptions.find((a) => a.id === selectedAnchorId) ?? anchorOptions[0] ?? null,
    [anchorOptions, selectedAnchorId]
  );

  // Sync mode and default anchor whenever sheet opens
  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setSelectedAnchorId(defaultAnchorId);
    setBrandFilter('all');
    setSearchError(null);
  }, [open, initialMode, defaultAnchorId]);

  const runGpsLocate = useCallback(async () => {
    setGpsLoading(true);
    setGpsError(null);
    setSearchError(null);
    const res = await requestCurrentPosition();
    setGpsLoading(false);
    if (res.ok) {
      setGpsPoint(res.point);
      setGpsAccuracyM(res.accuracyM);
      setGpsOutsideJapan(res.outsideJapan);
      setGpsSource(res.source);
      setGpsSourceLabel(res.sourceLabel ?? null);
    } else {
      setGpsError(res.message);
    }
  }, []);

  const runIpFallback = useCallback(async () => {
    setGpsLoading(true);
    setGpsError(null);
    setSearchError(null);
    const res = await fetchApproximateIpPosition();
    setGpsLoading(false);
    if (res.ok) {
      setGpsPoint(res.point);
      setGpsAccuracyM(res.accuracyM);
      setGpsOutsideJapan(res.outsideJapan);
      setGpsSource(res.source);
      setGpsSourceLabel(res.sourceLabel ?? null);
      // Approximate IP position covers a wider neighborhood; ensure at least 500m radius
      setRadiusM((prev) => (prev < 500 ? 500 : prev));
    } else {
      setGpsError(res.message);
    }
  }, []);

  const handleManualLocateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    setGpsLoading(true);
    setGpsError(null);
    setSearchError(null);
    const res = await resolveManualCurrentLocation(manualQuery);
    setGpsLoading(false);
    if (res.ok) {
      setGpsPoint(res.point);
      setGpsAccuracyM(res.accuracyM);
      setGpsOutsideJapan(res.outsideJapan);
      setGpsSource(res.source);
      setGpsSourceLabel(res.sourceLabel ?? null);
    } else {
      setGpsError(res.message);
    }
  };

  // Trigger GPS automatically when open & in GPS mode without coordinates yet
  useEffect(() => {
    if (!open || mode !== 'gps') return;
    if (!gpsPoint && !gpsLoading && !gpsError) {
      void runGpsLocate();
    }
  }, [open, mode, gpsPoint, gpsLoading, gpsError, runGpsLocate]);

  // Resolve anchor coordinates (instant offline table, or fallback Nominatim geocode)
  useEffect(() => {
    if (!open || mode !== 'anchor' || !selectedAnchor) return;
    let cancelled = false;

    if (selectedAnchor.point) {
      setResolvedAnchorPoint(selectedAnchor.point);
      return;
    }

    setResolvedAnchorPoint(null);
    setLoadingStores(true);
    geocodeJapanPlace(selectedAnchor.queryText).then((pt) => {
      if (cancelled) return;
      if (pt) {
        setResolvedAnchorPoint(pt);
      } else {
        setLoadingStores(false);
        setSearchError('暫時未能定位呢個地點，請改揀其他酒店或直接用 Google Maps 搜尋。');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, mode, selectedAnchor]);

  const activePoint = mode === 'gps' ? gpsPoint : resolvedAnchorPoint;

  const executeStoreSearch = useCallback(
    async (point: GeoPoint, radius: number, forceRefresh = false) => {
      setLoadingStores(true);
      setSearchError(null);
      try {
        const res = await fetchNearbyKonbini(point, radius, { forceRefresh });
        setStores(res.stores);
        setFromCache(res.fromCache);
      } catch {
        setStores([]);
        setSearchError('附近便利店資料暫時讀取唔到（網絡受限或伺服器繁忙），請按下方直接開 Google Maps 搜尋。');
      } finally {
        setLoadingStores(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open || !activePoint) return;
    let cancelled = false;

    setStores([]);
    setLoadingStores(true);
    setSearchError(null);
    fetchNearbyKonbini(activePoint, radiusM)
      .then((res) => {
        if (cancelled) return;
        setStores(res.stores);
        setFromCache(res.fromCache);
        setLoadingStores(false);
      })
      .catch(() => {
        if (cancelled) return;
        setStores([]);
        setSearchError('附近便利店資料暫時讀取唔到（網絡受限或伺服器繁忙），請按下方直接開 Google Maps 搜尋。');
        setLoadingStores(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, activePoint, radiusM]);

  const brandCounts = useMemo(() => {
    const counts: Record<KonbiniBrand, number> = {
      seven: 0,
      lawson: 0,
      familymart: 0,
      newdays: 0,
      other: 0,
    };
    for (const s of stores) {
      counts[s.brand] += 1;
    }
    return counts;
  }, [stores]);

  const visibleStores = useMemo(() => {
    if (brandFilter === 'all') return stores;
    return stores.filter((s) => s.brand === brandFilter);
  }, [stores, brandFilter]);

  if (!open) return null;

  const hotelAnchors = anchorOptions.filter((a) => a.group === 'hotel');
  const stopAnchors = anchorOptions.filter((a) => a.group === 'stop');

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
            附近便利店搜尋
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="stack-sm">
          {/* 2-Mode Switcher: Live GPS vs Hotel/Stop Anchor */}
          <div className="konbini-mode-bar" role="tablist" aria-label="選擇搜尋定位方式">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'gps'}
              className={`mode-switch-btn ${mode === 'gps' ? 'mode-switch-btn--active' : ''}`}
              onClick={() => {
                setMode('gps');
                setBrandFilter('all');
                if (!gpsPoint) {
                  setStores([]);
                }
              }}
            >
              <LocateFixed size={14} strokeWidth={1.75} />
              我而家位置 (GPS)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'anchor'}
              className={`mode-switch-btn ${mode === 'anchor' ? 'mode-switch-btn--active' : ''}`}
              onClick={() => {
                setMode('anchor');
                setBrandFilter('all');
              }}
            >
              <BedDouble size={14} strokeWidth={1.75} />
              酒店／站點附近
            </button>
          </div>

          {/* Active Location Context Panel */}
          <div className="konbini-anchor-panel">
            {mode === 'gps' ? (
              <>
                <div className="konbini-gps-row">
                  <span className="konbini-gps-status">
                    <LocateFixed size={14} strokeWidth={1.85} style={{ color: 'var(--indigo)', flexShrink: 0 }} />
                    {gpsLoading
                      ? '正在定位中…'
                      : gpsPoint
                      ? gpsSource === 'gps'
                        ? `已 GPS 定位（精度約 ${gpsAccuracyM ?? 30}m）`
                        : gpsSource === 'ip'
                        ? `網絡大約位置 · ${gpsSourceLabel ?? '約 2km 內'}`
                        : `已定位 · ${gpsSourceLabel ?? '自訂地點'}`
                      : '尚未取得 GPS 位置'}
                  </span>
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => void runGpsLocate()}
                    disabled={gpsLoading}
                  >
                    <RefreshCw size={12} strokeWidth={1.75} className={gpsLoading ? 'spin' : ''} />
                    重新 GPS 定位
                  </button>
                </div>

                {/* Quick manual place / Maps link input (instant fallback if GPS unavailable) */}
                <form className="konbini-manual-form" onSubmit={handleManualLocateSubmit}>
                  <input
                    type="text"
                    className="input konbini-manual-input"
                    placeholder="輸入車站／地名（如 新宿、尖沙咀）…"
                    value={manualQuery}
                    onChange={(e) => setManualQuery(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="btn btn--ink btn--sm"
                    disabled={gpsLoading || !manualQuery.trim()}
                  >
                    <Search size={13} strokeWidth={1.8} />
                    搵附近
                  </button>
                </form>

                {gpsOutsideJapan && gpsPoint && (
                  <div className="notice-strip" style={{ padding: '8px 10px' }}>
                    <span style={{ fontSize: 'var(--text-xs)', lineHeight: 1.45 }}>
                      偵測到呢個位置喺日本以外（已幫你搜緊身邊便利店）；想預查日本行程可切換右上方「酒店／站點附近」。
                    </span>
                  </div>
                )}

                {gpsError && (
                  <div className="notice-strip notice-strip--accent" style={{ padding: '8px 10px' }}>
                    <AlertCircle size={15} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div className="stack-xs" style={{ fontSize: 'var(--text-xs)' }}>
                      <span>{gpsError}</span>
                      <div className="action-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn--ink btn--sm"
                          onClick={() => void runIpFallback()}
                          disabled={gpsLoading}
                        >
                          <Globe size={13} strokeWidth={1.75} />
                          用網絡大約位置試搵
                        </button>
                        <button
                          type="button"
                          className="btn btn--outline btn--sm"
                          onClick={() => setMode('anchor')}
                        >
                          <BedDouble size={13} strokeWidth={1.75} />
                          改查酒店附近
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="field-group">
                <label className="field-label" htmlFor="konbini-anchor-select">
                  揀選酒店或行程站點
                </label>
                <select
                  id="konbini-anchor-select"
                  className="select"
                  value={selectedAnchorId}
                  onChange={(e) => {
                    setSelectedAnchorId(e.target.value);
                    setBrandFilter('all');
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
            )}

            {/* Radius & Refresh Controls */}
            <div className="konbini-controls-row">
              <div className="konbini-radius-group" role="group" aria-label="搜尋半徑">
                {RADIUS_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`chip ${radiusM === r ? 'chip--active' : ''}`}
                    onClick={() => setRadiusM(r)}
                  >
                    {r >= 1000 ? '1km' : `${r}m`}
                  </button>
                ))}
              </div>

              {activePoint && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => void executeStoreSearch(activePoint, radiusM, true)}
                  disabled={loadingStores}
                >
                  <RefreshCw size={12} strokeWidth={1.75} className={loadingStores ? 'spin' : ''} />
                  更新清單
                </button>
              )}
            </div>
          </div>

          {/* Always-Ready 1-Tap Google Maps Quick Launch Strip (100% reliable in Japan & HK) */}
          <div className="konbini-gmaps-strip" aria-label="一鍵直開 Google Maps 搜附近便利店">
            <div className="konbini-gmaps-label">
              <MapPin size={12} strokeWidth={1.85} style={{ color: 'var(--indigo)', flexShrink: 0 }} />
              <span>一鍵直開 Google Maps（100% 齊全＋即時營業時間）</span>
            </div>
            <div className="konbini-brand-strip">
              {(
                [
                  { id: 'all', label: '全部便利店' },
                  { id: 'seven', label: '7-Eleven' },
                  { id: 'lawson', label: 'Lawson' },
                  { id: 'familymart', label: 'FamilyMart' },
                ] as const
              ).map((item) => (
                <a
                  key={item.id}
                  href={buildGoogleMapsNearbyKonbiniUrl(activePoint, item.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="konbini-gmaps-pill"
                >
                  <span>{item.label}</span>
                  <ExternalLink size={11} strokeWidth={1.75} />
                </a>
              ))}
            </div>
          </div>

          {/* Brand Filter Chips */}
          {!loadingStores && activePoint && stores.length > 0 && (
            <div className="konbini-brand-strip" role="group" aria-label="按便利店品牌篩選">
              <button
                type="button"
                className={`chip ${brandFilter === 'all' ? 'chip--active' : ''}`}
                onClick={() => setBrandFilter('all')}
              >
                全部 ({stores.length})
              </button>
              {BRAND_ORDER.filter(
                (b) => brandCounts[b] > 0 || b === 'seven' || b === 'lawson' || b === 'familymart'
              ).map((brand) => (
                <button
                  key={brand}
                  type="button"
                  className={`chip ${brandFilter === brand ? 'chip--active' : ''}`}
                  onClick={() => setBrandFilter(brand)}
                >
                  {KONBINI_BRAND_META[brand].label} ({brandCounts[brand]})
                </button>
              ))}
            </div>
          )}

          {/* Results Area */}
          {loadingStores ? (
            <div className="konbini-empty-box">
              <RefreshCw size={20} strokeWidth={1.75} className="spin" style={{ color: 'var(--indigo)' }} />
              <span>正在搜尋 {radiusM >= 1000 ? '1km' : `${radiusM}m`} 內嘅便利店…</span>
            </div>
          ) : searchError ? (
            <div className="konbini-empty-box">
              <AlertCircle size={20} strokeWidth={1.75} style={{ color: 'var(--accent-ink)' }} />
              <span>{searchError}</span>
              <a
                href={buildGoogleMapsNearbyKonbiniUrl(activePoint, brandFilter)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--primary btn--sm"
              >
                <ExternalLink size={13} strokeWidth={1.75} />
                直接喺 Google Maps 搜附近便利店
              </a>
            </div>
          ) : !activePoint ? (
            <div className="konbini-empty-box">
              <Store size={20} strokeWidth={1.75} style={{ color: 'var(--ink-muted)' }} />
              <span>請先允許 GPS 定位，或切換「酒店／站點附近」即時查看便利店。</span>
            </div>
          ) : visibleStores.length === 0 ? (
            <div className="konbini-empty-box">
              <Store size={20} strokeWidth={1.75} style={{ color: 'var(--ink-muted)' }} />
              <span>
                {brandFilter === 'all'
                  ? `半徑 ${radiusM >= 1000 ? '1km' : `${radiusM}m`} 內暫未搵到便利店。`
                  : `半徑 ${radiusM >= 1000 ? '1km' : `${radiusM}m`} 內暫無 ${KONBINI_BRAND_META[brandFilter].label}。`}
              </span>
              <div className="action-row" style={{ justifyContent: 'center' }}>
                {brandFilter !== 'all' && (
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => setBrandFilter('all')}
                  >
                    顯示全部品牌 ({stores.length})
                  </button>
                )}
                {radiusM < 1000 && (
                  <button
                    type="button"
                    className="btn btn--ink btn--sm"
                    onClick={() => setRadiusM(1000)}
                  >
                    擴大至 1km 再搜
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="konbini-list">
                {visibleStores.slice(0, 15).map((store) => {
                  const brandMeta = KONBINI_BRAND_META[store.brand];
                  const is24h = store.openingHours === '24/7';
                  return (
                    <article key={store.id} className="konbini-card">
                      <div className="konbini-card-head">
                        <div className="konbini-card-info">
                          <div className="konbini-card-badges">
                            <span className={`tag ${brandMeta.tagClass}`}>
                              {store.brandLabel}
                            </span>
                            {is24h && (
                              <span className="tag tag--neutral mono">
                                <Clock size={11} strokeWidth={1.75} />
                                24H
                              </span>
                            )}
                            {store.hasAtm && (
                              <span className="tag tag--neutral mono">
                                <CreditCard size={11} strokeWidth={1.75} />
                                ATM
                              </span>
                            )}
                          </div>
                          <h3 className="konbini-card-name">{store.name}</h3>
                          {store.address && (
                            <div className="konbini-card-addr">{store.address}</div>
                          )}
                        </div>

                        <div className="konbini-distance-box">
                          <span className="konbini-distance-m">{formatDistanceM(store.distanceM)}</span>
                          <span className="konbini-distance-walk">步行約 {store.walkMinutes} 分</span>
                        </div>
                      </div>

                      <div className="konbini-card-actions">
                        <a
                          href={buildKonbiniWalkUrl(
                            store,
                            mode === 'anchor'
                              ? resolvedAnchorPoint
                              : gpsSource === 'manual'
                              ? gpsPoint
                              : null
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn--ink btn--sm"
                        >
                          <Navigation size={13} strokeWidth={1.75} />
                          步行導航
                        </a>
                        <a
                          href={buildKonbiniPinUrl(store)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="map-chip"
                        >
                          <MapPin size={12} strokeWidth={1.75} />
                          <span>Google Maps 詳情</span>
                          <ExternalLink size={11} strokeWidth={1.75} />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>

              {radiusM < 1000 && visibleStores.length < 3 && (
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => setRadiusM(1000)}
                  >
                    想睇更多？擴大至 1km 搜尋
                  </button>
                </div>
              )}
            </>
          )}

          {/* Always-Available Zero-Failure Fallback Footer */}
          <div className="konbini-fallback-bar">
            <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
              OpenStreetMap{fromCache ? ' · 快取' : ''} · 距離僅供參考
            </span>
            <a
              href={buildGoogleMapsNearbyKonbiniUrl(activePoint, brandFilter)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--outline btn--sm"
            >
              <ExternalLink size={12} strokeWidth={1.75} />
              開 Google Maps 搜
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

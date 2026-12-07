import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BedDouble,
  Briefcase,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  KeyRound,
  MapPin,
  Navigation,
  Plus,
  Store,
} from 'lucide-react';
import { HotelEditorSheet } from '../components/HotelEditorSheet';
import { ItemEditorSheet } from '../components/ItemEditorSheet';
import { LuggageSheet } from '../components/LuggageSheet';
import { NearbyKonbiniSheet } from '../components/NearbyKonbiniSheet';
import {
  TransitTimeSheet,
  TravelModeGlyph,
  type TransitSheetTarget,
} from '../components/TransitTimeSheet';
import { WeatherStrip } from '../components/WeatherStrip';
import { useTrip } from '../context/TripContext';
import type { ItineraryCategory, ItineraryItem, TravelMode } from '../types/trip';
import { getEffectiveLuggageData, LUGGAGE_MODE_META } from '../utils/luggage';
import {
  buildPlaceLink,
  buildReturnToHotelUrl,
  buildTransitDirectionsUrl,
  formatDaySummaryText,
  resolveLocationQuery,
} from '../utils/maps';
import {
  autoEstimateMissingLegs,
  formatDurationZh,
  resolveLegEstimate,
  TRAVEL_MODE_META,
  type LegTravelEstimate,
} from '../utils/travelTime';

const CATEGORY_META: Record<
  ItineraryCategory,
  { label: string; tagClass: string }
> = {
  transit: { label: '交通', tagClass: 'tag--indigo' },
  sightseeing: { label: '景點', tagClass: 'tag--neutral' },
  food: { label: '美食', tagClass: 'tag--accent' },
  onsen: { label: '溫泉', tagClass: 'tag--pine' },
  hotel: { label: '住宿', tagClass: 'tag--ochre' },
  shopping: { label: '購物', tagClass: 'tag--neutral' },
  note: { label: '備忘', tagClass: 'tag--ochre' },
};

export function ItineraryView() {
  const { doc, setDays } = useTrip();
  const [selectedDayId, setSelectedDayId] = useState<string>(() => doc.days[0]?.id ?? 'day-1');
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [hotelSheetOpen, setHotelSheetOpen] = useState(false);
  const [konbiniSheetOpen, setKonbiniSheetOpen] = useState(false);
  const [luggageSheetOpen, setLuggageSheetOpen] = useState(false);
  const [transitSheetTarget, setTransitSheetTarget] = useState<TransitSheetTarget>(null);
  const [copiedDay, setCopiedDay] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [asyncLegMap, setAsyncLegMap] = useState<Record<string, LegTravelEstimate>>({});
  const [estimatingLegs, setEstimatingLegs] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  const currentDay = doc.days.find((d) => d.id === selectedDayId) ?? doc.days[0];

  // Background auto-geocoding for any newly added Japan stops not in the offline table
  useEffect(() => {
    if (!currentDay) return;
    let cancelled = false;
    const needsLookup = currentDay.items.some((item, idx) => {
      const next = currentDay.items[idx + 1];
      if (!next || item.category === 'note' || next.category === 'note') return false;
      return resolveLegEstimate(item, next) === null;
    });
    if (!needsLookup) {
      setEstimatingLegs(false);
      return;
    }

    setEstimatingLegs(true);
    autoEstimateMissingLegs(currentDay.items)
      .then((found) => {
        if (cancelled) return;
        if (Object.keys(found).length > 0) {
          setAsyncLegMap((prev) => ({ ...prev, ...found }));
        }
        setEstimatingLegs(false);
      })
      .catch(() => {
        if (!cancelled) setEstimatingLegs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentDay]);

  const { legEstimates, totalTransitMinutes } = useMemo(() => {
    if (!currentDay) return { legEstimates: [], totalTransitMinutes: 0 };
    const estimates = currentDay.items.map((item, idx) => {
      const next = currentDay.items[idx + 1];
      if (!next || item.category === 'note' || next.category === 'note') return null;
      return resolveLegEstimate(item, next) ?? asyncLegMap[item.id] ?? null;
    });
    const total = estimates.reduce((acc, est) => acc + (est?.minutes ?? 0), 0);
    return { legEstimates: estimates, totalTransitMinutes: total };
  }, [currentDay, asyncLegMap]);

  if (!currentDay) {
    return (
      <div className="empty-timeline">
        <p>暫未建立任何每日行程</p>
      </div>
    );
  }

  const hotelNav = buildReturnToHotelUrl(currentDay);
  const luggageData = getEffectiveLuggageData(doc.luggage);
  const dayLuggage = luggageData.dayPlans[currentDay.id];
  const storedLockers = luggageData.activeLockers.filter((l) => l.status === 'stored');

  const handleSaveItem = (saved: ItineraryItem) => {
    const isEditing = currentDay.items.some((it) => it.id === saved.id);
    setDays((prev) =>
      prev.map((day) => {
        if (day.id !== currentDay.id) return day;
        const exists = day.items.some((it) => it.id === saved.id);
        const nextItems = exists
          ? day.items.map((it) => (it.id === saved.id ? saved : it))
          : [...day.items, saved].sort((a, b) => a.time.localeCompare(b.time));
        return { ...day, items: nextItems };
      })
    );
    showToast(isEditing ? `已更新「${saved.title}」` : `已加入「${saved.title}」`);
  };

  const handleDeleteItem = (itemId: string) => {
    setDays((prev) =>
      prev.map((day) =>
        day.id === currentDay.id
          ? { ...day, items: day.items.filter((it) => it.id !== itemId) }
          : day
      )
    );
    showToast('已刪除該行程站點');
  };

  const handleMoveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= currentDay.items.length) return;
    setDays((prev) =>
      prev.map((day) => {
        if (day.id !== currentDay.id) return day;
        const copy = [...day.items];
        const [moved] = copy.splice(index, 1);
        copy.splice(target, 0, moved);
        return { ...day, items: copy };
      })
    );
  };

  const handleSaveHotel = (patch: {
    hotelName: string;
    hotelAddressJp: string;
    hotelMapsUrl?: string;
  }) => {
    setDays((prev) =>
      prev.map((day) => (day.id === currentDay.id ? { ...day, ...patch } : day))
    );
    showToast(`已更新今晚住宿「${patch.hotelName}」`);
  };

  const handleSaveLeg = (
    fromItemId: string,
    patch: { travelMinutesToNext?: number; travelModeToNext?: TravelMode }
  ) => {
    setDays((prev) =>
      prev.map((day) => {
        if (day.id !== currentDay.id) return day;
        return {
          ...day,
          items: day.items.map((it) => (it.id === fromItemId ? { ...it, ...patch } : it)),
        };
      })
    );
    showToast(
      patch.travelMinutesToNext
        ? `已更新車程時間（約 ${formatDurationZh(patch.travelMinutesToNext)}）`
        : '已恢復自動估算車程'
    );
  };

  const handleCopyDay = async () => {
    const text = formatDaySummaryText(currentDay);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDay(true);
      window.setTimeout(() => setCopiedDay(false), 1800);
    } catch {
      // Fallback if clipboard API unavailable
    }
  };

  return (
    <div className="view-frame">
      {/* Horizontal Day Selector */}
      <div className="day-strip" role="tablist" aria-label="選擇行程日數">
        {doc.days.map((day) => {
          const isActive = day.id === currentDay.id;
          return (
            <button
              key={day.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`day-pill ${isActive ? 'day-pill--active' : ''}`}
              onClick={() => setSelectedDayId(day.id)}
            >
              <span className="day-pill-num">DAY {day.dayNumber}</span>
              <span className="day-pill-date">
                {day.date.slice(5).replace('-', '/')} ({day.weekdayLabel})
              </span>
              <span className="day-pill-region">{day.region}</span>
            </button>
          );
        })}
      </div>

      {toast && (
        <div
          className="notice-strip notice-strip--pine"
          role="status"
          aria-live="polite"
          style={{ marginBottom: 'var(--space-3)' }}
        >
          <Check size={15} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{toast}</span>
        </div>
      )}

      {/* Day Header */}
      <div className="day-hero">
        <div>
          <h1 className="day-hero-title">
            Day {currentDay.dayNumber} · {currentDay.region}
          </h1>
          <div className="day-hero-meta">
            {currentDay.date}（星期{currentDay.weekdayLabel}）· {currentDay.items.length} 個站點
            {totalTransitMinutes > 0 && ` · 移動約 ${formatDurationZh(totalTransitMinutes)}`}
          </div>
        </div>

        <div className="day-hero-actions">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => setTransitSheetTarget({ kind: 'compare', currentDay })}
            title="任意揀兩個地點快速估算車程時間"
          >
            <Clock size={14} strokeWidth={1.75} />
            測車程
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={handleCopyDay}
            title="複製當日行程文字及連結（方便傳給旅伴或貼給 AI 修改）"
          >
            {copiedDay ? <Check size={14} strokeWidth={2} /> : <Copy size={14} strokeWidth={1.75} />}
            {copiedDay ? '已複製' : '複製'}
          </button>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              setEditingItem(null);
              setItemSheetOpen(true);
            }}
          >
            <Plus size={14} strokeWidth={2} />
            加行程
          </button>
        </div>
      </div>

      {/* Tonight's Hotel & One-Tap Return Home */}
      <div className="hotel-bar">
        <div className="hotel-bar-info">
          <div className="hotel-bar-label">
            <BedDouble size={13} strokeWidth={1.75} />
            <span>今晚住宿</span>
          </div>
          <div className="hotel-bar-name">{currentDay.hotelName ?? '尚未設定今晚酒店'}</div>
        </div>

        <div className="hotel-bar-btns">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => setHotelSheetOpen(true)}
          >
            <Edit3 size={13} strokeWidth={1.75} />
            貼連結
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => setKonbiniSheetOpen(true)}
            title="自動搜尋今晚酒店或我而家位置附近嘅便利店"
          >
            <Store size={13} strokeWidth={1.75} />
            附近便利店
          </button>
          {hotelNav.directionsUrl ? (
            <a
              href={hotelNav.directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--ink btn--sm"
              style={{ textDecoration: 'none' }}
            >
              <Navigation size={13} strokeWidth={1.75} />
              一鍵返酒店
            </a>
          ) : (
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => setHotelSheetOpen(true)}
            >
              <Navigation size={13} strokeWidth={1.75} />
              設定酒店
            </button>
          )}
        </div>
      </div>

      {/* Daily At-a-Glance Luggage & Coin-Locker Strip */}
      {dayLuggage && (
        <button
          type="button"
          className={`luggage-strip ${storedLockers.length > 0 ? 'luggage-strip--stored' : ''}`}
          onClick={() => setLuggageSheetOpen(true)}
          aria-label="開啟當日行李指引與儲物櫃備忘"
        >
          <div className="luggage-strip-left">
            <div className="luggage-strip-top">
              <span className="luggage-strip-kicker">
                <Briefcase size={13} strokeWidth={1.85} />
                今日行李
              </span>
              <span className={`tag ${LUGGAGE_MODE_META[dayLuggage.mode].tagClass}`}>
                {LUGGAGE_MODE_META[dayLuggage.mode].shortLabel}
              </span>
              {storedLockers.length > 0 && (
                <span className="tag tag--accent">
                  <KeyRound size={11} strokeWidth={1.85} />
                  寄存中 {storedLockers.length}
                </span>
              )}
            </div>
            <div className="luggage-strip-headline">{dayLuggage.headline}</div>
            {storedLockers.length > 0 && (
              <div className="luggage-strip-active-alert mono">
                待領取：{storedLockers[0].station} {storedLockers[0].exitArea}（{storedLockers[0].lockerNumber} · {storedLockers[0].paymentNote}）
              </div>
            )}
          </div>
          <span className="luggage-strip-cta">
            <span>{storedLockers.length > 0 ? '睇櫃號' : '指引'}</span>
            <ChevronRight size={13} strokeWidth={1.9} />
          </span>
        </button>
      )}

      {/* Live JMA / Open-Meteo Hourly Weather + Radar Shortcut */}
      {currentDay.weatherCoords && (
        <WeatherStrip
          lat={currentDay.weatherCoords.lat}
          lon={currentDay.weatherCoords.lon}
          targetDate={currentDay.date}
          locationLabel={currentDay.weatherCoords.label}
        />
      )}

      {/* Vertical Editorial Timeline */}
      {currentDay.items.length === 0 ? (
        <div className="empty-timeline">
          <p>呢一日暫時未有行程項目。</p>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              setEditingItem(null);
              setItemSheetOpen(true);
            }}
          >
            <Plus size={14} strokeWidth={2} />
            新增第一個站點
          </button>
        </div>
      ) : (
        <div className="timeline">
          {currentDay.items.map((item, idx) => {
            const cat = CATEGORY_META[item.category];
            const prevItem = idx > 0 ? currentDay.items[idx - 1] : null;
            const prevRoutedHere = Boolean(
              prevItem && prevItem.category !== 'note' && item.category !== 'note'
            );
            const nextItem = currentDay.items[idx + 1];
            const canRouteNext = Boolean(nextItem && item.category !== 'note' && nextItem.category !== 'note');

            return (
              <Fragment key={item.id}>
                <article className="timeline-entry">
                  <div className="timeline-time-col">
                    <span className="timeline-time">{item.time}</span>
                    {item.endTime && <span className="timeline-endtime">–{item.endTime}</span>}
                  </div>

                  <div className="timeline-body">
                    <div className="timeline-top-row">
                      <div>
                        <h2 className="timeline-title">{item.title}</h2>
                        {item.jpName && <div className="timeline-jp">{item.jpName}</div>}
                      </div>
                      <span className={`tag ${cat.tagClass}`}>{cat.label}</span>
                    </div>

                    <div className="timeline-meta-row">
                      {item.area && <span className="tag tag--neutral">{item.area}</span>}
                      {item.costJpy !== undefined && item.costJpy > 0 && (
                        <span className="tag tag--neutral mono">
                          ¥{item.costJpy.toLocaleString()}
                        </span>
                      )}
                    </div>

                    {/* Show transitNote inside the card only for the first stop (or after a note);
                        for subsequent stops it is displayed right inside the between-stops transit bridge */}
                    {item.transitNote && !prevRoutedHere && (
                      <div className="timeline-transit">{item.transitNote}</div>
                    )}

                    {item.notes && <p className="timeline-notes">{item.notes}</p>}

                    <div className="timeline-footer">
                      <div className="timeline-links">
                        <a
                          href={buildPlaceLink(item)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="map-chip"
                        >
                          <MapPin size={12} strokeWidth={1.75} />
                          <span>{item.mapsUrl ? '開啟地圖 Pin' : 'Google Maps'}</span>
                        </a>
                      </div>

                      <div className="timeline-item-controls">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => handleMoveItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label="向上移動"
                          title="向上移動"
                        >
                          <ArrowUp size={13} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => handleMoveItem(idx, 1)}
                          disabled={idx === currentDay.items.length - 1}
                          aria-label="向下移動"
                          title="向下移動"
                        >
                          <ArrowDown size={13} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            setEditingItem(item);
                            setItemSheetOpen(true);
                          }}
                          aria-label="編輯行程"
                          title="編輯行程"
                        >
                          <Edit3 size={13} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>

                {/* Between-Stops Transit Bridge (clearly separated between Stop A card and Stop B card) */}
                {canRouteNext && nextItem ? (() => {
                  const leg = legEstimates[idx] ?? null;
                  const mode: TravelMode = leg?.mode ?? 'transit';
                  const isManual = leg?.source === 'manual';

                  return (
                    <div className="transit-connector" aria-label={`前往下一站交通：${nextItem.title}`}>
                      <div className="transit-connector-rail" aria-hidden="true">
                        <span className="transit-rail-line" />
                        <span className="transit-rail-node">
                          <TravelModeGlyph mode={mode} size={12} />
                        </span>
                        <span className="transit-rail-line" />
                      </div>
                      <div className="transit-bridge">
                        <div className="transit-bridge-route">
                          {resolveLocationQuery(item)} → {resolveLocationQuery(nextItem)}
                        </div>
                        <div className="transit-connector-content">
                          <button
                            type="button"
                            className={`transit-time-pill ${isManual ? 'transit-time-pill--manual' : ''}`}
                            onClick={() =>
                              setTransitSheetTarget({
                                kind: 'leg',
                                fromItem: item,
                                toItem: nextItem,
                                autoEstimate: leg,
                              })
                            }
                            title="撳一下微調呢段預計車程時間"
                          >
                            <Clock size={11} strokeWidth={1.8} />
                            {leg ? (
                              <span>
                                {TRAVEL_MODE_META[mode].shortLabel}約{' '}
                                <strong className="mono">{formatDurationZh(leg.minutes)}</strong>
                                {leg.source === 'coords' && leg.distanceKm !== undefined
                                  ? ` · ${leg.distanceKm}km 估算`
                                  : leg.source === 'note'
                                  ? ' · 備註'
                                  : ''}
                              </span>
                            ) : estimatingLegs ? (
                              <span>自動估算車程中…</span>
                            ) : (
                              <span>設定車程時間</span>
                            )}
                          </button>

                          <a
                            href={buildTransitDirectionsUrl(item, nextItem)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="transit-maps-btn"
                            title={`用 Google Maps 查前往「${nextItem.title}」的實時路線`}
                          >
                            <span>路線</span>
                            <ExternalLink size={10} strokeWidth={1.8} />
                          </a>
                        </div>

                        {nextItem.transitNote && (
                          <div className="transit-bridge-note">{nextItem.transitNote}</div>
                        )}
                      </div>
                    </div>
                  );
                })() : nextItem ? (
                  <div className="timeline-spacer" aria-hidden="true" />
                ) : null}
              </Fragment>
            );
          })}
        </div>
      )}

      <ItemEditorSheet
        open={itemSheetOpen}
        initialItem={editingItem}
        onClose={() => setItemSheetOpen(false)}
        onSave={handleSaveItem}
        onDelete={handleDeleteItem}
      />

      <HotelEditorSheet
        open={hotelSheetOpen}
        day={currentDay}
        onClose={() => setHotelSheetOpen(false)}
        onSave={handleSaveHotel}
      />

      <TransitTimeSheet
        target={transitSheetTarget}
        days={doc.days}
        foodSpots={doc.foodSpots}
        onClose={() => setTransitSheetTarget(null)}
        onSaveLeg={handleSaveLeg}
      />

      <NearbyKonbiniSheet
        open={konbiniSheetOpen}
        initialMode="anchor"
        initialDayId={currentDay.id}
        days={doc.days}
        onClose={() => setKonbiniSheetOpen(false)}
      />

      <LuggageSheet
        open={luggageSheetOpen}
        initialDayId={currentDay.id}
        initialTab="day"
        days={doc.days}
        onClose={() => setLuggageSheetOpen(false)}
        onSelectItineraryDay={(dayId) => setSelectedDayId(dayId)}
      />
    </div>
  );
}

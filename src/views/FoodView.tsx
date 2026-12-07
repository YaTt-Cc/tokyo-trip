import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  CloudRain,
  Edit3,
  Heart,
  MapPin,
  Plus,
  Search,
  SlidersHorizontal,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { FoodEditorSheet } from '../components/FoodEditorSheet';
import { FoodImportSheet } from '../components/FoodImportSheet';
import { ScheduleFoodSheet } from '../components/ScheduleFoodSheet';
import { useTrip } from '../context/TripContext';
import type { FoodSpot, ItineraryItem } from '../types/trip';
import { buildPlaceLink } from '../utils/maps';
import { FOOD_AREAS, FOOD_CUISINES } from '../utils/takeoutCsv';

type PoolFilter = 'all' | 'pocket' | 'top' | 'rain' | 'done';

export function FoodView() {
  const {
    doc,
    activeTravelerId,
    setActiveTravelerId,
    setFoodSpots,
    setDays,
  } = useTrip();

  const [pool, setPool] = useState<PoolFilter>('all');
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [cuisineFilter, setCuisineFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'votes' | 'recent'>('votes');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const activeFilterCount =
    (areaFilter !== 'all' ? 1 : 0) +
    (cuisineFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'votes' ? 1 : 0);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSpot, setEditingSpot] = useState<FoodSpot | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [schedulingSpot, setSchedulingSpot] = useState<FoodSpot | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const travelerNameMap = useMemo(() => {
    const map = new Map<string, string>();
    doc.meta.travelers.forEach((t) => map.set(t.id, t.name));
    return map;
  }, [doc.meta.travelers]);

  const dayNumberMap = useMemo(() => {
    const map = new Map<string, number>();
    doc.days.forEach((d) => map.set(d.id, d.dayNumber));
    return map;
  }, [doc.days]);

  const counts = useMemo(() => {
    const all = doc.foodSpots.length;
    const pocket = doc.foodSpots.filter((s) => s.status === 'pocket').length;
    const top = doc.foodSpots.filter((s) => s.votes.length > 0).length;
    const rain = doc.foodSpots.filter((s) => s.isRainBackup).length;
    const done = doc.foodSpots.filter(
      (s) => s.status === 'scheduled' || s.status === 'visited'
    ).length;
    return { all, pocket, top, rain, done };
  }, [doc.foodSpots]);

  const filteredSpots = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = doc.foodSpots.filter((spot) => {
      if (pool === 'pocket' && spot.status !== 'pocket') return false;
      if (pool === 'top' && spot.votes.length === 0) return false;
      if (pool === 'rain' && !spot.isRainBackup) return false;
      if (pool === 'done' && spot.status === 'pocket') return false;
      if (areaFilter !== 'all' && spot.area !== areaFilter) return false;
      if (cuisineFilter !== 'all' && spot.cuisine !== cuisineFilter) return false;
      if (q) {
        const hay = `${spot.name} ${spot.jpName ?? ''} ${spot.area} ${spot.cuisine} ${spot.notes ?? ''} ${spot.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'votes') {
      return [...list].sort((a, b) => b.votes.length - a.votes.length);
    }
    return [...list].reverse();
  }, [doc.foodSpots, pool, areaFilter, cuisineFilter, search, sortBy]);

  const handleToggleVote = (spotId: string) => {
    setFoodSpots((prev) =>
      prev.map((s) => {
        if (s.id !== spotId) return s;
        const already = s.votes.includes(activeTravelerId);
        return {
          ...s,
          votes: already
            ? s.votes.filter((id) => id !== activeTravelerId)
            : [...s.votes, activeTravelerId],
        };
      })
    );
  };

  const handleToggleRainBackup = (spotId: string) => {
    setFoodSpots((prev) =>
      prev.map((s) => (s.id === spotId ? { ...s, isRainBackup: !s.isRainBackup } : s))
    );
  };

  const handleToggleVisited = (spot: FoodSpot) => {
    const nextStatus: FoodSpot['status'] =
      spot.status === 'visited' ? 'pocket' : 'visited';
    setFoodSpots((prev) =>
      prev.map((s) => (s.id === spot.id ? { ...s, status: nextStatus } : s))
    );
  };

  const handleSaveSpot = (saved: FoodSpot) => {
    setFoodSpots((prev) => {
      const exists = prev.some((s) => s.id === saved.id);
      return exists
        ? prev.map((s) => (s.id === saved.id ? saved : s))
        : [saved, ...prev];
    });
    showToast(`已儲存「${saved.name}」`);
  };

  const handleDeleteSpot = (id: string) => {
    setFoodSpots((prev) => prev.filter((s) => s.id !== id));
    showToast('已從口袋庫移除');
  };

  const handleImportSpots = (newSpots: FoodSpot[]) => {
    setFoodSpots((prev) => [...newSpots, ...prev]);
    showToast(`成功匯入 ${newSpots.length} 間餐廳至口袋庫`);
  };

  const handleScheduleToDay = (spot: FoodSpot, dayId: string, time: string) => {
    const newItem: ItineraryItem = {
      id: `item_food_${Date.now().toString(36)}`,
      time,
      title: spot.name,
      jpName: spot.jpName,
      area: spot.area,
      category: 'food',
      mapsUrl: spot.mapsUrl,
      mapsQuery: spot.jpName || `${spot.name} ${spot.area}`,
      notes: spot.notes,
      isRainBackup: spot.isRainBackup,
    };

    setDays((prev) =>
      prev.map((d) =>
        d.id === dayId
          ? {
              ...d,
              items: [...d.items, newItem].sort((a, b) => a.time.localeCompare(b.time)),
            }
          : d
      )
    );

    setFoodSpots((prev) =>
      prev.map((s) =>
        s.id === spot.id ? { ...s, status: 'scheduled', scheduledDayId: dayId } : s
      )
    );

    const dayNum = dayNumberMap.get(dayId);
    showToast(`已將「${spot.name}」排入 Day ${dayNum ?? ''} · ${time}`);
  };

  return (
    <div className="view-frame">
      {/* Header */}
      <div className="page-head">
        <div className="page-head-row">
          <h1 className="page-title">美食口袋庫</h1>
          <span className="page-jp">食・候補</span>
        </div>
        <div className="action-row" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => {
              setEditingSpot(null);
              setEditorOpen(true);
            }}
          >
            <Plus size={14} strokeWidth={2} />
            手動加店
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => setImportOpen(true)}
          >
            <Upload size={14} strokeWidth={1.75} />
            匯入 Takeout CSV / 連結
          </button>
        </div>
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

      {/* Quick Voter Switcher */}
      <div className="voter-bar">
        <span className="voter-bar-label">
          <Users size={13} strokeWidth={1.75} />
          目前投票身份
        </span>
        <div className="voter-switch">
          {doc.meta.travelers.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`chip ${activeTravelerId === t.id ? 'chip--active' : ''}`}
              onClick={() => setActiveTravelerId(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>

      {/* Pool Segment Tabs */}
      <div className="pool-tabs" role="tablist" aria-label="美食分類池">
        {(
          [
            { id: 'all', label: '全部', count: counts.all },
            { id: 'pocket', label: '待排口袋', count: counts.pocket },
            { id: 'top', label: '投票精選', count: counts.top },
            { id: 'rain', label: '落雨備案', count: counts.rain },
            { id: 'done', label: '已排／食過', count: counts.done },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={pool === tab.id}
            className={`pool-tab ${pool === tab.id ? 'pool-tab--active' : ''}`}
            onClick={() => setPool(tab.id)}
          >
            {tab.id === 'rain' && <CloudRain size={12} strokeWidth={1.75} />}
            <span>{tab.label}</span>
            <span className="pool-tab-count">{tab.count}</span>
          </button>
        ))}
      </div>

      {/* Search + Collapsible Multi-Dimensional Filter Controls */}
      <div className="filter-stack">
        <div className="food-toolbar-row">
          <div className="search-wrap">
            <Search size={15} strokeWidth={1.75} className="search-icon" />
            <input
              type="search"
              className="input search-input"
              placeholder="搜尋店名、地區或菜系…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <button
            type="button"
            className={`filter-toggle-btn ${
              filtersOpen || activeFilterCount > 0 ? 'filter-toggle-btn--active' : ''
            }`}
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            aria-label="展開或收合地區、菜系與排序篩選"
          >
            <SlidersHorizontal size={14} strokeWidth={1.75} />
            <span>篩選</span>
            {activeFilterCount > 0 && (
              <span className="filter-count-badge mono">{activeFilterCount}</span>
            )}
          </button>
        </div>

        {!filtersOpen && activeFilterCount > 0 && (
          <div className="active-filter-bar" aria-label="已套用篩選條件">
            {areaFilter !== 'all' && (
              <button
                type="button"
                className="active-filter-pill"
                onClick={() => setAreaFilter('all')}
              >
                <span>地區：{areaFilter}</span>
                <X size={12} strokeWidth={2} />
              </button>
            )}
            {cuisineFilter !== 'all' && (
              <button
                type="button"
                className="active-filter-pill"
                onClick={() => setCuisineFilter('all')}
              >
                <span>菜系：{cuisineFilter}</span>
                <X size={12} strokeWidth={2} />
              </button>
            )}
            {sortBy !== 'votes' && (
              <button
                type="button"
                className="active-filter-pill"
                onClick={() => setSortBy('votes')}
              >
                <span>排序：最新</span>
                <X size={12} strokeWidth={2} />
              </button>
            )}
          </div>
        )}

        {filtersOpen && (
          <div className="food-filter-drawer">
            <div className="filter-select-row">
              <select
                className="select filter-select"
                aria-label="按地區篩選"
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
              >
                <option value="all">全部地區</option>
                {FOOD_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>

              <select
                className="select filter-select"
                aria-label="按菜系篩選"
                value={cuisineFilter}
                onChange={(e) => setCuisineFilter(e.target.value)}
              >
                <option value="all">全部菜系</option>
                {FOOD_CUISINES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                className="select filter-select"
                aria-label="排序方式"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'votes' | 'recent')}
              >
                <option value="votes">按票數</option>
                <option value="recent">最新</option>
              </select>
            </div>

            <div className="food-filter-drawer-foot">
              <span className="mono">
                符合 {filteredSpots.length} / {doc.foodSpots.length} 間
              </span>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    setAreaFilter('all');
                    setCuisineFilter('all');
                    setSortBy('votes');
                  }}
                >
                  重設條件
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Food List */}
      {filteredSpots.length === 0 ? (
        <div className="empty-timeline">
          <p>呢個篩選條件暫時搵唔到餐廳。</p>
          <div className="action-row">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => {
                setPool('all');
                setAreaFilter('all');
                setCuisineFilter('all');
                setSearch('');
              }}
            >
              清除篩選
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                setEditingSpot(null);
                setEditorOpen(true);
              }}
            >
              <Plus size={14} strokeWidth={2} />
              新增餐廳
            </button>
          </div>
        </div>
      ) : (
        <div className="food-list">
          {filteredSpots.map((spot) => {
            const hasVoted = spot.votes.includes(activeTravelerId);
            const voterNames = spot.votes
              .map((id) => travelerNameMap.get(id) ?? id)
              .join('、');
            const scheduledDayNum = spot.scheduledDayId
              ? dayNumberMap.get(spot.scheduledDayId)
              : undefined;

            return (
              <article key={spot.id} className="food-row">
                <div className="food-row-top">
                  <div className="food-row-heading">
                    <h2 className="food-name">{spot.name}</h2>
                    {spot.jpName && <div className="food-jp">{spot.jpName}</div>}
                  </div>

                  <button
                    type="button"
                    className={`vote-btn ${hasVoted ? 'vote-btn--voted' : ''}`}
                    onClick={() => handleToggleVote(spot.id)}
                    aria-pressed={hasVoted}
                    title={hasVoted ? '收回呢一票' : '投呢間一票'}
                  >
                    <Heart
                      size={13}
                      strokeWidth={1.9}
                      fill={hasVoted ? 'currentColor' : 'none'}
                    />
                    <span>{spot.votes.length}</span>
                  </button>
                </div>

                <div className="food-tags">
                  <span className="tag tag--neutral">{spot.area}</span>
                  <span className="tag tag--neutral">{spot.cuisine}</span>
                  {spot.priceTier && (
                    <span className="tag tag--neutral mono">{spot.priceTier}</span>
                  )}
                  {spot.isRainBackup && (
                    <span className="tag tag--indigo">
                      <CloudRain size={11} strokeWidth={1.75} />
                      落雨備案
                    </span>
                  )}
                  {spot.status === 'scheduled' && (
                    <span className="tag tag--pine">
                      已排入 {scheduledDayNum ? `Day ${scheduledDayNum}` : '行程'}
                    </span>
                  )}
                  {spot.status === 'visited' && (
                    <span className="tag tag--ochre">已食過</span>
                  )}
                  {spot.tags.map((tag) => (
                    <span key={tag} className="tag tag--neutral">
                      #{tag}
                    </span>
                  ))}
                </div>

                {spot.notes && <p className="food-notes">{spot.notes}</p>}

                {voterNames && (
                  <div className="food-voters-line">想食：{voterNames}</div>
                )}

                <div className="food-actions">
                  <div className="food-actions-left">
                    <a
                      href={buildPlaceLink({
                        mapsUrl: spot.mapsUrl,
                        jpName: spot.jpName,
                        title: spot.name,
                        area: spot.area,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="map-chip"
                    >
                      <MapPin size={12} strokeWidth={1.75} />
                      <span>地圖</span>
                    </a>

                    <button
                      type="button"
                      className="btn btn--ink btn--sm"
                      onClick={() => setSchedulingSpot(spot)}
                    >
                      <CalendarPlus size={13} strokeWidth={1.75} />
                      排入行程
                    </button>
                  </div>

                  <div className="food-actions-right">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => handleToggleRainBackup(spot.id)}
                      title={spot.isRainBackup ? '取消落雨備案' : '標記為落雨備案'}
                      aria-label={spot.isRainBackup ? '取消落雨備案' : '標記為落雨備案'}
                      style={
                        spot.isRainBackup
                          ? {
                              borderColor: 'var(--indigo)',
                              color: 'var(--indigo)',
                              backgroundColor: 'var(--indigo-soft)',
                            }
                          : undefined
                      }
                    >
                      <CloudRain size={13} strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => handleToggleVisited(spot)}
                      title={spot.status === 'visited' ? '改回口袋候選' : '標記為已食過'}
                      aria-label="切換已食過狀態"
                      style={
                        spot.status === 'visited'
                          ? {
                              borderColor: 'var(--pine)',
                              color: 'var(--pine)',
                              backgroundColor: 'var(--pine-soft)',
                            }
                          : undefined
                      }
                    >
                      <CheckCircle2 size={13} strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => {
                        setEditingSpot(spot);
                        setEditorOpen(true);
                      }}
                      title="編輯餐廳"
                      aria-label="編輯餐廳"
                    >
                      <Edit3 size={13} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <FoodEditorSheet
        open={editorOpen}
        initialSpot={editingSpot}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveSpot}
        onDelete={handleDeleteSpot}
      />

      <FoodImportSheet
        open={importOpen}
        existingSpots={doc.foodSpots}
        onClose={() => setImportOpen(false)}
        onImport={handleImportSpots}
      />

      <ScheduleFoodSheet
        spot={schedulingSpot}
        days={doc.days}
        onClose={() => setSchedulingSpot(null)}
        onConfirm={handleScheduleToDay}
      />
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  Briefcase,
  CarTaxiFront,
  Check,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  LocateFixed,
  MapPin,
  Maximize2,
  MessageSquareText,
  Phone,
  Plane,
  Plus,
  ShieldAlert,
  Store,
  X,
} from 'lucide-react';
import { LuggageSheet } from '../components/LuggageSheet';
import { NearbyKonbiniSheet } from '../components/NearbyKonbiniSheet';
import {
  ToolkitEditorSheet,
  type ToolkitEditorTarget,
} from '../components/ToolkitEditorSheet';
import { useTrip } from '../context/TripContext';
import type { FlightInfo, PhraseCard, TaxiCard } from '../types/trip';
import { getEffectiveLuggageData } from '../utils/luggage';
import { buildPlaceLink } from '../utils/maps';

type ToolkitSection = 'overview' | 'taxi' | 'phrases';

type FullscreenPayload =
  | { kind: 'taxi'; card: TaxiCard }
  | { kind: 'phrase'; card: PhraseCard }
  | null;

const PHRASE_CATEGORY_META: Record<PhraseCard['category'], string> = {
  dining: '餐廳點餐',
  transit: '交通問路',
  shopping: '購物免稅',
  hotel: '酒店溫泉',
  emergency: '緊急求助',
};

export function ToolkitView() {
  const { doc, setToolkit } = useTrip();

  const [section, setSection] = useState<ToolkitSection>('overview');
  const [phraseFilter, setPhraseFilter] = useState<'all' | PhraseCard['category']>('all');
  const [fullscreen, setFullscreen] = useState<FullscreenPayload>(null);
  const [editorTarget, setEditorTarget] = useState<ToolkitEditorTarget>(null);
  const [konbiniSheetOpen, setKonbiniSheetOpen] = useState(false);
  const [luggageSheetOpen, setLuggageSheetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const storedLockersCount = getEffectiveLuggageData(doc.luggage).activeLockers.filter(
    (l) => l.status === 'stored'
  ).length;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  // Allow ESC to dismiss fullscreen card cleanly on desktop
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const stays = useMemo(
    () => doc.days.filter((d) => d.dayNumber < 7 && d.hotelName),
    [doc.days]
  );

  const visiblePhrases = useMemo(() => {
    if (phraseFilter === 'all') return doc.toolkit.phraseCards;
    return doc.toolkit.phraseCards.filter((p) => p.category === phraseFilter);
  }, [doc.toolkit.phraseCards, phraseFilter]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`已複製${label}`);
    } catch {
      showToast('瀏覽器未允許自動複製，可直接長按文字複製');
    }
  };

  // === CRUD Handlers ===
  const handleSaveFlight = (flight: FlightInfo) => {
    setToolkit((prev) => {
      const exists = prev.flights.some((f) => f.id === flight.id);
      return {
        ...prev,
        flights: exists
          ? prev.flights.map((f) => (f.id === flight.id ? flight : f))
          : [...prev.flights, flight],
      };
    });
    showToast('已儲存航班資料');
  };

  const handleDeleteFlight = (id: string) => {
    setToolkit((prev) => ({
      ...prev,
      flights: prev.flights.filter((f) => f.id !== id),
    }));
    showToast('已刪除航班');
  };

  const handleSaveTaxi = (card: TaxiCard) => {
    setToolkit((prev) => {
      const exists = prev.taxiCards.some((t) => t.id === card.id);
      return {
        ...prev,
        taxiCards: exists
          ? prev.taxiCards.map((t) => (t.id === card.id ? card : t))
          : [...prev.taxiCards, card],
      };
    });
    showToast('已儲存的士地址卡');
  };

  const handleDeleteTaxi = (id: string) => {
    setToolkit((prev) => ({
      ...prev,
      taxiCards: prev.taxiCards.filter((t) => t.id !== id),
    }));
    showToast('已刪除的士地址卡');
  };

  const handleSavePhrase = (card: PhraseCard) => {
    setToolkit((prev) => {
      const exists = prev.phraseCards.some((p) => p.id === card.id);
      return {
        ...prev,
        phraseCards: exists
          ? prev.phraseCards.map((p) => (p.id === card.id ? card : p))
          : [card, ...prev.phraseCards],
      };
    });
    showToast('已儲存日文指差卡');
  };

  const handleDeletePhrase = (id: string) => {
    setToolkit((prev) => ({
      ...prev,
      phraseCards: prev.phraseCards.filter((p) => p.id !== id),
    }));
    showToast('已刪除日文指差卡');
  };

  return (
    <div className="stack-md">
      {/* Editorial Header */}
      <div className="page-head">
        <div className="page-head-row">
          <h1 className="page-title">百寶袋</h1>
          <span className="page-jp">案内・指差</span>
        </div>
        <p className="page-lead">
          集中航班、6 晚住宿地址、一按全螢幕日文的士卡與店員指差卡，離線都即開即用。
        </p>
      </div>

      {/* Toast */}
      {toast && (
        <div className="notice-strip notice-strip--pine" role="status" aria-live="polite">
          <Check size={15} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{toast}</span>
        </div>
      )}

      {/* 3-Tab Switcher */}
      <div className="toolkit-tabs" role="tablist" aria-label="百寶袋功能切換">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'overview'}
          className={`toolkit-tab-btn ${section === 'overview' ? 'toolkit-tab-btn--active' : ''}`}
          onClick={() => setSection('overview')}
        >
          <Plane size={14} strokeWidth={1.75} />
          航班・住宿
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'taxi'}
          className={`toolkit-tab-btn ${section === 'taxi' ? 'toolkit-tab-btn--active' : ''}`}
          onClick={() => setSection('taxi')}
        >
          <CarTaxiFront size={14} strokeWidth={1.75} />
          的士卡（{doc.toolkit.taxiCards.length}）
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'phrases'}
          className={`toolkit-tab-btn ${section === 'phrases' ? 'toolkit-tab-btn--active' : ''}`}
          onClick={() => setSection('phrases')}
        >
          <MessageSquareText size={14} strokeWidth={1.75} />
          指差卡（{doc.toolkit.phraseCards.length}）
        </button>
      </div>

      {/* =================================================================
          SECTION 1: FLIGHTS, 6-NIGHT STAYS & ESSENTIAL JAPAN LINKS
         ================================================================= */}
      {section === 'overview' && (
        <div className="stack-md">
          {/* Flights */}
          <section className="stack-sm">
            <div className="section-head">
              <h2 className="section-title">航班一覽</h2>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setEditorTarget({ kind: 'flight', item: null })}
              >
                <Plus size={13} strokeWidth={2} />
                加航班
              </button>
            </div>

            {doc.toolkit.flights.map((fl) => (
              <article key={fl.id} className="flight-card">
                <div className="flight-card-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className={`tag ${fl.direction === 'outbound' ? 'tag--indigo' : 'tag--accent'}`}>
                      {fl.direction === 'outbound' ? '去程' : '回程'}
                    </span>
                    <span className="mono" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                      {fl.date}
                    </span>
                    {fl.flightNo && (
                      <span className="tag tag--neutral mono">{fl.flightNo}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    title="編輯航班"
                    aria-label="編輯航班"
                    onClick={() => setEditorTarget({ kind: 'flight', item: fl })}
                  >
                    <Edit3 size={13} strokeWidth={1.75} />
                  </button>
                </div>

                <div className="flight-route">
                  <div>
                    <div className="flight-airport">{fl.departAirport}</div>
                    <div className="flight-time">{fl.departTime}</div>
                  </div>
                  <div className="flight-arrow">
                    <ArrowRight size={16} strokeWidth={1.75} />
                    {fl.terminal && <span>{fl.terminal}</span>}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="flight-airport">{fl.arriveAirport}</div>
                    <div className="flight-time">{fl.arriveTime}</div>
                  </div>
                </div>

                {fl.notes && <p className="flight-note">{fl.notes}</p>}
              </article>
            ))}
          </section>

          {/* 6-Night Hotel Summary */}
          <section className="stack-sm">
            <div className="section-head">
              <h2 className="section-title">6 晚住宿總覽</h2>
              <span className="section-meta">{stays.length} NIGHTS</span>
            </div>

            <ul className="ruled-list">
              {stays.map((day) => {
                const mapsHref = buildPlaceLink({
                  title: day.hotelName ?? day.region,
                  mapsUrl: day.hotelMapsUrl,
                  mapsQuery: day.hotelAddressJp || day.hotelName,
                });
                return (
                  <li key={day.id} className="ruled-row">
                    <div className="ruled-row-main">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="tag tag--neutral mono">
                          Day {day.dayNumber} · {day.date.slice(5)}
                        </span>
                        <span className="tag tag--indigo">{day.region}</span>
                      </div>
                      <div className="ruled-row-title" style={{ marginTop: 4 }}>
                        <BedDouble
                          size={14}
                          strokeWidth={1.75}
                          style={{ display: 'inline', marginRight: 5, verticalAlign: '-2px' }}
                        />
                        {day.hotelName}
                      </div>
                      {day.hotelAddressJp && (
                        <div className="ruled-row-desc">{day.hotelAddressJp}</div>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn--outline btn--sm"
                      >
                        <MapPin size={12} strokeWidth={1.75} />
                        地圖
                      </a>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setSection('taxi')}
                      >
                        的士卡
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Practical Japan Links & Emergency */}
          <section className="stack-sm">
            <div className="section-head">
              <h2 className="section-title">實用捷徑與緊急聯絡</h2>
              <span className="section-meta">ESSENTIALS</span>
            </div>

            <button
              type="button"
              className="utility-link-row konbini-utility-btn"
              onClick={() => setKonbiniSheetOpen(true)}
            >
              <div>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: 'var(--text-sm)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Store size={15} strokeWidth={1.75} style={{ color: 'var(--accent-ink)', flexShrink: 0 }} />
                  自動搜尋附近便利店（7-Eleven / Lawson / FamilyMart）
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)', marginTop: 2 }}>
                  一鍵直開 Google Maps 查我而家位置或 6 晚酒店附近（100% 齊全＋即時營業時間）
                </div>
              </div>
              <LocateFixed size={16} strokeWidth={1.75} style={{ color: 'var(--indigo)', flexShrink: 0 }} />
            </button>

            <button
              type="button"
              className="utility-link-row konbini-utility-btn"
              onClick={() => setLuggageSheetOpen(true)}
            >
              <div>
                <div
                  style={{
                    fontWeight: 600,
                    fontSize: 'var(--text-sm)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  <Briefcase size={15} strokeWidth={1.75} style={{ color: 'var(--indigo)', flexShrink: 0 }} />
                  <span>7 日行李路線與儲物櫃備忘</span>
                  {storedLockersCount > 0 && (
                    <span className="tag tag--accent">寄存中 {storedLockersCount}</span>
                  )}
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)', marginTop: 2 }}>
                  一目了然每日擺酒店／東京站＆輕井澤 Locker、記低櫃號與 Suica（雙人同步）
                </div>
              </div>
              <ChevronRight size={16} strokeWidth={1.75} style={{ color: 'var(--indigo)', flexShrink: 0 }} />
            </button>

            <a
              href="https://www.vjw.digital.go.jp/"
              target="_blank"
              rel="noopener noreferrer"
              className="utility-link-row"
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  Visit Japan Web（入境＆海關 QR Code）
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  預先截圖 QR Code，落機無網都即刻出示到
                </div>
              </div>
              <ExternalLink size={15} strokeWidth={1.75} style={{ color: 'var(--indigo)', flexShrink: 0 }} />
            </a>

            <a
              href="https://traininfo.jreast.co.jp/train_info/e/kanto.aspx"
              target="_blank"
              rel="noopener noreferrer"
              className="utility-link-row"
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>
                  JR 東日本列車運行狀況（新幹線・特急）
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  冬季去輕井澤、長野、草津前實時查大雪／延誤
                </div>
              </div>
              <ExternalLink size={15} strokeWidth={1.75} style={{ color: 'var(--indigo)', flexShrink: 0 }} />
            </a>

            <div className="notice-strip notice-strip--ochre">
              <ShieldAlert size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>日本緊急電話：</strong>報警 <span className="mono">110</span> · 救護車／火警{' '}
                <span className="mono">119</span> · 訪日外國人 24 小時熱線（中文）：
                <span className="mono">050-3816-2787</span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =================================================================
          SECTION 2: TAXI ADDRESS CARDS (WITH FULLSCREEN MODE)
         ================================================================= */}
      {section === 'taxi' && (
        <section className="stack-sm">
          <div className="section-head">
            <h2 className="section-title">酒店日文的士地址卡</h2>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => setEditorTarget({ kind: 'taxi', item: null })}
            >
              <Plus size={13} strokeWidth={2} />
              新增地址卡
            </button>
          </div>

          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.5 }}>
            上車撳「全螢幕給司機睇」即刻放大高對比日文酒店名、完整地址同電話號碼（日本司機用電話號碼入 GPS 最快）。
          </p>

          <div className="stack-sm">
            {doc.toolkit.taxiCards.map((card) => (
              <article key={card.id} className="taxi-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="tag tag--accent">{card.label}</span>
                  <button
                    type="button"
                    className="icon-btn"
                    title="編輯地址卡"
                    aria-label="編輯地址卡"
                    onClick={() => setEditorTarget({ kind: 'taxi', item: card })}
                  >
                    <Edit3 size={13} strokeWidth={1.75} />
                  </button>
                </div>

                <div className="taxi-card-jp">{card.nameJp}</div>
                <div className="taxi-card-addr">{card.addressJp}</div>
                {card.phone && (
                  <div className="taxi-card-sub mono">
                    <Phone size={11} strokeWidth={1.75} style={{ display: 'inline', marginRight: 4 }} />
                    TEL: {card.phone}
                  </div>
                )}
                {card.noteJp && <div className="taxi-card-sub">{card.noteJp}</div>}

                <div className="action-row" style={{ marginTop: 'var(--space-3)' }}>
                  <button
                    type="button"
                    className="btn btn--ink btn--sm"
                    onClick={() => setFullscreen({ kind: 'taxi', card })}
                  >
                    <Maximize2 size={13} strokeWidth={1.75} />
                    全螢幕給司機睇
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => copyText(`${card.nameJp}\n${card.addressJp}`, '日文地址')}
                  >
                    <Copy size={13} strokeWidth={1.75} />
                    複製地址
                  </button>
                  <a
                    href={buildPlaceLink({
                      title: card.nameJp,
                      mapsQuery: `${card.nameJp} ${card.addressJp}`,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--ghost btn--sm"
                  >
                    <MapPin size={13} strokeWidth={1.75} />
                    地圖
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* =================================================================
          SECTION 3: JAPANESE POINT-AND-SPEAK PHRASE CARDS
         ================================================================= */}
      {section === 'phrases' && (
        <section className="stack-sm">
          <div className="section-head">
            <h2 className="section-title">日文指差溝通卡</h2>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => setEditorTarget({ kind: 'phrase', item: null })}
            >
              <Plus size={13} strokeWidth={2} />
              新增指差卡
            </button>
          </div>

          <div className="chip-row">
            <button
              type="button"
              className={`chip ${phraseFilter === 'all' ? 'chip--active' : ''}`}
              onClick={() => setPhraseFilter('all')}
            >
              全部（{doc.toolkit.phraseCards.length}）
            </button>
            {(Object.keys(PHRASE_CATEGORY_META) as PhraseCard['category'][]).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip ${phraseFilter === cat ? 'chip--active' : ''}`}
                onClick={() => setPhraseFilter(cat)}
              >
                {PHRASE_CATEGORY_META[cat]}
              </button>
            ))}
          </div>

          <div className="stack-sm">
            {visiblePhrases.map((card) => (
              <article key={card.id} className="phrase-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="tag tag--indigo">{PHRASE_CATEGORY_META[card.category]}</span>
                  <div style={{ display: 'inline-flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn--ink btn--sm"
                      onClick={() => setFullscreen({ kind: 'phrase', card })}
                    >
                      <Maximize2 size={12} strokeWidth={1.75} />
                      放大展示
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="編輯指差卡"
                      aria-label="編輯指差卡"
                      onClick={() => setEditorTarget({ kind: 'phrase', item: card })}
                    >
                      <Edit3 size={13} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                <div className="phrase-card-zh">{card.zhLabel}</div>
                <div className="phrase-card-jp">{card.jpText}</div>
                {card.romaji && <div className="phrase-card-romaji">{card.romaji}</div>}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* =================================================================
          FULLSCREEN HIGH-CONTRAST OVERLAY (TAXI & PHRASE CARDS)
         ================================================================= */}
      {fullscreen && (
        <div
          className="fullscreen-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="全螢幕大字卡展示"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFullscreen(null);
          }}
        >
          <div className="fullscreen-top">
            <span className="fullscreen-badge">
              {fullscreen.kind === 'taxi'
                ? `TAXI CARD · ${fullscreen.card.label}`
                : `POINTING CARD · ${PHRASE_CATEGORY_META[fullscreen.card.category]}`}
            </span>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => setFullscreen(null)}
            >
              <X size={15} strokeWidth={2} />
              關閉
            </button>
          </div>

          <div className="fullscreen-card-body">
            {fullscreen.kind === 'taxi' ? (
              <>
                <div className="fullscreen-polite">
                  運転手さんへ：こちらまでお願いします。
                </div>
                <div className="fullscreen-jp-main">{fullscreen.card.nameJp}</div>
                <div className="fullscreen-addr">{fullscreen.card.addressJp}</div>
                {fullscreen.card.phone && (
                  <div className="fullscreen-meta mono">
                    TEL: <strong>{fullscreen.card.phone}</strong>
                  </div>
                )}
                {fullscreen.card.noteJp && (
                  <div className="fullscreen-meta">{fullscreen.card.noteJp}</div>
                )}
                <div className="fullscreen-zh-ref">{fullscreen.card.label}</div>
              </>
            ) : (
              <>
                <div className="fullscreen-polite">すみません、お願いします。</div>
                <div className="fullscreen-jp-main">{fullscreen.card.jpText}</div>
                {fullscreen.card.romaji && (
                  <div className="fullscreen-meta mono">{fullscreen.card.romaji}</div>
                )}
                <div className="fullscreen-zh-ref">中文意思：{fullscreen.card.zhLabel}</div>
              </>
            )}
          </div>

          <div className="fullscreen-footer">
            <button
              type="button"
              className="btn btn--outline"
              style={{ flex: 1 }}
              onClick={() =>
                copyText(
                  fullscreen.kind === 'taxi'
                    ? `${fullscreen.card.nameJp}\n${fullscreen.card.addressJp}`
                    : fullscreen.card.jpText,
                  fullscreen.kind === 'taxi' ? '日文地址' : '日文句子'
                )
              }
            >
              <Copy size={15} strokeWidth={1.75} />
              複製日文
            </button>
            <button
              type="button"
              className="btn btn--primary"
              style={{ flex: 1 }}
              onClick={() => setFullscreen(null)}
            >
              完成關閉
            </button>
          </div>
        </div>
      )}

      {/* Editor Sheet */}
      <ToolkitEditorSheet
        target={editorTarget}
        onClose={() => setEditorTarget(null)}
        onSaveFlight={handleSaveFlight}
        onDeleteFlight={handleDeleteFlight}
        onSaveTaxi={handleSaveTaxi}
        onDeleteTaxi={handleDeleteTaxi}
        onSavePhrase={handleSavePhrase}
        onDeletePhrase={handleDeletePhrase}
      />

      <NearbyKonbiniSheet
        open={konbiniSheetOpen}
        initialMode="gps"
        days={doc.days}
        onClose={() => setKonbiniSheetOpen(false)}
      />

      <LuggageSheet
        open={luggageSheetOpen}
        initialDayId={doc.days[0]?.id ?? 'day-1'}
        initialTab="overview"
        days={doc.days}
        onClose={() => setLuggageSheetOpen(false)}
      />
    </div>
  );
}

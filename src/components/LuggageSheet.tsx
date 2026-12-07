import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  KeyRound,
  Lightbulb,
  ListChecks,
  MapPin,
  Plus,
  X,
} from 'lucide-react';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';
import { useTrip } from '../context/TripContext';
import { useEscapeClose } from '../hooks/useEscapeClose';
import type {
  ActiveLockerMemo,
  DayLuggagePlan,
  DayPlan,
  LuggageActionMode,
} from '../types/trip';
import {
  buildLockerGoogleMapsUrl,
  ECBO_CLOAK_URL,
  getEffectiveLuggageData,
  LOCKER_STATION_PRESETS,
  LUGGAGE_MODE_META,
  TOKYO_EXIT_PRESETS,
} from '../utils/luggage';

export type LuggageSheetTab = 'day' | 'overview';

interface LuggageSheetProps {
  open: boolean;
  initialDayId: string;
  initialTab?: LuggageSheetTab;
  days: DayPlan[];
  onClose: () => void;
  onSelectItineraryDay?: (dayId: string) => void;
}

const MODE_OPTIONS: LuggageActionMode[] = [
  'hotel-drop',
  'locker-overnight',
  'locker-day',
  'carry',
  'airport',
];

export function LuggageSheet({
  open,
  initialDayId,
  initialTab = 'day',
  days,
  onClose,
  onSelectItineraryDay,
}: LuggageSheetProps) {
  useEscapeClose(open, onClose);

  const { doc, setLuggage } = useTrip();
  const luggage = useMemo(() => getEffectiveLuggageData(doc.luggage), [doc.luggage]);

  const [tab, setTab] = useState<LuggageSheetTab>(initialTab);
  const [focusedDayId, setFocusedDayId] = useState<string>(initialDayId);
  const [lockerFormOpen, setLockerFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(false);
  const [newStepText, setNewStepText] = useState('');

  // Inline day plan editor state
  const [draftMode, setDraftMode] = useState<LuggageActionMode>('hotel-drop');
  const [draftHeadline, setDraftHeadline] = useState('');
  const [draftBagType, setDraftBagType] = useState('');
  const [draftStation, setDraftStation] = useState('');

  // Quick coin-locker memo form state
  const [lockerStation, setLockerStation] = useState('東京站');
  const [exitArea, setExitArea] = useState('');
  const [lockerNumber, setLockerNumber] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [dailyFeeRaw, setDailyFeeRaw] = useState('800');
  const [pickupDayId, setPickupDayId] = useState('day-3');
  const [lockerNotes, setLockerNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setFocusedDayId(initialDayId);
    setLockerFormOpen(false);
    setEditingPlan(false);
    setNewStepText('');
  }, [open, initialDayId, initialTab]);

  const focusedDay = useMemo(
    () => days.find((d) => d.id === focusedDayId) ?? days[0],
    [days, focusedDayId]
  );

  const dayPlan: DayLuggagePlan | null = useMemo(() => {
    if (!focusedDay) return null;
    return (
      luggage.dayPlans[focusedDay.id] ?? {
        dayId: focusedDay.id,
        mode: 'hotel-drop',
        headline: '按當日酒店或車站情況擺放行李',
        bagType: '大喼跟身',
        steps: [],
      }
    );
  }, [focusedDay, luggage.dayPlans]);

  // Pre-fill smart defaults when opening the locker memo form
  const openLockerFormWithDefaults = () => {
    const defaultStation =
      dayPlan?.lockerStation === '軽井沢駅'
        ? '輕井澤站'
        : dayPlan?.lockerStation === '長野駅'
        ? '長野站'
        : '東京站';
    const dayIdx = days.findIndex((d) => d.id === focusedDay?.id);
    const defaultPickup =
      dayPlan?.mode === 'locker-overnight' && dayIdx >= 0 && days[dayIdx + 1]
        ? days[dayIdx + 1].id
        : focusedDay?.id ?? 'day-3';

    setLockerStation(defaultStation);
    setExitArea('');
    setLockerNumber('');
    setPaymentNote(doc.meta.travelers[0] ? `${doc.meta.travelers[0].name}張 Suica` : 'Suica 拍卡');
    setDailyFeeRaw('800');
    setPickupDayId(defaultPickup);
    setLockerNotes('');
    setLockerFormOpen(true);
  };

  const openDayPlanEditor = () => {
    if (!dayPlan) return;
    setDraftMode(dayPlan.mode);
    setDraftHeadline(dayPlan.headline);
    setDraftBagType(dayPlan.bagType);
    setDraftStation(dayPlan.lockerStation ?? '');
    setEditingPlan(true);
  };

  const handleSaveDayPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dayPlan || !draftHeadline.trim()) return;
    setLuggage((prev) => ({
      ...prev,
      dayPlans: {
        ...prev.dayPlans,
        [dayPlan.dayId]: {
          ...dayPlan,
          mode: draftMode,
          headline: draftHeadline.trim(),
          bagType: draftBagType.trim() || LUGGAGE_MODE_META[draftMode].label,
          lockerStation: draftStation.trim() || undefined,
        },
      },
    }));
    setEditingPlan(false);
  };

  const handleToggleStep = (stepId: string) => {
    if (!dayPlan) return;
    setLuggage((prev) => {
      const current = prev.dayPlans[dayPlan.dayId] ?? dayPlan;
      return {
        ...prev,
        dayPlans: {
          ...prev.dayPlans,
          [dayPlan.dayId]: {
            ...current,
            steps: current.steps.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s)),
          },
        },
      };
    });
  };

  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStepText.trim();
    if (!dayPlan || !trimmed) return;
    setLuggage((prev) => {
      const current = prev.dayPlans[dayPlan.dayId] ?? dayPlan;
      return {
        ...prev,
        dayPlans: {
          ...prev.dayPlans,
          [dayPlan.dayId]: {
            ...current,
            steps: [
              ...current.steps,
              { id: `lug_step_${Date.now().toString(36)}`, text: trimmed, done: false },
            ],
          },
        },
      };
    });
    setNewStepText('');
  };

  const handleSaveLocker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockerStation.trim() || (!exitArea.trim() && !lockerNumber.trim())) return;
    const feeNum = Number.parseInt(dailyFeeRaw.replace(/[^\d]/g, ''), 10);
    const memo: ActiveLockerMemo = {
      id: `locker_${Date.now().toString(36)}`,
      station: lockerStation.trim(),
      exitArea: exitArea.trim() || '車站主出口',
      lockerNumber: lockerNumber.trim() || '未填櫃號',
      paymentNote: paymentNote.trim() || '投幣／IC 卡',
      dailyFeeJpy: Number.isFinite(feeNum) && feeNum > 0 ? feeNum : undefined,
      storedAt: new Date().toISOString(),
      pickupDayId: pickupDayId || undefined,
      status: 'stored',
      notes: lockerNotes.trim() || undefined,
    };

    setLuggage((prev) => ({
      ...prev,
      activeLockers: [memo, ...prev.activeLockers],
    }));
    setLockerFormOpen(false);
  };

  const handleMarkPickedUp = (lockerId: string) => {
    setLuggage((prev) => ({
      ...prev,
      activeLockers: prev.activeLockers.map((l) =>
        l.id === lockerId ? { ...l, status: 'picked_up' } : l
      ),
    }));
  };

  const handleDeleteLocker = (lockerId: string) => {
    setLuggage((prev) => ({
      ...prev,
      activeLockers: prev.activeLockers.filter((l) => l.id !== lockerId),
    }));
  };

  if (!open || !focusedDay || !dayPlan) return null;

  const storedLockers = luggage.activeLockers.filter((l) => l.status === 'stored');
  const archivedLockers = luggage.activeLockers.filter((l) => l.status === 'picked_up');
  const modeMeta = LUGGAGE_MODE_META[dayPlan.mode];
  const paymentPresets = [
    ...doc.meta.travelers.map((t) => `${t.name}張 Suica`),
    '現金／硬幣',
    '密碼紙／收據',
  ];

  const getDayShortLabel = (dayId?: string) => {
    const d = days.find((item) => item.id === dayId);
    return d ? `Day ${d.dayNumber}（${d.date.slice(5)}）` : '';
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="luggage-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="luggage-sheet-title" style={{ fontSize: 'var(--text-xl)' }}>
            行李指引與儲物櫃備忘
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="stack-sm">
          {/* 2-Tab Switcher */}
          <div className="luggage-tab-bar" role="tablist" aria-label="切換當日指引或 7 日總覽">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'day'}
              className={`mode-switch-btn ${tab === 'day' ? 'mode-switch-btn--active' : ''}`}
              onClick={() => setTab('day')}
            >
              <Briefcase size={14} strokeWidth={1.75} />
              Day {focusedDay.dayNumber} 指引
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'overview'}
              className={`mode-switch-btn ${tab === 'overview' ? 'mode-switch-btn--active' : ''}`}
              onClick={() => setTab('overview')}
            >
              <ListChecks size={14} strokeWidth={1.75} />
              7 日行李總覽
            </button>
          </div>

          {/* ===============================================================
              TAB 1: SELECTED DAY GUIDE + LIVE COIN-LOCKER MEMOS
             =============================================================== */}
          {tab === 'day' ? (
            <div className="stack-sm">
              {/* Cross-Day Active Stored Lockers Alert */}
              {storedLockers.length > 0 && (
                <section className="stack-xs" aria-label="目前寄存中儲物櫃">
                  {storedLockers.map((memo) => (
                    <article key={memo.id} className="locker-active-card">
                      <div className="locker-active-top">
                        <div className="locker-active-badges">
                          <span className="tag tag--accent">寄存中・待領取</span>
                          {memo.pickupDayId && (
                            <span className="tag tag--indigo mono">
                              預計 {getDayShortLabel(memo.pickupDayId)} 攞返
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="locker-active-main">
                        <KeyRound size={16} strokeWidth={1.85} style={{ color: 'var(--accent-ink)', flexShrink: 0, marginTop: 2 }} />
                        <div>
                          <div className="locker-active-title">
                            {memo.station} · {memo.exitArea}
                          </div>
                          <div className="locker-active-meta mono">
                            櫃號：{memo.lockerNumber} · {memo.paymentNote}
                            {memo.dailyFeeJpy ? ` · ¥${memo.dailyFeeJpy}/日` : ''}
                          </div>
                          {memo.notes && <div className="locker-active-note">{memo.notes}</div>}
                        </div>
                      </div>

                      <div className="locker-active-actions">
                        <button
                          type="button"
                          className="btn btn--ink btn--sm"
                          onClick={() => handleMarkPickedUp(memo.id)}
                        >
                          <CheckCircle2 size={13} strokeWidth={1.85} />
                          已攞返大喼
                        </button>
                        <a
                          href={buildLockerGoogleMapsUrl(`${memo.station} ${memo.exitArea}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="map-chip"
                        >
                          <MapPin size={12} strokeWidth={1.75} />
                          <span>開地圖</span>
                          <ExternalLink size={11} strokeWidth={1.75} />
                        </a>
                        <ConfirmDeleteButton
                          resetKey={memo.id}
                          label="刪除"
                          confirmLabel="再按確認刪除"
                          onConfirm={() => handleDeleteLocker(memo.id)}
                        />
                      </div>
                    </article>
                  ))}
                </section>
              )}

              {/* Day Strategy Card */}
              <section className="luggage-plan-card">
                <div className="luggage-plan-head">
                  <div className="luggage-plan-badges">
                    <span className="tag tag--neutral mono">
                      Day {focusedDay.dayNumber} · {focusedDay.date.slice(5)}
                    </span>
                    <span className={`tag ${modeMeta.tagClass}`}>{modeMeta.shortLabel}</span>
                    <span className="tag tag--indigo">{dayPlan.bagType}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => (editingPlan ? setEditingPlan(false) : openDayPlanEditor())}
                  >
                    <Edit3 size={13} strokeWidth={1.75} />
                    {editingPlan ? '取消' : '修改'}
                  </button>
                </div>

                {editingPlan ? (
                  <form className="stack-xs" onSubmit={handleSaveDayPlan}>
                    <div className="field-group">
                      <label className="field-label" htmlFor="lug-mode">
                        處理方式
                      </label>
                      <select
                        id="lug-mode"
                        className="select"
                        value={draftMode}
                        onChange={(e) => setDraftMode(e.target.value as LuggageActionMode)}
                      >
                        {MODE_OPTIONS.map((m) => (
                          <option key={m} value={m}>
                            {LUGGAGE_MODE_META[m].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor="lug-headline">
                        當日一句話安排
                      </label>
                      <input
                        id="lug-headline"
                        type="text"
                        className="input"
                        value={draftHeadline}
                        onChange={(e) => setDraftHeadline(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-grid-2">
                      <div className="field-group">
                        <label className="field-label" htmlFor="lug-bag">
                          隨身袋類型
                        </label>
                        <input
                          id="lug-bag"
                          type="text"
                          className="input"
                          value={draftBagType}
                          onChange={(e) => setDraftBagType(e.target.value)}
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label" htmlFor="lug-station">
                          儲物櫃車站（選填）
                        </label>
                        <input
                          id="lug-station"
                          type="text"
                          className="input"
                          placeholder="例如：東京駅"
                          value={draftStation}
                          onChange={(e) => setDraftStation(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="action-row">
                      <button type="submit" className="btn btn--primary btn--sm">
                        <Check size={14} strokeWidth={2} />
                        儲存當日安排
                      </button>
                    </div>
                  </form>
                ) : (
                  <h3 className="luggage-plan-headline">{dayPlan.headline}</h3>
                )}

                {/* Checkable Steps */}
                <div className="luggage-steps-list">
                  {dayPlan.steps.map((step) => (
                    <div
                      key={step.id}
                      className={`luggage-step-row ${step.done ? 'luggage-step-row--done' : ''}`}
                    >
                      <button
                        type="button"
                        className={`shop-check-btn ${step.done ? 'shop-check-btn--checked' : ''}`}
                        onClick={() => handleToggleStep(step.id)}
                        aria-pressed={step.done}
                        aria-label={step.done ? '取消完成' : '標記完成'}
                      >
                        {step.done && <Check size={15} strokeWidth={2.5} />}
                      </button>
                      <span className="luggage-step-text">{step.text}</span>
                    </div>
                  ))}
                </div>

                {/* Quick Add Step */}
                <form className="luggage-add-step-form" onSubmit={handleAddStep}>
                  <input
                    type="text"
                    className="input luggage-step-input"
                    placeholder="加一條當日行李備忘…"
                    value={newStepText}
                    onChange={(e) => setNewStepText(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="btn btn--outline btn--sm"
                    disabled={!newStepText.trim()}
                  >
                    <Plus size={13} strokeWidth={2} />
                    加入
                  </button>
                </form>
              </section>

              {/* Station Practical Tips + 1-Tap Google Maps & ecbo cloak */}
              {(dayPlan.lockerTips || dayPlan.lockerStation) && (
                <section className="luggage-tips-box">
                  {dayPlan.lockerTips && (
                    <div className="luggage-tips-text">
                      <Lightbulb size={15} strokeWidth={1.8} style={{ color: 'var(--ochre-ink)', flexShrink: 0, marginTop: 2 }} />
                      <span>{dayPlan.lockerTips}</span>
                    </div>
                  )}

                  {dayPlan.lockerStation && (
                    <div className="luggage-links-row">
                      <a
                        href={buildLockerGoogleMapsUrl(dayPlan.lockerStation)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn--ink btn--sm"
                      >
                        <MapPin size={13} strokeWidth={1.75} />
                        Google Maps 搜{dayPlan.lockerStation}儲物櫃
                        <ExternalLink size={12} strokeWidth={1.75} />
                      </a>
                      <a
                        href={ECBO_CLOAK_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn--outline btn--sm"
                      >
                        <span>滿櫃備案：ecbo cloak</span>
                        <ExternalLink size={12} strokeWidth={1.75} />
                      </a>
                    </div>
                  )}
                </section>
              )}

              {/* Quick Coin-Locker Recorder */}
              {!lockerFormOpen ? (
                <button
                  type="button"
                  className="btn btn--primary"
                  style={{ width: '100%' }}
                  onClick={openLockerFormWithDefaults}
                >
                  <KeyRound size={15} strokeWidth={1.85} />
                  記低已寄存儲物櫃（出口・櫃號・Suica）
                </button>
              ) : (
                <form className="luggage-locker-form stack-sm" onSubmit={handleSaveLocker}>
                  <div className="luggage-plan-head">
                    <strong style={{ fontSize: 'var(--text-sm)' }}>記錄新儲物櫃（即時同步旅伴）</strong>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => setLockerFormOpen(false)}
                    >
                      收起
                    </button>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="lk-station">
                      車站／地點
                    </label>
                    <div className="chip-row" style={{ marginBottom: 6 }}>
                      {LOCKER_STATION_PRESETS.map((st) => (
                        <button
                          key={st.label}
                          type="button"
                          className={`chip ${lockerStation === st.label ? 'chip--active' : ''}`}
                          onClick={() => setLockerStation(st.label)}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                    <input
                      id="lk-station"
                      type="text"
                      className="input"
                      placeholder="例如：東京站、輕井澤站"
                      value={lockerStation}
                      onChange={(e) => setLockerStation(e.target.value)}
                      required
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="lk-exit">
                      出口／樓層位置（防行錯路！）
                    </label>
                    <div className="chip-row" style={{ marginBottom: 6 }}>
                      {TOKYO_EXIT_PRESETS.map((ex) => (
                        <button
                          key={ex}
                          type="button"
                          className={`chip ${exitArea === ex ? 'chip--active' : ''}`}
                          onClick={() => setExitArea(ex)}
                        >
                          {ex}
                        </button>
                      ))}
                    </div>
                    <input
                      id="lk-exit"
                      type="text"
                      className="input"
                      placeholder="例如：八重洲北口 B1 銀之鈴旁"
                      value={exitArea}
                      onChange={(e) => setExitArea(e.target.value)}
                    />
                  </div>

                  <div className="form-grid-2">
                    <div className="field-group">
                      <label className="field-label" htmlFor="lk-num">
                        櫃號／密碼
                      </label>
                      <input
                        id="lk-num"
                        type="text"
                        className="input mono"
                        placeholder="例如：#042 大型櫃"
                        value={lockerNumber}
                        onChange={(e) => setLockerNumber(e.target.value)}
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label" htmlFor="lk-fee">
                        每日費用（¥）
                      </label>
                      <input
                        id="lk-fee"
                        type="text"
                        inputMode="numeric"
                        className="input mono"
                        placeholder="800"
                        value={dailyFeeRaw}
                        onChange={(e) => setDailyFeeRaw(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="lk-pay">
                      付款／開鎖方式（Suica 必須同一張卡開！）
                    </label>
                    <div className="chip-row" style={{ marginBottom: 6 }}>
                      {paymentPresets.map((p) => (
                        <button
                          key={p}
                          type="button"
                          className={`chip ${paymentNote === p ? 'chip--active' : ''}`}
                          onClick={() => setPaymentNote(p)}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <input
                      id="lk-pay"
                      type="text"
                      className="input"
                      placeholder="例如：梓茵張 Suica 拍卡"
                      value={paymentNote}
                      onChange={(e) => setPaymentNote(e.target.value)}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="lk-pickup">
                      預計領取日（跨日自動置頂提醒）
                    </label>
                    <select
                      id="lk-pickup"
                      className="select"
                      value={pickupDayId}
                      onChange={(e) => setPickupDayId(e.target.value)}
                    >
                      {days.map((d) => (
                        <option key={d.id} value={d.id}>
                          Day {d.dayNumber} · {d.date.slice(5)}（{d.region}）
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field-group">
                    <label className="field-label" htmlFor="lk-notes">
                      補充備註（選填，如櫃嘅顏色／旁邊鋪頭）
                    </label>
                    <input
                      id="lk-notes"
                      type="text"
                      className="input"
                      placeholder="例如：綠色櫃最底排、NewDays 對面"
                      value={lockerNotes}
                      onChange={(e) => setLockerNotes(e.target.value)}
                    />
                  </div>

                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={!lockerStation.trim() || (!exitArea.trim() && !lockerNumber.trim())}
                  >
                    <Check size={15} strokeWidth={2} />
                    儲存儲物櫃紀錄（同步旅伴）
                  </button>
                </form>
              )}

              {/* Archived Picked-Up Lockers */}
              {archivedLockers.length > 0 && (
                <div className="stack-xs" style={{ paddingTop: 4 }}>
                  <span className="field-label">已領取紀錄（{archivedLockers.length}）</span>
                  {archivedLockers.map((memo) => (
                    <div key={memo.id} className="locker-archived-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--ink-2)' }}>
                          {memo.station} · {memo.exitArea}（{memo.lockerNumber}）
                        </div>
                        <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                          已領取 · {memo.paymentNote}
                        </div>
                      </div>
                      <ConfirmDeleteButton
                        resetKey={`arch-${memo.id}`}
                        label="移除"
                        confirmLabel="確認移除"
                        onConfirm={() => handleDeleteLocker(memo.id)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* ===============================================================
               TAB 2: 7-DAY LUGGAGE OVERVIEW TIMELINE
               =============================================================== */
            <div className="stack-xs">
              {days.map((day) => {
                const plan = luggage.dayPlans[day.id];
                if (!plan) return null;
                const meta = LUGGAGE_MODE_META[plan.mode];
                const doneCount = plan.steps.filter((s) => s.done).length;
                const isCurrent = day.id === focusedDay.id;

                return (
                  <button
                    key={day.id}
                    type="button"
                    className={`luggage-overview-card ${isCurrent ? 'luggage-overview-card--active' : ''}`}
                    onClick={() => {
                      setFocusedDayId(day.id);
                      setTab('day');
                      onSelectItineraryDay?.(day.id);
                    }}
                  >
                    <div className="luggage-overview-top">
                      <div className="luggage-plan-badges">
                        <span className="tag tag--neutral mono">
                          Day {day.dayNumber} · {day.date.slice(5)}
                        </span>
                        <span className={`tag ${meta.tagClass}`}>{meta.shortLabel}</span>
                      </div>
                      {plan.steps.length > 0 && (
                        <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                          {doneCount}/{plan.steps.length}
                        </span>
                      )}
                    </div>
                    <div className="luggage-overview-headline">{plan.headline}</div>
                    <div className="luggage-overview-bag">{plan.bagType}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

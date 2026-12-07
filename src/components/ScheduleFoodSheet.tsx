import { useEffect, useState } from 'react';
import { CalendarPlus, X } from 'lucide-react';
import { useEscapeClose } from '../hooks/useEscapeClose';
import type { DayPlan, FoodSpot } from '../types/trip';

const MEAL_PRESETS = [
  { label: '08:30 早餐', time: '08:30' },
  { label: '12:00 午餐', time: '12:00' },
  { label: '15:00 下午茶', time: '15:00' },
  { label: '18:30 晚餐', time: '18:30' },
  { label: '21:00 宵夜', time: '21:00' },
];

interface ScheduleFoodSheetProps {
  spot: FoodSpot | null;
  days: DayPlan[];
  onClose: () => void;
  onConfirm: (spot: FoodSpot, dayId: string, time: string) => void;
}

export function ScheduleFoodSheet({
  spot,
  days,
  onClose,
  onConfirm,
}: ScheduleFoodSheetProps) {
  const [dayId, setDayId] = useState(days[0]?.id ?? '');
  const [time, setTime] = useState('12:00');

  useEffect(() => {
    if (!spot) return;
    // Smart default day matching food area
    const matched = days.find((d) =>
      d.region.includes(spot.area.split('・')[0])
    );
    setDayId(spot.scheduledDayId ?? matched?.id ?? days[0]?.id ?? '');
    setTime('12:00');
  }, [spot, days]);

  useEscapeClose(Boolean(spot), onClose);

  if (!spot) return null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-food-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="schedule-food-title" style={{ fontSize: 'var(--text-xl)' }}>
            一鍵排入行程
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="stack-md">
          <div className="paper-panel paper-panel--tinted">
            <div style={{ fontWeight: 700 }}>{spot.name}</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', marginTop: 2 }}>
              {spot.area} · {spot.cuisine}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="sch-day">
              選擇排入日數
            </label>
            <select
              id="sch-day"
              className="select"
              value={dayId}
              onChange={(e) => setDayId(e.target.value)}
            >
              {days.map((d) => (
                <option key={d.id} value={d.id}>
                  Day {d.dayNumber}（{d.date.slice(5)} {d.weekdayLabel}）· {d.region}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="sch-time">
              預計用餐時間
            </label>
            <input
              id="sch-time"
              type="time"
              className="input mono"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
            <div className="preset-time-row" style={{ marginTop: 6 }}>
              {MEAL_PRESETS.map((p) => (
                <button
                  key={p.time}
                  type="button"
                  className={`chip ${time === p.time ? 'chip--active' : ''}`}
                  onClick={() => setTime(p.time)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="action-row">
            <button
              type="button"
              className="btn btn--primary"
              disabled={!dayId}
              onClick={() => {
                onConfirm(spot, dayId, time);
                onClose();
              }}
            >
              <CalendarPlus size={15} strokeWidth={2} />
              加入行程時間軸
            </button>
            <button type="button" className="btn btn--ghost" onClick={onClose}>
              取消
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

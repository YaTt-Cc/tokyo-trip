import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
  Unplug,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useTrip } from '../context/TripContext';
import { useEscapeClose } from '../hooks/useEscapeClose';
import { createConfirmedTokyoDays } from '../data/defaultTrip';
import { createDefaultFoodSpots, createDefaultTodos } from '../data/csvTripSeeds';
import { createDefaultLuggageData } from '../utils/luggage';
import {
  buildShareableTripUrl,
  parseFirebaseConfigInput,
  sanitizeRoomId,
} from '../storage/FirebaseAdapter';

interface StorageSheetProps {
  open: boolean;
  onClose: () => void;
}

export function StorageSheet({ open, onClose }: StorageSheetProps) {
  const {
    doc,
    syncMode,
    syncStatus,
    syncMessage,
    roomId,
    firebaseConfig,
    isEnvFirebaseConfig,
    connectFirebase,
    disconnectFirebase,
    changeRoomId,
    activeTravelerId,
    setActiveTravelerId,
    setDays,
    setFoodSpots,
    setTodos,
    setLuggage,
    updateMeta,
    exportBackupJson,
    importBackupJson,
    resetTripData,
  } = useTrip();

  const [newTravelerName, setNewTravelerName] = useState('');
  const [roomInput, setRoomInput] = useState(roomId);
  const [configSnippet, setConfigSnippet] = useState('');
  const [showConfigForm, setShowConfigForm] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmSplitDays, setConfirmSplitDays] = useState(false);
  const [confirmUpdateDay1, setConfirmUpdateDay1] = useState(false);
  const [confirmRemoveTravelerId, setConfirmRemoveTravelerId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRoomInput(roomId);
      setErrorMsg(null);
    }
  }, [open, roomId]);

  useEscapeClose(open, onClose);

  if (!open) return null;

  const shareUrl = buildShareableTripUrl(roomId);

  const formattedUpdatedAt = new Date(doc.updatedAt).toLocaleString('zh-HK', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setErrorMsg(null);
      setFeedback('已複製免密碼專屬連結，直接 WhatsApp 傳俾梓茵就可以即時同步！');
    } catch {
      setFeedback('請長按上方專屬連結手動複製');
    }
  };

  const handleApplyRoomId = () => {
    const clean = sanitizeRoomId(roomInput);
    if (clean.length < 8) {
      setErrorMsg('房間代碼至少需要 8 個英文字母或數字（例如：tokyo-2026-ziyan）');
      return;
    }
    setErrorMsg(null);
    changeRoomId(clean);
    setFeedback(`已切換至旅程房間「${clean}」`);
  };

  const handleConnectFirebase = () => {
    const parsed = parseFirebaseConfigInput(configSnippet);
    if (!parsed.config) {
      setErrorMsg(parsed.error ?? '無法解析 Firebase 設定');
      return;
    }
    setErrorMsg(null);
    const targetRoom = sanitizeRoomId(roomInput).length >= 8 ? sanitizeRoomId(roomInput) : roomId;
    connectFirebase(parsed.config, targetRoom);
    setConfigSnippet('');
    setShowConfigForm(false);
    setFeedback(`已接駁 Firebase 專案「${parsed.config.projectId}」，正在啟動實時離線同步！`);
  };

  const handleDisconnectFirebase = () => {
    disconnectFirebase();
    setErrorMsg(null);
    setFeedback('已斷開自訂 Firebase 連線，回復本地儲存模式');
  };

  const handleAddTraveler = () => {
    const trimmed = newTravelerName.trim();
    if (!trimmed) return;
    const id = `t_${Date.now().toString(36)}`;
    updateMeta({
      travelers: [...doc.meta.travelers, { id, name: trimmed }],
    });
    setNewTravelerName('');
    setFeedback(`已新增旅伴「${trimmed}」`);
  };

  const handleRemoveTraveler = (id: string) => {
    if (doc.meta.travelers.length <= 1) return;
    if (confirmRemoveTravelerId !== id) {
      setConfirmRemoveTravelerId(id);
      return;
    }
    const next = doc.meta.travelers.filter((t) => t.id !== id);
    updateMeta({ travelers: next });
    if (activeTravelerId === id && next[0]) {
      setActiveTravelerId(next[0].id);
    }
    setConfirmRemoveTravelerId(null);
  };

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tokyo-note-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setFeedback('已匯出 JSON 備份檔');
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const res = importBackupJson(content);
      if (res.ok) {
        setErrorMsg(null);
        setFeedback('已成功還原 JSON 備份資料');
      } else {
        setErrorMsg(res.error ?? '還原失敗');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyDay1Only = () => {
    if (!confirmUpdateDay1) {
      setConfirmUpdateDay1(true);
      return;
    }
    const freshAllDays = createConfirmedTokyoDays();
    const freshById = new Map(
      freshAllDays
        .filter(
          (d) =>
            d.id === 'day-1' ||
            d.id === 'day-2' ||
            d.id === 'day-3' ||
            d.id === 'day-4' ||
            d.id === 'day-5' ||
            d.id === 'day-6'
        )
        .map((d) => [d.id, d])
    );

    setDays((prev) =>
      prev.map((day) => {
        const fresh = freshById.get(day.id);
        return fresh ? { ...day, items: fresh.items } : day;
      })
    );

    // Safely merge Day 3 Karuizawa, Day 4 Nagano, Day 5 Kusatsu & Day 6 Tokyo food picks without overwriting user-added spots
    const managedFoodIds = new Set([
      'food-csv-osobar',
      'food-csv-tsurutontan',
      'food-csv-sawamura-karuizawa',
      'food-d3-kawakamian',
      'food-d3-maruyama',
      'food-d3-sonmin',
      'food-d4-monkey-cafe',
      'food-d4-benibeni',
      'food-d4-irohado',
      'food-d4-yawataya',
      'food-d4-meijitei',
      'food-d4-ajigen',
      'food-d4-kusabue',
      'food-d5-kusatsu-soba',
      'food-d5-mikuniya',
      'food-d5-hakukoutei',
      'food-d5-yamabiko',
      'food-d5-pudding',
      'food-d5-tamago',
      'food-d5-yakitori-shizu',
      'food-csv-viron',
      'food-d6-starbucks-roastery',
      'food-d6-im-donut',
    ]);
    const freshManagedFoods = createDefaultFoodSpots().filter((f) => managedFoodIds.has(f.id));
    const freshFoodById = new Map(freshManagedFoods.map((f) => [f.id, f]));
    setFoodSpots((prev) => {
      const updated = prev.map((spot) => {
        const fresh = freshFoodById.get(spot.id);
        if (!fresh) return spot;
        return {
          ...spot,
          name: fresh.name,
          tags: fresh.tags,
          notes: fresh.notes,
          mapsUrl: fresh.mapsUrl ?? spot.mapsUrl,
          status: spot.status === 'visited' ? ('visited' as const) : fresh.status,
          scheduledDayId: fresh.scheduledDayId ?? spot.scheduledDayId,
        };
      });
      const existingIds = new Set(updated.map((s) => s.id));
      const additions = freshManagedFoods.filter((f) => !existingIds.has(f.id));
      return [...updated, ...additions];
    });

    // Safely merge JR Pass, Karuizawa Highland Church, Shibuya Sky & Snow Monkey Webket ticket todos
    const freshTodos = createDefaultTodos();
    const freshJrPass = freshTodos.find((t) => t.id === 'todo-jrpass');
    const freshChurch = freshTodos.find((t) => t.id === 'todo-karuizawa-church');
    const freshShibuyaSky = freshTodos.find((t) => t.id === 'todo-shibuya-sky');
    const freshMonkeyTicket = freshTodos.find((t) => t.id === 'todo-snow-monkey-ticket');
    setTodos((prev) => {
      const next = prev.map((t) =>
        t.id === 'todo-jrpass' && freshJrPass
          ? { ...t, title: freshJrPass.title, notes: freshJrPass.notes }
          : t
      );
      if (freshMonkeyTicket && !next.some((t) => t.id === freshMonkeyTicket.id)) {
        next.push(freshMonkeyTicket);
      }
      if (freshShibuyaSky && !next.some((t) => t.id === freshShibuyaSky.id)) {
        next.unshift(freshShibuyaSky);
      }
      if (freshChurch && !next.some((t) => t.id === freshChurch.id)) {
        next.unshift(freshChurch);
      }
      return next;
    });

    // Refresh Day 3, 5 & 6 luggage guides while keeping active locker memo intact
    const defaultLuggagePlans = createDefaultLuggageData().dayPlans;
    setLuggage((prev) => ({
      ...prev,
      dayPlans: {
        ...prev.dayPlans,
        ...(defaultLuggagePlans['day-3'] ? { 'day-3': defaultLuggagePlans['day-3'] } : {}),
        ...(defaultLuggagePlans['day-5'] ? { 'day-5': defaultLuggagePlans['day-5'] } : {}),
        ...(defaultLuggagePlans['day-6'] ? { 'day-6': defaultLuggagePlans['day-6'] } : {}),
      },
    }));

    setConfirmUpdateDay1(false);
    setErrorMsg(null);
    setFeedback(
      '已套用最新 Day 1–6 行程、美食、門票與行李指引並同步雲端（Day 7、公數、預算、手信與現有 Locker 紀錄全部保留）！'
    );
  };

  const handleApplySplitItinerary = () => {
    if (!confirmSplitDays) {
      setConfirmSplitDays(true);
      return;
    }
    setDays(createConfirmedTokyoDays());
    setConfirmSplitDays(false);
    setErrorMsg(null);
    setFeedback('已套用「一卡一點」拆分版 7 日行程並同步上雲端（原有公數、預算、美食、手信、待辦全部保留）！');
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    resetTripData();
    setConfirmReset(false);
    setFeedback('已重設為最新 CSV 預設東京手帖資料');
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="storage-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="storage-sheet-title" style={{ fontSize: 'var(--text-xl)' }}>
            雲端多人同步與儲存
          </h2>
          <button
            type="button"
            className="sheet-close"
            onClick={onClose}
            aria-label="關閉設定"
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="stack-md">
          {feedback && (
            <div className="notice-strip notice-strip--pine">
              <Check size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{feedback}</span>
            </div>
          )}

          {errorMsg && (
            <div className="notice-strip notice-strip--ochre">
              <AlertCircle size={16} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Storage Adapter Status */}
          <section className="stack-sm">
            <div className="section-head">
              <h3 className="section-title">同步狀態</h3>
              <span className="section-meta">SCHEMA v{doc.schemaVersion}</span>
            </div>
            <div className="colophon-grid">
              <div className="colophon-cell">
                <span className="colophon-key">目前模式</span>
                <span className="colophon-val">
                  {syncMode === 'firebase' ? 'Firebase 雲端' : 'LocalStorage 本地'}
                </span>
              </div>
              <div className="colophon-cell">
                <span className="colophon-key">最後寫入</span>
                <span className="colophon-val mono" style={{ fontSize: 'var(--text-sm)' }}>
                  {formattedUpdatedAt}
                </span>
              </div>
            </div>
            <div className={`notice-strip ${syncStatus === 'synced' ? 'notice-strip--pine' : ''}`}>
              {syncMode === 'firebase' ? (
                <Cloud size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
              ) : (
                <CloudOff size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
              )}
              <span>
                {syncMessage ??
                  (syncMode === 'firebase'
                    ? `已連接專案 ${firebaseConfig?.projectId ?? ''} · 房間 ${roomId}`
                    : '現為本地模式。喺下方貼上免費 Firebase 設定或部署到 Vercel 設定環境變數，即可啟用二人即時同步。')}
              </span>
            </div>
          </section>

          {/* Shareable Private Room Link */}
          <section className="stack-sm">
            <div className="section-head">
              <h3 className="section-title">免密碼專屬分享連結</h3>
              <span className="section-meta">PRIVATE ROOM</span>
            </div>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.5 }}>
              靠隱藏房間代碼同步（無需帳號密碼；請勿喺備註輸入護照號碼）。開同一條連結就會實時同步行程、美食投票、公數同手信。
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                className="input mono"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                placeholder="例如：tokyo-2026-ziyan"
                aria-label="旅程房間代碼"
              />
              <button
                type="button"
                className="btn btn--outline"
                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                onClick={handleApplyRoomId}
                disabled={sanitizeRoomId(roomInput) === roomId}
              >
                切換房間
              </button>
            </div>
            <div
              className="paper-panel paper-panel--tinted"
              style={{
                padding: '10px 12px',
                fontSize: 'var(--text-xs)',
                wordBreak: 'break-all',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ink-muted)' }}>
                <Link2 size={13} strokeWidth={1.75} />
                <span>旅伴專屬網址</span>
              </div>
              <div className="mono" style={{ marginTop: 4, color: 'var(--indigo)' }}>
                {shareUrl}
              </div>
            </div>
            <div className="action-row">
              <button type="button" className="btn btn--primary" onClick={handleCopyShareUrl}>
                <Copy size={14} strokeWidth={1.75} />
                複製專屬連結俾旅伴
              </button>
            </div>
          </section>

          {/* Firebase Cloud Sync Configuration */}
          <section className="stack-sm">
            <div className="section-head">
              <h3 className="section-title">Firebase 雲端接駁</h3>
              <span className="section-meta">
                {isEnvFirebaseConfig
                  ? 'VERCEL ENV'
                  : firebaseConfig
                  ? firebaseConfig.projectId
                  : 'NOT CONNECTED'}
              </span>
            </div>

            {isEnvFirebaseConfig ? (
              <div className="notice-strip notice-strip--pine">
                <Cloud size={16} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  已由 Vercel 環境變數自動載入 Firebase（專案：{firebaseConfig?.projectId}），所有透過專屬連結開啟嘅手機都會自動即時同步。
                </span>
              </div>
            ) : (
              <>
                <div className="action-row">
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => setShowConfigForm((v) => !v)}
                  >
                    <Cloud size={14} strokeWidth={1.75} />
                    {firebaseConfig ? '更換 Firebase 設定' : '貼上 Firebase 網頁設定'}
                  </button>
                  {firebaseConfig && (
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={handleDisconnectFirebase}
                    >
                      <Unplug size={14} strokeWidth={1.75} />
                      中斷雲端同步
                    </button>
                  )}
                </div>

                {showConfigForm && (
                  <div className="paper-panel stack-sm">
                    <label className="field-label" htmlFor="fb-config-paste">
                      直接貼上 Firebase Console 嘅 `const firebaseConfig = &#123; ... &#125;` 或 JSON
                    </label>
                    <textarea
                      id="fb-config-paste"
                      rows={5}
                      className="textarea mono"
                      style={{ fontSize: 'var(--text-xs)' }}
                      placeholder={`const firebaseConfig = {\n  apiKey: "AIza...",\n  authDomain: "xxx.firebaseapp.com",\n  projectId: "xxx",\n  appId: "1:..."\n};`}
                      value={configSnippet}
                      onChange={(e) => setConfigSnippet(e.target.value)}
                    />
                    <div className="action-row">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={handleConnectFirebase}
                        disabled={!configSnippet.trim()}
                      >
                        <Check size={14} strokeWidth={2} />
                        儲存並啟動離線實時同步
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost"
                        onClick={() => setShowConfigForm(false)}
                      >
                        取消
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Active Traveler Identity */}
          <section className="stack-sm">
            <div className="section-head">
              <h3 className="section-title">目前身份與旅伴</h3>
              <span className="section-meta">
                <Users size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                {doc.meta.travelers.length} 人
              </span>
            </div>

            <div className="chip-row">
              {doc.meta.travelers.map((t) => {
                const isSelected = activeTravelerId === t.id;
                return (
                  <span
                    key={t.id}
                    className={`chip ${isSelected ? 'chip--active' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTravelerId(t.id)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      {t.name}
                    </button>
                    {doc.meta.travelers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveTraveler(t.id)}
                        aria-label={
                          confirmRemoveTravelerId === t.id
                            ? `再按一次確認移除 ${t.name}`
                            : `移除 ${t.name}`
                        }
                        style={{
                          opacity: confirmRemoveTravelerId === t.id ? 1 : 0.75,
                          color:
                            confirmRemoveTravelerId === t.id
                              ? isSelected
                                ? 'var(--paper-card)'
                                : 'var(--accent-ink)'
                              : 'inherit',
                          fontWeight: confirmRemoveTravelerId === t.id ? 700 : 500,
                          fontSize: 'var(--text-xs)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                        }}
                      >
                        <Trash2 size={12} strokeWidth={1.75} />
                        {confirmRemoveTravelerId === t.id && <span>確認?</span>}
                      </button>
                    )}
                  </span>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <input
                type="text"
                className="input"
                placeholder="新增旅伴稱呼（例如：阿明）"
                value={newTravelerName}
                onChange={(e) => setNewTravelerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddTraveler();
                }}
              />
              <button
                type="button"
                className="btn btn--ink"
                onClick={handleAddTraveler}
                disabled={!newTravelerName.trim()}
              >
                <Plus size={15} strokeWidth={2} />
                新增
              </button>
            </div>
          </section>

          {/* Backup & Restore */}
          <section className="stack-sm">
            <div className="section-head">
              <h3 className="section-title">備份與還原</h3>
              <span className="section-meta">JSON</span>
            </div>
            <div className="action-row">
              <button type="button" className="btn btn--outline" onClick={handleDownloadBackup}>
                <Download size={15} strokeWidth={1.75} />
                匯出備份
              </button>

              <label className="btn btn--outline" style={{ cursor: 'pointer' }}>
                <Upload size={15} strokeWidth={1.75} />
                匯入備份
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                className={`btn ${confirmUpdateDay1 ? 'btn--primary' : 'btn--outline'}`}
                onClick={handleApplyDay1Only}
              >
                <RotateCcw size={15} strokeWidth={1.75} />
                {confirmUpdateDay1 ? '再按一次確認更新 Day 1–6' : '只更新 Day 1–6 最新行程'}
              </button>

              <button
                type="button"
                className={`btn ${confirmSplitDays ? 'btn--primary' : 'btn--outline'}`}
                onClick={handleApplySplitItinerary}
              >
                <RotateCcw size={15} strokeWidth={1.75} />
                {confirmSplitDays ? '再按一次確認套用單點行程' : '只更新 7 日單點行程'}
              </button>

              <button
                type="button"
                className={`btn ${confirmReset ? 'btn--primary' : 'btn--ghost'}`}
                onClick={handleReset}
              >
                <RotateCcw size={15} strokeWidth={1.75} />
                {confirmReset ? '再按一次確認重設' : '重設全部資料'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  Edit3,
  Gift,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import { SouvenirEditorSheet } from '../components/SouvenirEditorSheet';
import { TodoPanel } from '../components/TodoPanel';
import { useTrip } from '../context/TripContext';
import type { SouvenirItem } from '../types/trip';
import { formatHkd, formatJpy } from '../utils/finance';

type ChecklistMode = 'todo' | 'tobuy';
type StatusFilter = 'all' | 'pending' | 'bought';
type GroupMode = 'recipient' | 'shop';

export function ShoppingView() {
  const { doc, activeTravelerId, setSouvenirs, setExpenses } = useTrip();

  const [listMode, setListMode] = useState<ChecklistMode>('todo');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [groupMode, setGroupMode] = useState<GroupMode>('recipient');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SouvenirItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const rate = doc.meta.jpyToHkdRate || 0.052;

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const stats = useMemo(() => {
    const totalCount = doc.souvenirs.length;
    const boughtCount = doc.souvenirs.filter((s) => s.bought).length;
    const totalJpy = doc.souvenirs.reduce((acc, s) => acc + (s.budgetJpy ?? 0), 0);
    const remainingJpy = doc.souvenirs
      .filter((s) => !s.bought)
      .reduce((acc, s) => acc + (s.budgetJpy ?? 0), 0);
    const pct = totalCount > 0 ? Math.round((boughtCount / totalCount) * 100) : 0;
    return { totalCount, boughtCount, totalJpy, remainingJpy, pct };
  }, [doc.souvenirs]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return doc.souvenirs.filter((item) => {
      if (statusFilter === 'pending' && item.bought) return false;
      if (statusFilter === 'bought' && !item.bought) return false;
      if (q) {
        const hay = `${item.name} ${item.recipient} ${item.shop ?? ''} ${item.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [doc.souvenirs, statusFilter, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, SouvenirItem[]>();
    for (const item of filteredItems) {
      const key =
        groupMode === 'recipient'
          ? item.recipient?.trim() || '未分類對象'
          : item.shop?.trim() || '未指定店舖';
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }

    return Array.from(map.entries()).map(([label, items]) => {
      const sorted = [...items].sort((a, b) => Number(a.bought) - Number(b.bought));
      const subtotalJpy = sorted.reduce((acc, i) => acc + (i.budgetJpy ?? 0), 0);
      const boughtInGroup = sorted.filter((i) => i.bought).length;
      return { label, items: sorted, subtotalJpy, boughtInGroup };
    });
  }, [filteredItems, groupMode]);

  const handleToggleBought = (id: string) => {
    setSouvenirs((prev) =>
      prev.map((item) => (item.id === id ? { ...item, bought: !item.bought } : item))
    );
  };

  const handleSave = (saved: SouvenirItem) => {
    setSouvenirs((prev) => {
      const exists = prev.some((i) => i.id === saved.id);
      return exists ? prev.map((i) => (i.id === saved.id ? saved : i)) : [saved, ...prev];
    });
    showToast(editingItem ? '已更新手信項目' : `已加入「${saved.name}」`);
  };

  const handleDelete = (id: string) => {
    setSouvenirs((prev) => prev.filter((i) => i.id !== id));
    showToast('已刪除手信項目');
  };

  const handlePushToExpense = (item: SouvenirItem) => {
    if (!item.budgetJpy || item.budgetJpy <= 0) return;
    const today = doc.days[0]?.date ?? new Date().toISOString().slice(0, 10);
    setExpenses((prev) => [
      {
        id: `exp_${Date.now().toString(36)}`,
        date: today,
        title: `手信：${item.name}`,
        amountJpy: item.budgetJpy ?? 0,
        paidBy: activeTravelerId,
        splitAmong: doc.meta.travelers.map((t) => t.id),
        category: 'shopping',
        isTaxFree: (item.budgetJpy ?? 0) >= 5500,
        notes: [item.recipient, item.shop].filter(Boolean).join(' · ') || undefined,
      },
      ...prev,
    ]);
    if (!item.bought) {
      handleToggleBought(item.id);
    }
    showToast(`已將 ${formatJpy(item.budgetJpy)} 記入公數並標記為已買`);
  };

  const pendingTodosCount = (doc.todos ?? []).filter((t) => !t.done).length;
  const pendingBuyCount = doc.souvenirs.filter((s) => !s.bought).length;

  return (
    <div className="stack-md">
      {/* Editorial Header */}
      <header className="page-head">
        <div className="page-head-row">
          <h1 className="page-title">行前與購物清單</h1>
          <span className="page-jp">支度・土産</span>
        </div>
        <p className="page-lead">
          一頁管晒「待辦 To-Do」（簽證、預約、打包）同「手信 To-Buy」（藥妝、伴手禮），二人即時同步。
        </p>
      </header>

      {/* 2-Tab Checklist Switcher */}
      <div className="mode-switch" role="tablist" aria-label="切換待辦清單或手信清單" style={{ marginBottom: 0 }}>
        <button
          type="button"
          role="tab"
          aria-selected={listMode === 'todo'}
          className={`mode-switch-btn ${listMode === 'todo' ? 'mode-switch-btn--active' : ''}`}
          onClick={() => setListMode('todo')}
        >
          <ClipboardCheck size={15} strokeWidth={1.75} />
          待辦 To-Do（{pendingTodosCount > 0 ? `餘 ${pendingTodosCount}` : '完成'}）
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={listMode === 'tobuy'}
          className={`mode-switch-btn ${listMode === 'tobuy' ? 'mode-switch-btn--active' : ''}`}
          onClick={() => setListMode('tobuy')}
        >
          <ShoppingBag size={15} strokeWidth={1.75} />
          手信 To-Buy（{pendingBuyCount > 0 ? `餘 ${pendingBuyCount}` : '買齊'}）
        </button>
      </div>

      {listMode === 'todo' ? (
        <TodoPanel />
      ) : (
        <div className="stack-md">
          {/* Toast Feedback */}
          {toast && (
            <div className="notice-strip notice-strip--pine" role="status">
              <Check size={15} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{toast}</span>
            </div>
          )}

      {/* Colophon Summary Grid */}
      <section className="stack-sm" aria-label="購物進度與預算統計">
        <div className="colophon-grid">
          <div className="colophon-cell">
            <span className="colophon-key">採購進度</span>
            <span className="colophon-val mono">
              {stats.boughtCount} / {stats.totalCount} 件
            </span>
            <div className="shop-progress-bar" aria-hidden="true">
              <div className="shop-progress-fill" style={{ width: `${stats.pct}%` }} />
            </div>
            <span
              className="mono"
              style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)', display: 'block', marginTop: 4 }}
            >
              尚待購買 {pendingBuyCount} 件（已完成 {stats.pct}%）
            </span>
          </div>

          <div className="colophon-cell">
            <span className="colophon-key">尚待購買預算</span>
            <span className="colophon-val mono">{formatJpy(stats.remainingJpy)}</span>
            <span
              className="mono"
              style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)', display: 'block', marginTop: 2 }}
            >
              ≈ {formatHkd(stats.remainingJpy * rate)}（總計 {formatJpy(stats.totalJpy)}）
            </span>
          </div>
        </div>

        <div className="action-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setEditingItem(null);
              setEditorOpen(true);
            }}
          >
            <Plus size={15} strokeWidth={2} />
            新增手信／購物項目
          </button>

          <div className="chip-row">
            <button
              type="button"
              className={`chip ${groupMode === 'recipient' ? 'chip--active' : ''}`}
              onClick={() => setGroupMode('recipient')}
            >
              <Users size={12} strokeWidth={1.75} />
              按對象
            </button>
            <button
              type="button"
              className={`chip ${groupMode === 'shop' ? 'chip--active' : ''}`}
              onClick={() => setGroupMode('shop')}
            >
              <Store size={12} strokeWidth={1.75} />
              按店舖
            </button>
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="shop-toolbar">
        <div className="shop-search-wrap">
          <Search size={15} strokeWidth={1.75} className="shop-search-icon" />
          <input
            type="search"
            className="input shop-search-input"
            placeholder="搜尋品名、送禮對象或店舖（如 7-11、機場、果醬）…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="shop-segment-row">
          <div className="chip-row">
            <button
              type="button"
              className={`chip ${statusFilter === 'all' ? 'chip--active' : ''}`}
              onClick={() => setStatusFilter('all')}
            >
              全部（{stats.totalCount}）
            </button>
            <button
              type="button"
              className={`chip ${statusFilter === 'pending' ? 'chip--active' : ''}`}
              onClick={() => setStatusFilter('pending')}
            >
              未買（{stats.totalCount - stats.boughtCount}）
            </button>
            <button
              type="button"
              className={`chip ${statusFilter === 'bought' ? 'chip--active' : ''}`}
              onClick={() => setStatusFilter('bought')}
            >
              已買（{stats.boughtCount}）
            </button>
          </div>
        </div>
      </section>

      {/* Grouped Checklist */}
      {grouped.length === 0 ? (
        <div className="shop-empty">
          {doc.souvenirs.length === 0
            ? '仲未有手信項目，撳上方「新增手信／購物項目」開始記錄！'
            : '暫無符合篩選條件嘅手信項目。'}
        </div>
      ) : (
        <div className="stack-md">
          {grouped.map((group) => (
            <section key={group.label} className="shop-group-card">
              <div className="shop-group-head">
                <h2 className="shop-group-title">
                  {groupMode === 'recipient' ? (
                    <Gift size={15} strokeWidth={1.75} style={{ color: 'var(--accent)' }} />
                  ) : (
                    <Store size={15} strokeWidth={1.75} style={{ color: 'var(--indigo)' }} />
                  )}
                  {group.label}
                </h2>
                <span className="shop-group-meta">
                  {group.boughtInGroup}/{group.items.length} ·{' '}
                  {group.subtotalJpy > 0 ? formatJpy(group.subtotalJpy) : '未設預算'}
                </span>
              </div>

              <div>
                {group.items.map((item) => (
                  <article
                    key={item.id}
                    className={`shop-row ${item.bought ? 'shop-row--bought' : ''}`}
                  >
                    <button
                      type="button"
                      className={`shop-check-btn ${item.bought ? 'shop-check-btn--done' : ''}`}
                      onClick={() => handleToggleBought(item.id)}
                      aria-label={item.bought ? `取消已買：${item.name}` : `標記已買：${item.name}`}
                      aria-pressed={item.bought}
                    >
                      {item.bought && <Check size={14} strokeWidth={2.5} />}
                    </button>

                    <div className="shop-row-main">
                      <div className="shop-row-title">{item.name}</div>
                      <div className="shop-row-meta">
                        <span className="tag tag--neutral">{item.recipient}</span>
                        {item.shop && <span className="tag tag--indigo">{item.shop}</span>}
                        {item.bought && <span className="tag tag--pine">已買</span>}
                      </div>
                      {item.notes && <p className="shop-row-note">{item.notes}</p>}
                    </div>

                    <div className="shop-row-side">
                      {item.budgetJpy ? (
                        <div style={{ textAlign: 'right' }}>
                          <div className="shop-price-jpy">{formatJpy(item.budgetJpy)}</div>
                          <div className="shop-price-hkd">≈ {formatHkd(item.budgetJpy * rate)}</div>
                        </div>
                      ) : (
                        <span className="shop-price-hkd">待定</span>
                      )}

                      <div className="shop-row-actions">
                        {item.budgetJpy && item.budgetJpy > 0 ? (
                          <button
                            type="button"
                            className="icon-btn"
                            title="一鍵記入公數並標記已買"
                            aria-label="一鍵記入公數"
                            onClick={() => handlePushToExpense(item)}
                          >
                            <Receipt size={13} strokeWidth={1.75} />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="icon-btn"
                          title="編輯手信項目"
                          aria-label="編輯手信項目"
                          onClick={() => {
                            setEditingItem(item);
                            setEditorOpen(true);
                          }}
                        >
                          <Edit3 size={13} strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <SouvenirEditorSheet
        open={editorOpen}
        initialItem={editingItem}
        jpyToHkdRate={rate}
        onClose={() => setEditorOpen(false)}
        onSave={handleSave}
        onDelete={handleDelete}
      />
        </div>
      )}
    </div>
  );
}

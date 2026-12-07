import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ClipboardCheck,
  Edit3,
  Plus,
  Search,
} from 'lucide-react';
import { TODO_STAGES, TodoEditorSheet } from './TodoEditorSheet';
import { useTrip } from '../context/TripContext';
import type { TodoItem, TodoStage } from '../types/trip';

type TodoStatusFilter = 'all' | 'pending' | 'done';

const STAGE_LABEL_MAP: Record<TodoStage, string> = {
  booking: '預約確認',
  before: '出發前準備',
  packing: '行李打包',
  during: '旅途必做',
};

export function TodoPanel() {
  const { doc, setTodos } = useTrip();
  const todos = useMemo(() => doc.todos ?? [], [doc.todos]);

  const [statusFilter, setStatusFilter] = useState<TodoStatusFilter>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TodoItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  const travelerNameMap = useMemo(() => {
    const map = new Map<string, string>();
    doc.meta.travelers.forEach((t) => map.set(t.id, t.name));
    return map;
  }, [doc.meta.travelers]);

  const getAssigneeLabel = (assignee?: string): string => {
    if (!assignee || assignee === 'both') return '一齊';
    return travelerNameMap.get(assignee) ?? assignee;
  };

  const stats = useMemo(() => {
    const total = todos.length;
    const doneCount = todos.filter((t) => t.done).length;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    return { total, doneCount, pendingCount: total - doneCount, pct };
  }, [todos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return todos.filter((item) => {
      if (statusFilter === 'pending' && item.done) return false;
      if (statusFilter === 'done' && !item.done) return false;
      if (assigneeFilter !== 'all') {
        const who = item.assignee ?? 'both';
        if (who !== assigneeFilter) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.notes ?? ''} ${STAGE_LABEL_MAP[item.stage]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [todos, statusFilter, assigneeFilter, search]);

  const groupedByStage = useMemo(() => {
    return TODO_STAGES.map((st) => {
      const items = filtered
        .filter((i) => i.stage === st.value)
        .sort((a, b) => Number(a.done) - Number(b.done));
      const doneInGroup = items.filter((i) => i.done).length;
      return { stage: st.value, label: st.label, items, doneInGroup };
    }).filter((g) => g.items.length > 0);
  }, [filtered]);

  const handleToggleDone = (id: string) => {
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };

  const handleSave = (saved: TodoItem) => {
    setTodos((prev) => {
      const exists = prev.some((i) => i.id === saved.id);
      return exists ? prev.map((i) => (i.id === saved.id ? saved : i)) : [saved, ...prev];
    });
    showToast(editingItem ? '已更新待辦事項' : `已加入「${saved.title}」`);
  };

  const handleDelete = (id: string) => {
    setTodos((prev) => prev.filter((i) => i.id !== id));
    showToast('已刪除待辦事項');
  };

  return (
    <div className="stack-md">
      {toast && (
        <div className="notice-strip notice-strip--pine" role="status">
          <Check size={15} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{toast}</span>
        </div>
      )}

      {/* Progress Summary */}
      <section className="stack-sm">
        <div className="colophon-grid">
          <div className="colophon-cell">
            <span className="colophon-key">待辦進度</span>
            <span className="colophon-val mono">
              {stats.doneCount} / {stats.total} 項
            </span>
            <div className="shop-progress-bar" aria-hidden="true">
              <div className="shop-progress-fill" style={{ width: `${stats.pct}%` }} />
            </div>
          </div>

          <div className="colophon-cell">
            <span className="colophon-key">尚待完成</span>
            <span
              className="colophon-val mono"
              style={{ color: stats.pendingCount > 0 ? 'var(--accent-ink)' : 'var(--pine)' }}
            >
              {stats.pendingCount} 項
            </span>
            <span
              className="mono"
              style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)', display: 'block', marginTop: 2 }}
            >
              已完成 {stats.pct}%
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
            新增待辦事項
          </button>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="shop-toolbar">
        <div className="shop-search-wrap">
          <Search size={15} strokeWidth={1.75} className="shop-search-icon" />
          <input
            type="search"
            className="input shop-search-input"
            placeholder="搜尋待辦（如 Visit Japan、保險、雪靴、JR Pass）…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="chip-row">
          <button
            type="button"
            className={`chip ${statusFilter === 'all' ? 'chip--active' : ''}`}
            onClick={() => setStatusFilter('all')}
          >
            全部（{stats.total}）
          </button>
          <button
            type="button"
            className={`chip ${statusFilter === 'pending' ? 'chip--active' : ''}`}
            onClick={() => setStatusFilter('pending')}
          >
            未完成（{stats.pendingCount}）
          </button>
          <button
            type="button"
            className={`chip ${statusFilter === 'done' ? 'chip--active' : ''}`}
            onClick={() => setStatusFilter('done')}
          >
            已完成（{stats.doneCount}）
          </button>
        </div>

        <div className="chip-row">
          <button
            type="button"
            className={`chip ${assigneeFilter === 'all' ? 'chip--active' : ''}`}
            onClick={() => setAssigneeFilter('all')}
          >
            全部人
          </button>
          <button
            type="button"
            className={`chip ${assigneeFilter === 'both' ? 'chip--active' : ''}`}
            onClick={() => setAssigneeFilter('both')}
          >
            一齊
          </button>
          {doc.meta.travelers.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`chip ${assigneeFilter === t.id ? 'chip--active' : ''}`}
              onClick={() => setAssigneeFilter(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      </section>

      {/* Stage-Grouped Checklist */}
      {groupedByStage.length === 0 ? (
        <div className="shop-empty">
          {todos.length === 0
            ? '仲未有待辦事項，撳上方「新增待辦事項」開始記錄！'
            : '暫無符合篩選條件嘅待辦事項。'}
        </div>
      ) : (
        <div className="stack-md">
          {groupedByStage.map((group) => (
            <section key={group.stage} className="shop-group-card">
              <div className="shop-group-head">
                <h2 className="shop-group-title">
                  <ClipboardCheck size={15} strokeWidth={1.75} style={{ color: 'var(--indigo)' }} />
                  {group.label}
                </h2>
                <span className="shop-group-meta">
                  {group.doneInGroup}/{group.items.length} 完成
                </span>
              </div>

              <div>
                {group.items.map((item) => (
                  <article
                    key={item.id}
                    className={`shop-row ${item.done ? 'shop-row--bought' : ''}`}
                  >
                    <button
                      type="button"
                      className={`shop-check-btn ${item.done ? 'shop-check-btn--done' : ''}`}
                      onClick={() => handleToggleDone(item.id)}
                      aria-label={item.done ? `取消完成：${item.title}` : `標記完成：${item.title}`}
                      aria-pressed={item.done}
                    >
                      {item.done && <Check size={14} strokeWidth={2.5} />}
                    </button>

                    <div className="shop-row-main">
                      <div className="shop-row-title">{item.title}</div>
                      <div className="shop-row-meta">
                        <span className="tag tag--neutral">{getAssigneeLabel(item.assignee)}</span>
                        {item.dueDate && (
                          <span className="tag tag--indigo mono">
                            <Calendar size={10} strokeWidth={1.75} />
                            {item.dueDate.slice(5)}
                          </span>
                        )}
                        {item.done && <span className="tag tag--pine">已完成</span>}
                      </div>
                      {item.notes && <p className="shop-row-note">{item.notes}</p>}
                    </div>

                    <div className="shop-row-side">
                      <button
                        type="button"
                        className="icon-btn"
                        title="編輯待辦事項"
                        aria-label="編輯待辦事項"
                        onClick={() => {
                          setEditingItem(item);
                          setEditorOpen(true);
                        }}
                      >
                        <Edit3 size={13} strokeWidth={1.75} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <TodoEditorSheet
        open={editorOpen}
        initialItem={editingItem}
        travelers={doc.meta.travelers}
        onClose={() => setEditorOpen(false)}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </div>
  );
}

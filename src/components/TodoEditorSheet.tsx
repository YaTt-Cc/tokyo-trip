import { useEffect, useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import type { TodoItem, TodoStage, Traveler } from '../types/trip';

export const TODO_STAGES: { value: TodoStage; label: string }[] = [
  { value: 'booking', label: '預約確認' },
  { value: 'before', label: '出發前準備' },
  { value: 'packing', label: '行李打包' },
  { value: 'during', label: '旅途必做' },
];

interface TodoEditorSheetProps {
  open: boolean;
  initialItem: TodoItem | null;
  travelers: Traveler[];
  onClose: () => void;
  onSave: (item: TodoItem) => void;
  onDelete?: (id: string) => void;
}

export function TodoEditorSheet({
  open,
  initialItem,
  travelers,
  onClose,
  onSave,
  onDelete,
}: TodoEditorSheetProps) {
  const [title, setTitle] = useState('');
  const [stage, setStage] = useState<TodoStage>('before');
  const [assignee, setAssignee] = useState<string>('both');
  const [dueDate, setDueDate] = useState('');
  const [done, setDone] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialItem) {
      setTitle(initialItem.title);
      setStage(initialItem.stage);
      setAssignee(initialItem.assignee ?? 'both');
      setDueDate(initialItem.dueDate ?? '');
      setDone(initialItem.done);
      setNotes(initialItem.notes ?? '');
    } else {
      setTitle('');
      setStage('before');
      setAssignee('both');
      setDueDate('');
      setDone(false);
      setNotes('');
    }
  }, [open, initialItem]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({
      id: initialItem?.id ?? `todo_${Date.now().toString(36)}`,
      title: title.trim(),
      stage,
      assignee: assignee || 'both',
      dueDate: dueDate || undefined,
      done,
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="todo-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="todo-editor-title" style={{ fontSize: 'var(--text-xl)' }}>
            {initialItem ? '編輯待辦事項' : '新增待辦事項'}
          </h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="關閉">
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="stack-md">
          <div className="field-group">
            <label className="field-label" htmlFor="todo-title">
              事項內容 *
            </label>
            <input
              id="todo-title"
              type="text"
              className="input"
              placeholder="例如：換日圓現金、帶轉插、上網 Check-in…"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <span className="field-label">所屬階段</span>
            <div className="chip-row">
              {TODO_STAGES.map((st) => (
                <button
                  key={st.value}
                  type="button"
                  className={`chip ${stage === st.value ? 'chip--active' : ''}`}
                  onClick={() => setStage(st.value)}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">負責人</span>
            <div className="chip-row">
              <button
                type="button"
                className={`chip ${assignee === 'both' ? 'chip--active' : ''}`}
                onClick={() => setAssignee('both')}
              >
                一齊處理
              </button>
              {travelers.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`chip ${assignee === t.id ? 'chip--active' : ''}`}
                  onClick={() => setAssignee(t.id)}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="todo-due">
              目標日期（選填）
            </label>
            <input
              id="todo-due"
              type="date"
              className="input mono"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="todo-notes">
              備註（選填）
            </label>
            <textarea
              id="todo-notes"
              rows={2}
              className="textarea"
              placeholder="例如：要預早 48 小時上網辦 Check-in…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <label className="toggle-row">
            <div>
              <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>已完成</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                標記為已完成並即時同步給旅伴
              </div>
            </div>
            <input
              type="checkbox"
              checked={done}
              onChange={(e) => setDone(e.target.checked)}
            />
          </label>

          <div className="action-row" style={{ justifyContent: 'space-between', paddingTop: 4 }}>
            <div className="action-row">
              <button type="submit" className="btn btn--primary" disabled={!title.trim()}>
                <Check size={15} strokeWidth={2} />
                儲存待辦
              </button>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                取消
              </button>
            </div>

            {initialItem && onDelete && (
              <button
                type="button"
                className="btn btn--ghost"
                style={{ color: 'var(--accent)', borderColor: 'var(--accent-soft)' }}
                onClick={() => {
                  onDelete(initialItem.id);
                  onClose();
                }}
              >
                <Trash2 size={14} strokeWidth={1.75} />
                刪除
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

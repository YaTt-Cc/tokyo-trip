import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';

interface ConfirmDeleteButtonProps {
  onConfirm: () => void;
  resetKey?: string | number | boolean | null;
  label?: string;
  confirmLabel?: string;
}

/**
 * 2-tap inline delete guard for mobile sheets:
 * 1st tap arms confirmation (auto-resets after 4s or when sheet/target changes);
 * 2nd tap confirms deletion cleanly without jarring native dialogs.
 */
export function ConfirmDeleteButton({
  onConfirm,
  resetKey,
  label = '刪除',
  confirmLabel = '再按確認刪除',
}: ConfirmDeleteButtonProps) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setArmed(false);
  }, [resetKey]);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 4500);
    return () => window.clearTimeout(timer);
  }, [armed]);

  if (armed) {
    return (
      <div className="confirm-delete-group">
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => {
            setArmed(false);
            onConfirm();
          }}
        >
          <Trash2 size={14} strokeWidth={1.9} />
          {confirmLabel}
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => setArmed(false)}
        >
          不刪
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      className="btn btn--danger-ghost"
      onClick={() => setArmed(true)}
    >
      <Trash2 size={14} strokeWidth={1.75} />
      {label}
    </button>
  );
}

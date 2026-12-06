import { HardDrive, Cloud } from 'lucide-react';
import { useTrip } from '../context/TripContext';

interface MastheadProps {
  onOpenStorage: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  local: '本地儲存',
  connecting: '連線中',
  synced: '雲端同步',
  offline: '離線暫存',
  error: '儲存異常',
};

export function Masthead({ onOpenStorage }: MastheadProps) {
  const { doc, syncMode, syncStatus } = useTrip();

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <div className="masthead-brand">
          <span className="hanko-mark" aria-hidden="true">
            東
          </span>
          <div className="masthead-titles">
            <span className="masthead-name">{doc.meta.title}</span>
            <span className="masthead-issue">{doc.meta.issueLabel}</span>
          </div>
        </div>

        <div className="masthead-actions">
          <button
            type="button"
            className="sync-pill"
            onClick={onOpenStorage}
            aria-label="開啟儲存與同步設定"
          >
            <span className={`sync-dot sync-dot--${syncStatus}`} aria-hidden="true" />
            {syncMode === 'firebase' ? (
              <Cloud size={13} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <HardDrive size={13} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{STATUS_LABEL[syncStatus] ?? '本地儲存'}</span>
          </button>
        </div>
      </div>
      <div className="masthead-rule-second" aria-hidden="true" />
    </header>
  );
}

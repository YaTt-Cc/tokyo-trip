import {
  BookOpen,
  ClipboardCheck,
  Compass,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { TabId } from '../types/trip';

interface NavItem {
  id: TabId;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'itinerary', label: '行程', icon: Compass },
  { id: 'food', label: '美食', icon: UtensilsCrossed },
  { id: 'split', label: '預算數', icon: Wallet },
  { id: 'shopping', label: '清單', icon: ClipboardCheck },
  { id: 'toolkit', label: '百寶袋', icon: BookOpen },
];

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
}

export function BottomNav({ activeTab, onSelect }: BottomNavProps) {
  return (
    <nav className="tabbar" aria-label="主要導覽">
      <ul className="tabbar-list">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <li key={id}>
              <button
                type="button"
                className={`tabbar-btn ${isActive ? 'tabbar-btn--active' : ''}`}
                onClick={() => onSelect(id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={20} strokeWidth={isActive ? 2 : 1.75} aria-hidden="true" />
                <span className="tabbar-label">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { Masthead } from './components/Masthead';
import { StorageSheet } from './components/StorageSheet';
import { TripProvider, useTrip } from './context/TripContext';
import type { TabId } from './types/trip';
import { FoodView } from './views/FoodView';
import { ItineraryView } from './views/ItineraryView';
import { ShoppingView } from './views/ShoppingView';
import { SplitView } from './views/SplitView';
import { ToolkitView } from './views/ToolkitView';

const VALID_TABS: TabId[] = ['itinerary', 'food', 'split', 'shopping', 'toolkit'];

function readInitialTab(): TabId {
  const hash = window.location.hash.replace('#', '') as TabId;
  return VALID_TABS.includes(hash) ? hash : 'itinerary';
}

function AppShell() {
  const { doc, hasChosenTraveler, setActiveTravelerId } = useTrip();
  const [activeTab, setActiveTab] = useState<TabId>(readInitialTab);
  const [storageOpen, setStorageOpen] = useState(false);

  const handleSelectTab = (tab: TabId) => {
    setActiveTab(tab);
    window.history.replaceState(null, '', `#${tab}`);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  useEffect(() => {
    const onHashChange = () => {
      setActiveTab(readInitialTab());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <div className="app-viewport">
      <div className="app-shell">
        <Masthead onOpenStorage={() => setStorageOpen(true)} />

        <main className="app-main">
          {!hasChosenTraveler && doc.meta.travelers.length > 1 && (
            <section className="traveler-welcome-bar" aria-label="首次選擇旅伴身份">
              <div className="traveler-welcome-text">
                <Users size={15} strokeWidth={1.75} style={{ flexShrink: 0, color: 'var(--indigo)' }} />
                <span>先揀你係邊位旅伴，投票同記帳會自動套用：</span>
              </div>
              <div className="traveler-welcome-actions">
                {doc.meta.travelers.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => setActiveTravelerId(t.id)}
                  >
                    我係「{t.name}」
                  </button>
                ))}
              </div>
            </section>
          )}

          {activeTab === 'itinerary' && <ItineraryView />}

          {activeTab === 'food' && <FoodView />}

          {activeTab === 'split' && <SplitView />}

          {activeTab === 'shopping' && <ShoppingView />}

          {activeTab === 'toolkit' && <ToolkitView />}
        </main>

        <BottomNav activeTab={activeTab} onSelect={handleSelectTab} />
        <StorageSheet open={storageOpen} onClose={() => setStorageOpen(false)} />
      </div>
    </div>
  );
}

export function App() {
  return (
    <TripProvider>
      <AppShell />
    </TripProvider>
  );
}

export default App;

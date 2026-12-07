import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createDefaultTripDocument } from '../data/defaultTrip';
import { getEffectiveLuggageData } from '../utils/luggage';
import {
  clearFirebaseConfig,
  createStorageAdapter,
  getOrCreateRoomId,
  isUsingEnvFirebaseConfig,
  loadSavedFirebaseConfig,
  saveFirebaseConfig,
  setRoomId as persistRoomId,
} from '../storage/FirebaseAdapter';
import { isValidTripDocument, type StorageAdapter } from '../storage/StorageAdapter';
import type {
  DayPlan,
  ExpenseItem,
  FirebaseConfig,
  FoodSpot,
  SouvenirItem,
  SyncMode,
  SyncStatus,
  TodoItem,
  ToolkitData,
  TripBudget,
  TripDocument,
  TripLuggageData,
  TripMeta,
} from '../types/trip';

const ACTIVE_TRAVELER_KEY = 'tokyo_note_active_traveler_v1';

interface TripContextValue {
  doc: TripDocument;
  isReady: boolean;
  syncMode: SyncMode;
  syncStatus: SyncStatus;
  syncMessage?: string;
  roomId: string;
  firebaseConfig: FirebaseConfig | null;
  isEnvFirebaseConfig: boolean;
  connectFirebase: (config: FirebaseConfig, customRoomId?: string) => void;
  disconnectFirebase: () => void;
  changeRoomId: (nextRoomId: string) => void;
  activeTravelerId: string;
  hasChosenTraveler: boolean;
  setActiveTravelerId: (id: string) => void;
  updateMeta: (patch: Partial<TripMeta>) => void;
  setDays: (updater: DayPlan[] | ((prev: DayPlan[]) => DayPlan[])) => void;
  setFoodSpots: (updater: FoodSpot[] | ((prev: FoodSpot[]) => FoodSpot[])) => void;
  setExpenses: (updater: ExpenseItem[] | ((prev: ExpenseItem[]) => ExpenseItem[])) => void;
  setSouvenirs: (updater: SouvenirItem[] | ((prev: SouvenirItem[]) => SouvenirItem[])) => void;
  setBudget: (updater: TripBudget | ((prev: TripBudget) => TripBudget)) => void;
  setTodos: (updater: TodoItem[] | ((prev: TodoItem[]) => TodoItem[])) => void;
  setLuggage: (updater: TripLuggageData | ((prev: TripLuggageData) => TripLuggageData)) => void;
  setToolkit: (updater: ToolkitData | ((prev: ToolkitData) => ToolkitData)) => void;
  exportBackupJson: () => string;
  importBackupJson: (raw: string) => { ok: boolean; error?: string };
  resetTripData: () => void;
}

const TripContext = createContext<TripContextValue | null>(null);

export function TripProvider({ children }: { children: ReactNode }) {
  const [roomId, setRoomIdState] = useState<string>(() => getOrCreateRoomId());
  const [firebaseConfig, setFirebaseConfigState] = useState<FirebaseConfig | null>(() =>
    loadSavedFirebaseConfig()
  );
  const [adapter, setAdapter] = useState<StorageAdapter>(() =>
    createStorageAdapter(getOrCreateRoomId())
  );

  const [doc, setDoc] = useState<TripDocument>(() => createDefaultTripDocument());
  const [isReady, setIsReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(adapter.getStatus());
  const [syncMessage, setSyncMessage] = useState<string | undefined>(undefined);
  const [hasChosenTraveler, setHasChosenTraveler] = useState<boolean>(() => {
    try {
      return Boolean(window.localStorage.getItem(ACTIVE_TRAVELER_KEY));
    } catch {
      return true;
    }
  });
  const [activeTravelerId, setActiveTravelerIdState] = useState<string>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_TRAVELER_KEY) || 'me';
    } catch {
      return 'me';
    }
  });

  useEffect(() => {
    let active = true;

    const unsubStatus = adapter.onStatusChange((status, msg) => {
      if (!active) return;
      setSyncStatus(status);
      setSyncMessage(msg);
    });

    const unsubDoc = adapter.subscribe((remoteDoc) => {
      if (!active) return;
      setDoc(remoteDoc);
    });

    adapter.load().then((loaded) => {
      if (!active) return;
      setDoc(loaded);
      setIsReady(true);
    });

    return () => {
      active = false;
      unsubStatus();
      unsubDoc();
    };
  }, [adapter]);

  const swapAdapter = useCallback((nextRoomId: string) => {
    setAdapter((prev) => {
      prev.dispose();
      return createStorageAdapter(nextRoomId);
    });
  }, []);

  const connectFirebase = useCallback(
    (config: FirebaseConfig, customRoomId?: string) => {
      const targetRoom = customRoomId ? persistRoomId(customRoomId) : persistRoomId(roomId);
      saveFirebaseConfig({ ...config, tripRoomId: targetRoom });
      setRoomIdState(targetRoom);
      setFirebaseConfigState({ ...config, tripRoomId: targetRoom });
      swapAdapter(targetRoom);
    },
    [roomId, swapAdapter]
  );

  const disconnectFirebase = useCallback(() => {
    clearFirebaseConfig();
    const envCfg = loadSavedFirebaseConfig();
    setFirebaseConfigState(envCfg);
    swapAdapter(roomId);
  }, [roomId, swapAdapter]);

  const changeRoomId = useCallback(
    (nextRoomId: string) => {
      const clean = persistRoomId(nextRoomId);
      setRoomIdState(clean);
      swapAdapter(clean);
    },
    [swapAdapter]
  );

  const setActiveTravelerId = useCallback((id: string) => {
    setActiveTravelerIdState(id);
    setHasChosenTraveler(true);
    try {
      window.localStorage.setItem(ACTIVE_TRAVELER_KEY, id);
    } catch {
      // ignore storage errors
    }
  }, []);

  const commit = useCallback(
    (updater: (prev: TripDocument) => TripDocument) => {
      setDoc((prev) => {
        const next: TripDocument = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
          updatedBy: activeTravelerId,
        };
        void adapter.save(next).catch(() => {
          // status listener already captures error state
        });
        return next;
      });
    },
    [adapter, activeTravelerId]
  );

  const updateMeta = useCallback(
    (patch: Partial<TripMeta>) => {
      commit((prev) => ({
        ...prev,
        meta: { ...prev.meta, ...patch },
      }));
    },
    [commit]
  );

  const setDays = useCallback(
    (updater: DayPlan[] | ((prev: DayPlan[]) => DayPlan[])) => {
      commit((prev) => ({
        ...prev,
        days: typeof updater === 'function' ? updater(prev.days) : updater,
      }));
    },
    [commit]
  );

  const setFoodSpots = useCallback(
    (updater: FoodSpot[] | ((prev: FoodSpot[]) => FoodSpot[])) => {
      commit((prev) => ({
        ...prev,
        foodSpots: typeof updater === 'function' ? updater(prev.foodSpots) : updater,
      }));
    },
    [commit]
  );

  const setExpenses = useCallback(
    (updater: ExpenseItem[] | ((prev: ExpenseItem[]) => ExpenseItem[])) => {
      commit((prev) => ({
        ...prev,
        expenses: typeof updater === 'function' ? updater(prev.expenses) : updater,
      }));
    },
    [commit]
  );

  const setSouvenirs = useCallback(
    (updater: SouvenirItem[] | ((prev: SouvenirItem[]) => SouvenirItem[])) => {
      commit((prev) => ({
        ...prev,
        souvenirs: typeof updater === 'function' ? updater(prev.souvenirs) : updater,
      }));
    },
    [commit]
  );

  const setBudget = useCallback(
    (updater: TripBudget | ((prev: TripBudget) => TripBudget)) => {
      commit((prev) => {
        const current: TripBudget = prev.budget ?? {
          totalTripBudgetJpy: 0,
          defaultDailyBudgetJpy: 0,
          dailyOverridesJpy: {},
          inputCurrency: 'jpy',
        };
        return {
          ...prev,
          budget: typeof updater === 'function' ? updater(current) : updater,
        };
      });
    },
    [commit]
  );

  const setTodos = useCallback(
    (updater: TodoItem[] | ((prev: TodoItem[]) => TodoItem[])) => {
      commit((prev) => {
        const current = prev.todos ?? [];
        return {
          ...prev,
          todos: typeof updater === 'function' ? updater(current) : updater,
        };
      });
    },
    [commit]
  );

  const setLuggage = useCallback(
    (updater: TripLuggageData | ((prev: TripLuggageData) => TripLuggageData)) => {
      commit((prev) => {
        const current = getEffectiveLuggageData(prev.luggage);
        return {
          ...prev,
          luggage: typeof updater === 'function' ? updater(current) : updater,
        };
      });
    },
    [commit]
  );

  const setToolkit = useCallback(
    (updater: ToolkitData | ((prev: ToolkitData) => ToolkitData)) => {
      commit((prev) => ({
        ...prev,
        toolkit: typeof updater === 'function' ? updater(prev.toolkit) : updater,
      }));
    },
    [commit]
  );

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(doc, null, 2);
  }, [doc]);

  const importBackupJson = useCallback(
    (raw: string): { ok: boolean; error?: string } => {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!isValidTripDocument(parsed)) {
          return { ok: false, error: 'JSON 格式唔符合東京手帖資料結構' };
        }
        setDoc(parsed);
        void adapter.save(parsed);
        return { ok: true };
      } catch {
        return { ok: false, error: '無法解析 JSON，請確認備份內容完整' };
      }
    },
    [adapter]
  );

  const resetTripData = useCallback(() => {
    const fresh = createDefaultTripDocument();
    setDoc(fresh);
    void adapter.save(fresh);
  }, [adapter]);

  const isEnvConfig = isUsingEnvFirebaseConfig();

  const value = useMemo<TripContextValue>(
    () => ({
      doc,
      isReady,
      syncMode: adapter.mode,
      syncStatus,
      syncMessage,
      roomId,
      firebaseConfig,
      isEnvFirebaseConfig: isEnvConfig,
      connectFirebase,
      disconnectFirebase,
      changeRoomId,
      activeTravelerId,
      hasChosenTraveler,
      setActiveTravelerId,
      updateMeta,
      setDays,
      setFoodSpots,
      setExpenses,
      setSouvenirs,
      setBudget,
      setTodos,
      setLuggage,
      setToolkit,
      exportBackupJson,
      importBackupJson,
      resetTripData,
    }),
    [
      doc,
      isReady,
      adapter.mode,
      syncStatus,
      syncMessage,
      roomId,
      firebaseConfig,
      isEnvConfig,
      connectFirebase,
      disconnectFirebase,
      changeRoomId,
      activeTravelerId,
      hasChosenTraveler,
      setActiveTravelerId,
      updateMeta,
      setDays,
      setFoodSpots,
      setExpenses,
      setSouvenirs,
      setBudget,
      setTodos,
      setLuggage,
      setToolkit,
      exportBackupJson,
      importBackupJson,
      resetTripData,
    ]
  );

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTrip(): TripContextValue {
  const ctx = useContext(TripContext);
  if (!ctx) {
    throw new Error('useTrip must be used within a TripProvider');
  }
  return ctx;
}

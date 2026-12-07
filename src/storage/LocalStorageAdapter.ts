import {
  createConfirmedTokyoDays,
  createDefaultBudget,
  createDefaultFoodSpots,
  createDefaultLuggageData,
  createDefaultPhraseCards,
  createDefaultSouvenirs,
  createDefaultTaxiCards,
  createDefaultTodos,
  createDefaultToolkit,
  createDefaultTripDocument,
  CURRENT_SCHEMA_VERSION,
} from '../data/defaultTrip';
import type { SyncStatus, TripDocument } from '../types/trip';
import {
  isValidTripDocument,
  type StatusListener,
  type StorageAdapter,
  type StorageListener,
} from './StorageAdapter';

export const LOCAL_STORAGE_KEY = 'tokyo_note_trip_doc_v1';

/**
 * Non-destructive upgrade from v2/v3 -> v4:
 * - Fills placeholder hotel slots with verified CSV hotels
 * - Merges new Google Maps CSV food spots without duplicating existing entries
 * - Seeds starter souvenirs, all 6 hotel taxi cards, and Japanese phrase cards if empty
 */
export function upgradeToLatestSchema(doc: TripDocument): TripDocument {
  if (doc.schemaVersion >= CURRENT_SCHEMA_VERSION) return doc;

  const freshDays = createConfirmedTokyoDays();
  const freshDayById = new Map(freshDays.map((d) => [d.id, d]));

  const upgradedDays = doc.days.map((day) => {
    const template = freshDayById.get(day.id);
    if (!template) return day;

    const isPlaceholderHotel =
      !day.hotelName ||
      /待貼上|可貼上/.test(day.hotelName) ||
      !day.hotelAddressJp;

    return {
      ...day,
      weatherCoords: template.weatherCoords ?? day.weatherCoords,
      hotelName: isPlaceholderHotel ? template.hotelName : day.hotelName,
      hotelAddressJp: day.hotelAddressJp || template.hotelAddressJp,
      hotelMapsUrl: day.hotelMapsUrl || template.hotelMapsUrl,
    };
  });

  // Merge CSV food spots without duplicating user's existing items
  const defaultFoods = createDefaultFoodSpots();
  const existingFoodIds = new Set(doc.foodSpots.map((f) => f.id));
  const existingFoodUrls = new Set(
    doc.foodSpots.map((f) => f.mapsUrl?.trim().toLowerCase()).filter(Boolean)
  );
  const mergedFoods = [...doc.foodSpots];
  for (const seed of defaultFoods) {
    const urlKey = seed.mapsUrl?.trim().toLowerCase();
    if (existingFoodIds.has(seed.id) || (urlKey && existingFoodUrls.has(urlKey))) {
      continue;
    }
    mergedFoods.push(seed);
  }

  // Merge all 6 hotel taxi cards by id
  const defaultTaxi = createDefaultTaxiCards();
  const existingTaxiIds = new Set(doc.toolkit.taxiCards.map((t) => t.id));
  const mergedTaxi = [
    ...defaultTaxi.filter((t) => !existingTaxiIds.has(t.id)),
    ...doc.toolkit.taxiCards,
  ];

  // Seed flights (add inbound template if missing), phrases & souvenirs
  const defaultToolkit = createDefaultToolkit();
  const existingFlightIds = new Set(doc.toolkit.flights.map((f) => f.id));
  const mergedFlights = [
    ...doc.toolkit.flights,
    ...defaultToolkit.flights.filter((f) => !existingFlightIds.has(f.id)),
  ];
  const mergedPhrases =
    doc.toolkit.phraseCards.length > 0 ? doc.toolkit.phraseCards : createDefaultPhraseCards();
  const mergedSouvenirs =
    doc.souvenirs.length > 0 ? doc.souvenirs : createDefaultSouvenirs();
  const mergedBudget = doc.budget ?? createDefaultBudget();
  const mergedTodos =
    Array.isArray(doc.todos) && doc.todos.length > 0 ? doc.todos : createDefaultTodos();
  const mergedLuggage = doc.luggage ?? createDefaultLuggageData();

  return {
    ...doc,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    days: upgradedDays,
    foodSpots: mergedFoods,
    souvenirs: mergedSouvenirs,
    budget: mergedBudget,
    todos: mergedTodos,
    luggage: mergedLuggage,
    toolkit: {
      ...doc.toolkit,
      flights: mergedFlights,
      taxiCards: mergedTaxi,
      phraseCards: mergedPhrases,
    },
  };
}

export class LocalStorageAdapter implements StorageAdapter {
  readonly mode = 'local' as const;
  private status: SyncStatus = 'local';
  private listeners = new Set<StorageListener>();
  private statusListeners = new Set<StatusListener>();
  private storageHandler: ((e: StorageEvent) => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.storageHandler = (event: StorageEvent) => {
        if (event.key !== LOCAL_STORAGE_KEY || !event.newValue) return;
        try {
          const parsed: unknown = JSON.parse(event.newValue);
          if (isValidTripDocument(parsed)) {
            this.listeners.forEach((cb) => cb(parsed));
          }
        } catch {
          // Ignore malformed cross-tab payload
        }
      };
      window.addEventListener('storage', this.storageHandler);
    }
  }

  async load(): Promise<TripDocument> {
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (!raw) {
        const fresh = createDefaultTripDocument();
        await this.save(fresh);
        return fresh;
      }
      const parsed: unknown = JSON.parse(raw);
      if (isValidTripDocument(parsed)) {
        if (parsed.schemaVersion < 2 && parsed.days.length === 0 && !parsed.meta.docConfirmed) {
          const upgraded = createDefaultTripDocument();
          await this.save(upgraded);
          return upgraded;
        }
        if (parsed.schemaVersion < CURRENT_SCHEMA_VERSION) {
          const upgraded = upgradeToLatestSchema(parsed);
          await this.save(upgraded);
          return upgraded;
        }
        return parsed;
      }
    } catch {
      // Fallback to fresh document when storage is unavailable or corrupted
    }
    return createDefaultTripDocument();
  }

  async save(doc: TripDocument): Promise<void> {
    const stamped: TripDocument = {
      ...doc,
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(stamped));
      this.setStatus('local');
    } catch {
      this.setStatus('error', '本地儲存空間不足或瀏覽器封鎖了寫入');
      throw new Error('無法寫入本地儲存空間');
    }
  }

  subscribe(listener: StorageListener): () => void {
    this.listeners.add(listener);
    if (typeof window !== 'undefined' && !this.storageHandler) {
      this.storageHandler = (event: StorageEvent) => {
        if (event.key !== LOCAL_STORAGE_KEY || !event.newValue) return;
        try {
          const parsed: unknown = JSON.parse(event.newValue);
          if (isValidTripDocument(parsed)) {
            this.listeners.forEach((cb) => cb(parsed));
          }
        } catch {
          // Ignore malformed cross-tab payload
        }
      };
      window.addEventListener('storage', this.storageHandler);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  onStatusChange(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  dispose(): void {
    if (typeof window !== 'undefined' && this.storageHandler) {
      window.removeEventListener('storage', this.storageHandler);
      this.storageHandler = null;
    }
    this.listeners.clear();
    this.statusListeners.clear();
  }

  private setStatus(next: SyncStatus, message?: string): void {
    this.status = next;
    this.statusListeners.forEach((cb) => cb(next, message));
  }
}

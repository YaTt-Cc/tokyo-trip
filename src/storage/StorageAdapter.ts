import type { SyncMode, SyncStatus, TripDocument } from '../types/trip';

export interface StorageListener {
  (doc: TripDocument): void;
}

export interface StatusListener {
  (status: SyncStatus, message?: string): void;
}

/**
 * Unified persistence contract shared by LocalStorageAdapter (Phase 1-5)
 * and FirebaseAdapter (Phase 6 real-time Firestore sync).
 */
export interface StorageAdapter {
  readonly mode: SyncMode;
  load(): Promise<TripDocument>;
  save(doc: TripDocument): Promise<void>;
  subscribe(listener: StorageListener): () => void;
  onStatusChange(listener: StatusListener): () => void;
  getStatus(): SyncStatus;
  dispose(): void;
}

export function isValidTripDocument(value: unknown): value is TripDocument {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.schemaVersion === 'number' &&
    typeof candidate.updatedAt === 'string' &&
    typeof candidate.meta === 'object' &&
    candidate.meta !== null &&
    Array.isArray(candidate.days) &&
    Array.isArray(candidate.foodSpots) &&
    Array.isArray(candidate.expenses) &&
    Array.isArray(candidate.souvenirs) &&
    typeof candidate.toolkit === 'object' &&
    candidate.toolkit !== null
  );
}

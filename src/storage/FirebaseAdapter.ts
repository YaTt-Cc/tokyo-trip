import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  doc as firestoreDoc,
  getDoc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type { FirebaseConfig, SyncStatus, TripDocument } from '../types/trip';
import { LocalStorageAdapter, upgradeToLatestSchema } from './LocalStorageAdapter';
import {
  isValidTripDocument,
  type StatusListener,
  type StorageAdapter,
  type StorageListener,
} from './StorageAdapter';

export const FIREBASE_CONFIG_KEY = 'tokyo_note_firebase_config_v1';
export const TRIP_ROOM_KEY = 'tokyo_note_room_id_v1';

let activeApp: FirebaseApp | null = null;
let activeDb: Firestore | null = null;
let activeConfigKey: string | null = null;

export function isFirebaseConfigComplete(
  config: Partial<FirebaseConfig> | null
): config is FirebaseConfig {
  if (!config) return false;
  return Boolean(
    config.apiKey?.trim() &&
      config.projectId?.trim() &&
      config.appId?.trim()
  );
}

/**
 * Reads Firebase credentials from Vercel / Vite build-time env vars if present.
 */
export function getEnvFirebaseConfig(): FirebaseConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();
  if (!apiKey || !projectId || !appId) return null;

  return {
    apiKey,
    authDomain:
      import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
    messagingSenderId:
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
    appId,
    tripRoomId: import.meta.env.VITE_DEFAULT_TRIP_ROOM?.trim() || undefined,
  };
}

export function isUsingEnvFirebaseConfig(): boolean {
  return getEnvFirebaseConfig() !== null;
}

export function loadSavedFirebaseConfig(): FirebaseConfig | null {
  const envCfg = getEnvFirebaseConfig();
  if (envCfg) return envCfg;

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FIREBASE_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseConfig>;
    if (!isFirebaseConfigComplete(parsed)) return null;
    return {
      ...parsed,
      authDomain: parsed.authDomain?.trim() || `${parsed.projectId.trim()}.firebaseapp.com`,
    };
  } catch {
    return null;
  }
}

export function saveFirebaseConfig(config: FirebaseConfig): void {
  const normalized: FirebaseConfig = {
    apiKey: config.apiKey.trim(),
    authDomain: config.authDomain?.trim() || `${config.projectId.trim()}.firebaseapp.com`,
    projectId: config.projectId.trim(),
    storageBucket: config.storageBucket?.trim() || undefined,
    messagingSenderId: config.messagingSenderId?.trim() || undefined,
    appId: config.appId.trim(),
    tripRoomId: config.tripRoomId?.trim() || undefined,
  };
  window.localStorage.setItem(FIREBASE_CONFIG_KEY, JSON.stringify(normalized));
}

export function clearFirebaseConfig(): void {
  window.localStorage.removeItem(FIREBASE_CONFIG_KEY);
}

/**
 * Parses either raw JSON or a JS snippet copied straight from Firebase Console:
 *   const firebaseConfig = { apiKey: "...", authDomain: "...", ... };
 */
export function parseFirebaseConfigInput(
  raw: string
): { config: FirebaseConfig | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { config: null, error: '請貼上 Firebase 設定內容' };

  // 1. Try direct JSON parse first
  try {
    const parsed = JSON.parse(trimmed) as Partial<FirebaseConfig>;
    if (isFirebaseConfigComplete(parsed)) {
      return {
        config: {
          apiKey: parsed.apiKey.trim(),
          authDomain: parsed.authDomain?.trim() || `${parsed.projectId.trim()}.firebaseapp.com`,
          projectId: parsed.projectId.trim(),
          storageBucket: parsed.storageBucket?.trim() || undefined,
          messagingSenderId: parsed.messagingSenderId?.trim() || undefined,
          appId: parsed.appId.trim(),
        },
      };
    }
  } catch {
    // Fall through to JS object key-value extraction
  }

  // 2. Extract key: "value" or key: 'value' pairs from Firebase Console JS snippet
  const extract = (key: string): string | undefined => {
    const regex = new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`);
    const match = trimmed.match(regex);
    return match?.[1]?.trim();
  };

  const apiKey = extract('apiKey');
  const projectId = extract('projectId');
  const appId = extract('appId');
  const authDomain = extract('authDomain') || (projectId ? `${projectId}.firebaseapp.com` : undefined);
  const storageBucket = extract('storageBucket');
  const messagingSenderId = extract('messagingSenderId');

  if (!apiKey || !projectId || !appId || !authDomain) {
    return {
      config: null,
      error: '搵唔齊必要欄位（需要 apiKey、projectId、appId），請直接貼入 Firebase 網頁設定整段程式碼',
    };
  }

  return {
    config: {
      apiKey,
      authDomain,
      projectId,
      storageBucket,
      messagingSenderId,
      appId,
    },
  };
}

export function sanitizeRoomId(input: string): string {
  return input
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
}

export function getOrCreateRoomId(): string {
  if (typeof window === 'undefined') return 'tokyo-2026-default';

  const params = new URLSearchParams(window.location.search);
  const urlRoom = sanitizeRoomId(params.get('trip') ?? '');
  if (urlRoom.length >= 8) {
    window.localStorage.setItem(TRIP_ROOM_KEY, urlRoom);
    return urlRoom;
  }

  const stored = sanitizeRoomId(window.localStorage.getItem(TRIP_ROOM_KEY) ?? '');
  if (stored.length >= 8) {
    return stored;
  }

  const envRoom = sanitizeRoomId(import.meta.env.VITE_DEFAULT_TRIP_ROOM ?? '');
  if (envRoom.length >= 8) {
    window.localStorage.setItem(TRIP_ROOM_KEY, envRoom);
    return envRoom;
  }

  const rand = Math.random().toString(36).slice(2, 8);
  const generated = `tokyo-2026-${rand}`;
  window.localStorage.setItem(TRIP_ROOM_KEY, generated);
  return generated;
}

export function setRoomId(nextRoomId: string): string {
  const clean = sanitizeRoomId(nextRoomId);
  const finalId = clean.length >= 8 ? clean : getOrCreateRoomId();
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(TRIP_ROOM_KEY, finalId);
    const url = new URL(window.location.href);
    url.searchParams.set('trip', finalId);
    window.history.replaceState({}, '', url.toString());
  }
  return finalId;
}

export function buildShareableTripUrl(roomId: string): string {
  if (typeof window === 'undefined') return `?trip=${encodeURIComponent(roomId)}`;
  const url = new URL(window.location.href);
  url.searchParams.set('trip', roomId);
  return url.toString();
}

/**
 * Recursively strips undefined object properties so Firestore setDoc never rejects optional fields.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

async function getOrInitFirestore(config: FirebaseConfig): Promise<Firestore> {
  const key = `${config.projectId}::${config.apiKey}::${config.appId}`;
  if (activeDb && activeApp && activeConfigKey === key) {
    return activeDb;
  }

  for (const app of getApps()) {
    await deleteApp(app);
  }

  activeApp = initializeApp({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    storageBucket: config.storageBucket,
    messagingSenderId: config.messagingSenderId,
    appId: config.appId,
  });

  try {
    activeDb = initializeFirestore(activeApp, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    activeDb = initializeFirestore(activeApp, {});
  }

  activeConfigKey = key;
  return activeDb;
}

/**
 * Phase 6 Production Firebase Firestore Sync Adapter.
 * - Offline-first IndexedDB persistence + LocalStorage mirror
 * - Passwordless private room sync via `trips/<roomId>`
 * - Real-time multi-device updates with echo suppression
 */
export class FirebaseStorageAdapter implements StorageAdapter {
  readonly mode = 'firebase' as const;
  readonly config: FirebaseConfig;
  readonly roomId: string;

  private readonly fallback = new LocalStorageAdapter();
  private status: SyncStatus = 'connecting';
  private statusMessage?: string;
  private statusListeners = new Set<StatusListener>();
  private docListeners = new Set<StorageListener>();

  private dbPromise: Promise<Firestore> | null = null;
  private unsubSnapshot: Unsubscribe | null = null;
  private lastWrittenAt = '';
  private onlineHandler: (() => void) | null = null;
  private offlineHandler: (() => void) | null = null;
  private disposed = false;

  constructor(config: FirebaseConfig, roomId: string) {
    this.config = config;
    this.roomId = roomId;

    if (typeof window !== 'undefined') {
      this.onlineHandler = () => {
        if (this.status === 'offline') {
          this.setStatus('synced', `已重新連線 · 房間 ${this.roomId}`);
        }
      };
      this.offlineHandler = () => {
        this.setStatus('offline', '地鐵／離線模式：改動已暫存本機，有網自動同步');
      };
      window.addEventListener('online', this.onlineHandler);
      window.addEventListener('offline', this.offlineHandler);
    }
  }

  private ensureDb(): Promise<Firestore> {
    if (!this.dbPromise) {
      this.dbPromise = getOrInitFirestore(this.config);
    }
    return this.dbPromise;
  }

  async load(): Promise<TripDocument> {
    this.disposed = false;
    const localDoc = await this.fallback.load();
    this.setStatus('connecting', `正在連線房間 ${this.roomId}…`);

    try {
      const db = await this.ensureDb();
      const ref = firestoreDoc(db, 'trips', this.roomId);
      const snap = await getDoc(ref);

      if (snap.exists()) {
        const remote = snap.data() as unknown;
        if (isValidTripDocument(remote)) {
          const upgraded = upgradeToLatestSchema(remote);
          this.lastWrittenAt = upgraded.updatedAt;
          await this.fallback.save(upgraded);
          this.setStatus(
            navigator.onLine ? 'synced' : 'offline',
            navigator.onLine
              ? `已連接雲端房間 ${this.roomId}`
              : '離線快取讀取中，有網自動同步'
          );
          this.startSnapshotListener(db);
          return upgraded;
        }
      }

      // Brand-new room: seed Firestore with the current local trip document
      const cleanLocal = stripUndefined(localDoc);
      this.lastWrittenAt = cleanLocal.updatedAt;
      await setDoc(ref, cleanLocal, { merge: false });
      this.setStatus(
        navigator.onLine ? 'synced' : 'offline',
        `已建立並同步雲端房間 ${this.roomId}`
      );
      this.startSnapshotListener(db);
      return localDoc;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Firebase 連線失敗';
      if (!navigator.onLine) {
        this.setStatus('offline', '離線模式：正使用本機快取，有網後自動同步');
      } else {
        this.setStatus('error', `雲端連線失敗（${msg}），已暫用本機資料`);
      }
      return localDoc;
    }
  }

  async save(doc: TripDocument): Promise<void> {
    const stamped: TripDocument = {
      ...doc,
      updatedAt: doc.updatedAt || new Date().toISOString(),
    };
    this.lastWrittenAt = stamped.updatedAt;
    await this.fallback.save(stamped);

    try {
      const db = await this.ensureDb();
      const ref = firestoreDoc(db, 'trips', this.roomId);
      await setDoc(ref, stripUndefined(stamped), { merge: false });
      this.setStatus(
        navigator.onLine ? 'synced' : 'offline',
        navigator.onLine
          ? `已即時同步至房間 ${this.roomId}`
          : '離線暫存中，恢復連線後自動同步'
      );
    } catch (err: unknown) {
      if (!navigator.onLine) {
        this.setStatus('offline', '離線暫存中，恢復連線後自動同步');
        return;
      }
      const msg = err instanceof Error ? err.message : '寫入雲端失敗';
      this.setStatus('error', `雲端同步失敗（${msg}），資料已安全留存本機`);
      throw err;
    }
  }

  subscribe(listener: StorageListener): () => void {
    this.disposed = false;
    this.docListeners.add(listener);
    if (!this.unsubSnapshot) {
      void this.ensureDb()
        .then((db) => this.startSnapshotListener(db))
        .catch(() => {
          // Handled in load/save
        });
    }
    return () => {
      this.docListeners.delete(listener);
      if (this.docListeners.size === 0 && this.unsubSnapshot) {
        this.unsubSnapshot();
        this.unsubSnapshot = null;
      }
    };
  }

  onStatusChange(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status, this.statusMessage);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  dispose(): void {
    this.disposed = true;
    if (this.unsubSnapshot) {
      this.unsubSnapshot();
      this.unsubSnapshot = null;
    }
    if (typeof window !== 'undefined') {
      if (this.onlineHandler) window.removeEventListener('online', this.onlineHandler);
      if (this.offlineHandler) window.removeEventListener('offline', this.offlineHandler);
    }
    this.fallback.dispose();
    this.docListeners.clear();
    this.statusListeners.clear();
  }

  private startSnapshotListener(db: Firestore): void {
    if (this.disposed || this.unsubSnapshot || this.docListeners.size === 0) return;
    const ref = firestoreDoc(db, 'trips', this.roomId);
    this.unsubSnapshot = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        if (this.disposed || !snap.exists()) return;
        const raw = snap.data() as unknown;
        if (!isValidTripDocument(raw)) return;

        const isOfflineCache = snap.metadata.fromCache && !navigator.onLine;
        this.setStatus(
          isOfflineCache ? 'offline' : 'synced',
          isOfflineCache
            ? '離線快取模式：有網後自動同步'
            : `已與旅伴即時同步 · 房間 ${this.roomId}`
        );

        if (raw.updatedAt === this.lastWrittenAt) return;
        this.lastWrittenAt = raw.updatedAt;
        const upgraded = upgradeToLatestSchema(raw);
        void this.fallback.save(upgraded);
        this.docListeners.forEach((cb) => cb(upgraded));
      },
      (error) => {
        if (this.disposed) return;
        this.setStatus(
          navigator.onLine ? 'error' : 'offline',
          navigator.onLine
            ? `監聽同步異常：${error.message}`
            : '離線暫存中，恢復連線後自動同步'
        );
      }
    );
  }

  private setStatus(next: SyncStatus, message?: string): void {
    this.status = next;
    this.statusMessage = message;
    this.statusListeners.forEach((cb) => cb(next, message));
  }
}

export function createStorageAdapter(roomId?: string): StorageAdapter {
  const savedConfig = loadSavedFirebaseConfig();
  if (savedConfig) {
    const resolvedRoom = roomId || savedConfig.tripRoomId || getOrCreateRoomId();
    return new FirebaseStorageAdapter(savedConfig, resolvedRoom);
  }
  return new LocalStorageAdapter();
}

import { haversineKm, type GeoPoint } from '../utils/travelTime';

export type KonbiniBrand = 'seven' | 'lawson' | 'familymart' | 'newdays' | 'other';

export interface NearbyKonbini {
  id: string;
  name: string;
  brand: KonbiniBrand;
  brandLabel: string;
  lat: number;
  lon: number;
  distanceM: number;
  walkMinutes: number;
  openingHours?: string;
  hasAtm?: boolean;
  address?: string;
}

export interface KonbiniSearchResult {
  stores: NearbyKonbini[];
  fromCache: boolean;
  fetchedAt: string;
}

export type GpsResult =
  | { ok: true; point: GeoPoint; accuracyM: number; outsideJapan: boolean }
  | { ok: false; reason: 'unsupported' | 'denied' | 'unavailable' | 'timeout'; message: string };

export const KONBINI_BRAND_META: Record<
  KonbiniBrand,
  { label: string; mapsQuery: string; tagClass: string }
> = {
  seven: { label: '7-Eleven', mapsQuery: 'セブンイレブン', tagClass: 'tag--accent' },
  lawson: { label: 'Lawson', mapsQuery: 'ローソン', tagClass: 'tag--indigo' },
  familymart: { label: 'FamilyMart', mapsQuery: 'ファミリーマート', tagClass: 'tag--pine' },
  newdays: { label: 'NewDays', mapsQuery: 'NewDays', tagClass: 'tag--ochre' },
  other: { label: '其他便利店', mapsQuery: 'コンビニ', tagClass: 'tag--neutral' },
};

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const CACHE_PREFIX = 'tokyo_note_konbini_v2_';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

export function isPointInJapan(point: GeoPoint): boolean {
  return point.lat >= 24 && point.lat <= 46 && point.lon >= 122 && point.lon <= 154;
}

function matchBrandText(text: string): { brand: KonbiniBrand; brandLabel: string } | null {
  if (/7-?\s*eleven|seven-?\s*eleven|セブン[-・\s]?イレブン|セブンイレブン/i.test(text)) {
    return { brand: 'seven', brandLabel: '7-Eleven' };
  }
  if (/lawson|ローソン/i.test(text)) {
    return { brand: 'lawson', brandLabel: 'Lawson' };
  }
  if (/family\s*mart|ファミリーマート|ファミマ/i.test(text)) {
    return { brand: 'familymart', brandLabel: 'FamilyMart' };
  }
  if (/new\s*days|ニューデイズ/i.test(text)) {
    return { brand: 'newdays', brandLabel: 'NewDays' };
  }
  if (/mini\s*stop|ミニストップ/i.test(text)) {
    return { brand: 'other', brandLabel: 'Ministop' };
  }
  if (/daily\s*yamazaki|デイリーヤマザキ/i.test(text)) {
    return { brand: 'other', brandLabel: 'Daily Yamazaki' };
  }
  if (/circle\s*k|ok便利店|ok 便利店/i.test(text)) {
    return { brand: 'other', brandLabel: 'Circle K' };
  }
  return null;
}

export function classifyKonbiniBrand(tags: Record<string, string>): {
  brand: KonbiniBrand;
  brandLabel: string;
} {
  // Prefer explicit store name first (OSM mappers sometimes rename a store when chains change without updating old brand/operator tags)
  const nameText = [tags['name:ja'], tags.name, tags['name:en']].filter(Boolean).join(' ');
  const fromName = nameText ? matchBrandText(nameText) : null;
  if (fromName) return fromName;

  const brandText = [
    tags['brand:ja'],
    tags.brand,
    tags['brand:en'],
    tags['operator:ja'],
    tags.operator,
  ]
    .filter(Boolean)
    .join(' ');
  const fromBrand = brandText ? matchBrandText(brandText) : null;
  if (fromBrand) return fromBrand;

  return { brand: 'other', brandLabel: '便利店' };
}

function buildStoreDisplayName(tags: Record<string, string>, fallbackBrand: string): string {
  const base =
    tags['name:ja']?.trim() ||
    tags.name?.trim() ||
    tags['name:zh']?.trim() ||
    tags['name:en']?.trim() ||
    tags['brand:ja']?.trim() ||
    tags.brand?.trim() ||
    fallbackBrand;

  const branch = tags['branch:ja']?.trim() || tags.branch?.trim();
  if (branch && !base.includes(branch)) {
    return `${base} ${branch}`;
  }
  return base;
}

function buildCompactAddress(tags: Record<string, string>): string | undefined {
  const full = tags['addr:full']?.trim();
  if (full) return full;

  const parts = [
    tags['addr:city'],
    tags['addr:suburb'] || tags['addr:quarter'],
    tags['addr:neighbourhood'],
    tags['addr:block_number'],
    tags['addr:housenumber'],
  ]
    .map((p) => p?.trim())
    .filter(Boolean);

  if (parts.length > 0) return parts.join('');
  return undefined;
}

export function formatDistanceM(distanceM: number): string {
  if (distanceM < 1000) return `${distanceM}m`;
  return `${(distanceM / 1000).toFixed(1)} km`;
}

function readCache(key: string): KonbiniSearchResult | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; stores: NearbyKonbini[]; fetchedAt: string };
    if (!parsed || !Array.isArray(parsed.stores)) return null;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
    return { stores: parsed.stores, fromCache: true, fetchedAt: parsed.fetchedAt };
  } catch {
    return null;
  }
}

function writeCache(key: string, stores: NearbyKonbini[], fetchedAt: string): void {
  try {
    // Keep cache lean: remove expired konbini entries if many exist
    const existingKeys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) existingKeys.push(k);
    }
    if (existingKeys.length > 18) {
      existingKeys.slice(0, existingKeys.length - 12).forEach((k) => {
        window.localStorage.removeItem(k);
      });
    }
    window.localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), stores, fetchedAt }));
  } catch {
    // ignore quota errors
  }
}

async function queryOverpass(query: string): Promise<OverpassResponse> {
  let lastError: unknown = new Error('Overpass 查詢失敗');

  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      if (!res.ok) {
        lastError = new Error(`HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as OverpassResponse;
      if (data && Array.isArray(data.elements)) {
        return data;
      }
    } catch (err) {
      window.clearTimeout(timer);
      lastError = err;
    }
  }

  throw lastError;
}

/**
 * Fetches nearby convenience stores around a coordinate using free OpenStreetMap Overpass API,
 * with automatic mirror fallback and 10-minute localStorage caching.
 */
export async function fetchNearbyKonbini(
  origin: GeoPoint,
  radiusM: number,
  options?: { forceRefresh?: boolean }
): Promise<KonbiniSearchResult> {
  const safeRadius = Math.min(2000, Math.max(150, Math.round(radiusM)));
  const cacheKey = `${CACHE_PREFIX}${origin.lat.toFixed(3)}_${origin.lon.toFixed(3)}_${safeRadius}`;

  if (!options?.forceRefresh) {
    const cached = readCache(cacheKey);
    if (cached) return cached;
  }

  const overpassQuery = [
    '[out:json][timeout:10];',
    '(',
    `  node["shop"="convenience"](around:${safeRadius},${origin.lat},${origin.lon});`,
    `  way["shop"="convenience"](around:${safeRadius},${origin.lat},${origin.lon});`,
    ');',
    'out center 45;',
  ].join('\n');

  const data = await queryOverpass(overpassQuery);
  const elements = data.elements ?? [];

  const parsed: NearbyKonbini[] = [];
  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;

    const tags = el.tags ?? {};
    const { brand, brandLabel } = classifyKonbiniBrand(tags);
    const name = buildStoreDisplayName(tags, brandLabel);
    const distanceM = Math.max(5, Math.round(haversineKm(origin, { lat, lon }) * 1000));
    // Urban walking speed: ~80m/min with 1.3x street detour factor
    const walkMinutes = Math.max(1, Math.round((distanceM * 1.3) / 80));

    const openingHours = tags.opening_hours?.trim();
    const hasAtm =
      tags.atm === 'yes' ||
      tags['payment:cash'] === 'yes' && tags.atm !== 'no' && brand === 'seven';

    parsed.push({
      id: `${el.type}_${el.id}`,
      name,
      brand,
      brandLabel,
      lat,
      lon,
      distanceM,
      walkMinutes,
      openingHours,
      hasAtm: tags.atm === 'yes' ? true : hasAtm ? undefined : undefined,
      address: buildCompactAddress(tags),
    });
  }

  // Sort closest first, then deduplicate same-brand node+way duplicates within 25m
  parsed.sort((a, b) => a.distanceM - b.distanceM);

  const deduped: NearbyKonbini[] = [];
  for (const candidate of parsed) {
    const duplicate = deduped.find(
      (existing) =>
        existing.brand === candidate.brand &&
        haversineKm(
          { lat: existing.lat, lon: existing.lon },
          { lat: candidate.lat, lon: candidate.lon }
        ) *
          1000 <
          28
    );
    if (!duplicate) {
      deduped.push(candidate);
    } else if (candidate.name.length > duplicate.name.length) {
      duplicate.name = candidate.name;
      if (!duplicate.openingHours && candidate.openingHours) {
        duplicate.openingHours = candidate.openingHours;
      }
      if (!duplicate.hasAtm && candidate.hasAtm) {
        duplicate.hasAtm = candidate.hasAtm;
      }
    }
  }

  const fetchedAt = new Date().toISOString();
  writeCache(cacheKey, deduped, fetchedAt);

  return {
    stores: deduped,
    fromCache: false,
    fetchedAt,
  };
}

/**
 * Requests the device's live GPS coordinates with clear Cantonese error messages.
 */
export function requestCurrentPosition(): Promise<GpsResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({
        ok: false,
        reason: 'unsupported',
        message: '呢部裝置／瀏覽器未支援 GPS 定位，可直接改揀「酒店／站點」搜尋。',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point: GeoPoint = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        };
        resolve({
          ok: true,
          point,
          accuracyM: Math.round(pos.coords.accuracy || 0),
          outsideJapan: !isPointInJapan(point),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          resolve({
            ok: false,
            reason: 'denied',
            message: '未允許位置權限（iOS 請到「設定 → Safari／瀏覽器 → 定位服務」開啟），你亦可以直接揀酒店或行程站點搜尋。',
          });
          return;
        }
        if (err.code === err.TIMEOUT) {
          resolve({
            ok: false,
            reason: 'timeout',
            message: 'GPS 定位逾時（室內或地下街可能收唔到訊號），請重試或改揀「酒店／站點」。',
          });
          return;
        }
        resolve({
          ok: false,
          reason: 'unavailable',
          message: '暫時讀取唔到裝置位置，請稍後重試或改揀「酒店／站點」搜尋。',
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60000,
      }
    );
  });
}

/**
 * Google Maps walking directions URL to a specific convenience store.
 * When `origin` is omitted (GPS mode), Google Maps starts from the user's live blue dot.
 */
export function buildKonbiniWalkUrl(store: NearbyKonbini, origin?: GeoPoint | null): string {
  const dest = `${store.lat},${store.lon}`;
  if (origin) {
    return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lon}&destination=${dest}&travelmode=walking`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=walking`;
}

/**
 * Opens the convenience store pin/listing in Google Maps to inspect hours & photos.
 */
export function buildKonbiniPinUrl(store: NearbyKonbini): string {
  return `https://www.google.com/maps/search/${encodeURIComponent(store.name)}/@${store.lat},${store.lon},18z`;
}

/**
 * Zero-failure Google Maps nearby convenience store fallback link.
 */
export function buildGoogleMapsNearbyKonbiniUrl(
  point?: GeoPoint | null,
  brand: KonbiniBrand | 'all' = 'all'
): string {
  const q = brand === 'all' ? 'コンビニ' : KONBINI_BRAND_META[brand].mapsQuery;
  if (point) {
    return `https://www.google.com/maps/search/${encodeURIComponent(q)}/@${point.lat},${point.lon},16z`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

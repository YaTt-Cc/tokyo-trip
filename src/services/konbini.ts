import { parseGoogleMapsShare } from '../utils/maps';
import { haversineKm, resolveKnownCoords, type GeoPoint } from '../utils/travelTime';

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
  | {
      ok: true;
      point: GeoPoint;
      accuracyM: number;
      outsideJapan: boolean;
      source: 'gps' | 'ip' | 'manual';
      sourceLabel?: string;
    }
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
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const CACHE_PREFIX = 'tokyo_note_konbini_v3_';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (stores rarely move during a 7-day trip)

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

async function fetchSingleOverpass(
  endpoint: string,
  query: string,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<OverpassResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as OverpassResponse;
    if (data && Array.isArray(data.elements)) {
      return data;
    }
    throw new Error('Malformed Overpass JSON');
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Staggered-race Overpass query: tries primary immediately, starts fast backup mirror
 * if primary hasn't answered within 1.4s (or fails fast), cutting worst-case wait to ~7s.
 */
async function queryOverpass(query: string): Promise<OverpassResponse> {
  const winnerController = new AbortController();

  const attempt = (idx: number, delayMs: number): Promise<OverpassResponse> =>
    new Promise((resolve, reject) => {
      const start = () => {
        if (winnerController.signal.aborted) {
          reject(new Error('Aborted'));
          return;
        }
        fetchSingleOverpass(OVERPASS_ENDPOINTS[idx], query, 6500, winnerController.signal)
          .then((res) => {
            winnerController.abort();
            resolve(res);
          })
          .catch(reject);
      };

      if (delayMs <= 0) {
        start();
      } else {
        const t = window.setTimeout(start, delayMs);
        winnerController.signal.addEventListener(
          'abort',
          () => {
            window.clearTimeout(t);
            reject(new Error('Aborted'));
          },
          { once: true }
        );
      }
    });

  return Promise.any([
    attempt(0, 0),
    attempt(1, 1400),
    attempt(2, 2600),
  ]);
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
    '[out:json][timeout:8];',
    '(',
    `  nwr["shop"~"^(convenience|kiosk)$"](around:${safeRadius},${origin.lat},${origin.lon});`,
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

function getBrowserPositionOnce(
  options: PositionOptions,
  hardTimeoutMs: number
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const guard = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject({ code: 3, message: 'Hard geolocation timeout' });
    }, hardTimeoutMs);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(guard);
          resolve(pos);
        },
        (err) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(guard);
          reject(err);
        },
        options
      );
    } catch (err) {
      if (settled) return;
      settled = true;
      window.clearTimeout(guard);
      reject(err);
    }
  });
}

/**
 * Requests the device's live GPS coordinates with fast Wi-Fi/cell fix first
 * and a strict JS hard-timeout guard so embedded webviews can never hang forever.
 */
export async function requestCurrentPosition(): Promise<GpsResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      reason: 'unsupported',
      message: '呢部裝置／瀏覽器未支援 GPS 定位；你可以用下方「網絡大約位置」或直接輸入附近地名搜尋。',
    };
  }

  // Note: browsers block Geolocation on non-HTTPS origins other than localhost
  if (
    typeof window !== 'undefined' &&
    window.isSecureContext === false
  ) {
    return {
      ok: false,
      reason: 'denied',
      message: '手機瀏覽器要求 HTTPS 安全網址先可以用 GPS（請用 Vercel 正式網址開啟，或用下方輸入地名／揀酒店搜尋）。',
    };
  }

  try {
    // Fast Wi-Fi/cell positioning first (resolves in <1s indoors and on macOS/iOS)
    const pos = await getBrowserPositionOnce(
      {
        enableHighAccuracy: false,
        timeout: 4500,
        maximumAge: 120000,
      },
      5200
    );
    const point: GeoPoint = {
      lat: pos.coords.latitude,
      lon: pos.coords.longitude,
    };
    return {
      ok: true,
      point,
      accuracyM: Math.round(pos.coords.accuracy || 0),
      outsideJapan: !isPointInJapan(point),
      source: 'gps',
    };
  } catch (err: unknown) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? Number((err as { code?: number }).code) : 0;

    if (code === 1) {
      return {
        ok: false,
        reason: 'denied',
        message: '瀏覽器未允許位置權限（手機請確認 Safari／Chrome 定位服務已開啟）；或者直接按下方用網絡大約位置／輸入地名搜尋。',
      };
    }

    // Retry once with high accuracy if coarse positioning reported unavailable (code 2)
    if (code === 2) {
      try {
        const pos2 = await getBrowserPositionOnce(
          {
            enableHighAccuracy: true,
            timeout: 4000,
            maximumAge: 60000,
          },
          4800
        );
        const point: GeoPoint = {
          lat: pos2.coords.latitude,
          lon: pos2.coords.longitude,
        };
        return {
          ok: true,
          point,
          accuracyM: Math.round(pos2.coords.accuracy || 0),
          outsideJapan: !isPointInJapan(point),
          source: 'gps',
        };
      } catch {
        // fall through to clean error message
      }
    }

    if (code === 3) {
      return {
        ok: false,
        reason: 'timeout',
        message: 'GPS 定位無回應（內建預覽視窗或室內環境常會停用瀏覽器 GPS；用手機 Safari／Chrome 開 Vercel 正式網址即可精準定位）。',
      };
    }

    return {
      ok: false,
      reason: 'unavailable',
      message: '暫時讀取唔到裝置 GPS 位置，可按下方「網絡大約位置」或直接輸入附近車站／地名搜尋。',
    };
  }
}

/**
 * Free, zero-API-key approximate IP geolocation fallback (works even in desktop webviews).
 */
export async function fetchApproximateIpPosition(): Promise<GpsResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('https://get.geojs.io/v1/ip/geo.json', {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      latitude?: string;
      longitude?: string;
      city?: string;
      region?: string;
      country?: string;
    };
    const lat = Number.parseFloat(data.latitude ?? '');
    const lon = Number.parseFloat(data.longitude ?? '');
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new Error('Invalid GeoIP response');
    }
    const point: GeoPoint = { lat, lon };
    const areaLabel = [data.city, data.region || data.country].filter(Boolean).join(' · ') || '網絡大約位置';
    return {
      ok: true,
      point,
      accuracyM: 2500,
      outsideJapan: !isPointInJapan(point),
      source: 'ip',
      sourceLabel: areaLabel,
    };
  } catch {
    window.clearTimeout(timer);
    return {
      ok: false,
      reason: 'unavailable',
      message: '網絡大約位置暫時讀取唔到，請直接輸入附近地名或按下方開 Google Maps 搜尋。',
    };
  }
}

/**
 * Resolves a manually typed place name or pasted Google Maps link (works for both Japan and HK).
 */
export async function resolveManualCurrentLocation(rawInput: string): Promise<GpsResult> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, reason: 'unavailable', message: '請先輸入地名、車站名或貼上 Google Maps 連結。' };
  }

  // 1. Check if user pasted a Google Maps link with embedded coordinates
  const parsedMaps = parseGoogleMapsShare(trimmed);
  if (parsedMaps.coords) {
    return {
      ok: true,
      point: parsedMaps.coords,
      accuracyM: 20,
      outsideJapan: !isPointInJapan(parsedMaps.coords),
      source: 'manual',
      sourceLabel: parsedMaps.title || 'Google Maps 座標',
    };
  }

  // 2. Check built-in Japan landmark table
  const query = parsedMaps.title || trimmed;
  const known = resolveKnownCoords(query);
  if (known) {
    return {
      ok: true,
      point: known,
      accuracyM: 50,
      outsideJapan: !isPointInJapan(known),
      source: 'manual',
      sourceLabel: query,
    };
  }

  // 3. OpenStreetMap Nominatim free geocoding (supports Japan, Hong Kong, anywhere)
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6000);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = (await res.json()) as { lat?: string; lon?: string; display_name?: string }[];
    const first = list[0];
    if (!first?.lat || !first?.lon) {
      return {
        ok: false,
        reason: 'unavailable',
        message: `搵唔到「${query}」嘅位置，建議試下加地區名（例如「東京 新宿站」或「香港 尖沙咀」）。`,
      };
    }
    const point: GeoPoint = {
      lat: Number.parseFloat(first.lat),
      lon: Number.parseFloat(first.lon),
    };
    return {
      ok: true,
      point,
      accuracyM: 50,
      outsideJapan: !isPointInJapan(point),
      source: 'manual',
      sourceLabel: query,
    };
  } catch {
    window.clearTimeout(timer);
    return {
      ok: false,
      reason: 'unavailable',
      message: '地名搜尋暫時連線失敗，可直接按下方開 Google Maps 搜附近便利店。',
    };
  }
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
 * Zero-failure Google Maps nearby convenience store direct link.
 * Automatically uses Japanese keyword in Japan and Chinese keyword outside Japan.
 */
export function buildGoogleMapsNearbyKonbiniUrl(
  point?: GeoPoint | null,
  brand: KonbiniBrand | 'all' = 'all'
): string {
  const inJapan = point ? isPointInJapan(point) : true;
  let q: string;
  if (brand === 'all') {
    q = inJapan ? 'コンビニ' : '便利店';
  } else if (brand === 'seven' && !inJapan) {
    q = '7-Eleven';
  } else {
    q = KONBINI_BRAND_META[brand].mapsQuery;
  }

  if (point) {
    return `https://www.google.com/maps/search/${encodeURIComponent(q)}/@${point.lat},${point.lon},16z`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

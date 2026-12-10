import type { ItineraryItem, TravelMode } from '../types/trip';

export interface GeoPoint {
  lat: number;
  lon: number;
}

export const TRAVEL_MODE_META: Record<TravelMode, { label: string; shortLabel: string }> = {
  transit: { label: '電車／鐵路', shortLabel: '搭車' },
  walk: { label: '步行', shortLabel: '步行' },
  bus: { label: '巴士', shortLabel: '巴士' },
  shinkansen: { label: '新幹線／特急', shortLabel: '新幹線' },
  taxi: { label: '的士', shortLabel: '的士' },
};

/**
 * Offline coordinate table covering all key Tokyo, Izu, Atami, Karuizawa,
 * Takasaki, Nagano, Kusatsu, and Narita spots in this trip.
 * Enables zero-latency, zero-API-key travel time estimation even offline.
 */
const KNOWN_JAPAN_COORDS: { pattern: RegExp; point: GeoPoint; label: string }[] = [
  // Specific regional & mountain landmarks FIRST (so "舊輕井澤銀座通" / "熱海銀座" never match Tokyo Ginza)
  // Karuizawa & Takasaki
  { pattern: /白貓單車|白ネコサイクル/i, point: { lat: 36.3446, lon: 138.6356 }, label: '白貓單車（北口）' },
  { pattern: /舊輕井澤|旧軽井沢|sawamura.*kyukaruizawa|old\s*karuizawa|tsurutontan|つるとんたん|川上庵.*本店|淺野屋|浅野屋/i, point: { lat: 36.3579, lon: 138.6345 }, label: '舊輕井澤銀座通' },
  { pattern: /雲場池|kumoba/i, point: { lat: 36.3547, lon: 138.6256 }, label: '雲場池' },
  { pattern: /石之教會|石の教会|內村鑑三|内村鑑三/i, point: { lat: 36.3607, lon: 138.5892 }, label: '石之教會' },
  { pattern: /高原教會|高原教会/i, point: { lat: 36.3602, lon: 138.5887 }, label: '輕井澤高原教會' },
  { pattern: /kera\s*池|ケラ池|星塵冰場|星降るスケート/i, point: { lat: 36.3609, lon: 138.5856 }, label: 'KERA 池星塵冰場' },
  { pattern: /星野|hoshino|榆樹|ハルニレ|中輕井澤|村民食堂|丸山咖啡|丸山珈琲/i, point: { lat: 36.3574, lon: 138.5877 }, label: '中輕井澤・星野區' },
  { pattern: /白絲|白糸|shiraito/i, point: { lat: 36.4106, lon: 138.5919 }, label: '白絲瀑布' },
  { pattern: /王子購物|プリンスショッピング|prince\s*shopping/i, point: { lat: 36.3408, lon: 138.6363 }, label: '輕井澤王子 Outlet' },
  { pattern: /輕井澤站|軽井沢駅|karuizawa|osobar|輕井澤/i, point: { lat: 36.3426, lon: 138.6352 }, label: '輕井澤站' },
  { pattern: /hotel\s*sun|ホテルサン|高崎|takasaki/i, point: { lat: 36.3229, lon: 139.0127 }, label: '高崎' },

  // Izu & Atami
  { pattern: /大室山|omuro|ohmuro|仙人掌|shaboten/i, point: { lat: 34.9036, lon: 139.0942 }, label: '大室山・仙人掌公園' },
  { pattern: /城崎|城ヶ崎|門脇|kadowaki/i, point: { lat: 34.8906, lon: 139.1384 }, label: '城崎海岸' },
  { pattern: /本家鮪屋|maguroya|伊豆高原|izukogen|izu\s*kogen|hanaakari|花あかり/i, point: { lat: 34.8781, lon: 139.1086 }, label: '伊豆高原' },
  { pattern: /伊東|ito\s*station|伊東駅/i, point: { lat: 34.9746, lon: 139.0921 }, label: '伊東站' },
  { pattern: /izunoumi|伊豆の海|熱海|atami|osakana|おさかな食堂/i, point: { lat: 35.0963, lon: 139.0717 }, label: '熱海・熱海銀座' },
  { pattern: /磯一|perry\s*road|下田/i, point: { lat: 34.6754, lon: 138.9437 }, label: '下田' },

  // Nagano, Snow Monkeys & Kusatsu
  { pattern: /地獄谷|野猿|雪猴|monkey\s*park|猿座|enza\s*cafe|山之內|山ノ内/i, point: { lat: 36.7326, lon: 138.4622 }, label: '地獄谷野猿公苑' },
  { pattern: /鏡池|戶隱|戸隠|togakushi|kagami/i, point: { lat: 36.7435, lon: 138.0752 }, label: '戶隱・鏡池' },
  { pattern: /城山公園/i, point: { lat: 36.6634, lon: 138.1924 }, label: '城山公園' },
  { pattern: /善光寺.*本堂|善光寺|zenkoji/i, point: { lat: 36.6617, lon: 138.1877 }, label: '善光寺' },
  { pattern: /パティオ大門|仲見世|善光寺表參道|善光寺表参道|八幡屋|beni-beni/i, point: { lat: 36.6567, lon: 138.1879 }, label: '善光寺表參道' },
  { pattern: /知豪|チサン/i, point: { lat: 36.6458, lon: 138.1862 }, label: '長野知豪酒店' },
  { pattern: /midori\s*長野|明治亭.*長野|草笛|長野站|長野駅|nagano/i, point: { lat: 36.6431, lon: 138.1887 }, label: '長野站' },
  { pattern: /西之河原|西の河原/i, point: { lat: 36.6231, lon: 138.5897 }, label: '西之河原公園' },
  { pattern: /草津ガラス蔵|玻璃藏/i, point: { lat: 36.6215, lon: 138.5924 }, label: '草津ガラス蔵' },
  { pattern: /裏草津|地蔵|顔湯|漫画堂|月の貌/i, point: { lat: 36.6224, lon: 138.5973 }, label: '裏草津・地藏源泉區' },
  { pattern: /草津.*巴士|草津温泉バスターミナル/i, point: { lat: 36.6219, lon: 138.5985 }, label: '草津巴士總站' },
  { pattern: /草津|湯畑|熱乃湯|futabaya|ふたばや|kusatsu|yubatake|裏草津|光泉寺|やきとり静|三國家|柏香亭/i, point: { lat: 36.6207, lon: 138.5961 }, label: '草津溫泉・湯畑' },

  // Mt. Fuji / Kawaguchiko (optional pocket spots)
  { pattern: /河口湖|kawaguchi|富士山|fuji/i, point: { lat: 35.5015, lon: 138.7689 }, label: '河口湖' },

  // Airports & Narita
  { pattern: /成田東武|narita\s*tobu/i, point: { lat: 35.7834, lon: 140.3717 }, label: '成田東武機場酒店' },
  { pattern: /成田山|新勝寺|naritasan|kikuya|菊屋/i, point: { lat: 35.7861, lon: 140.3184 }, label: '成田山表參道' },
  { pattern: /成田|narita|nrt/i, point: { lat: 35.772, lon: 140.3929 }, label: '成田國際機場' },

  // Tokyo areas & popular spots
  { pattern: /almont|アルモント|日本橋小網|人形町|ningyocho|takeshi.*ningyocho/i, point: { lat: 35.6836, lon: 139.7824 }, label: '日本橋・人形町' },
  { pattern: /晴空塔|skytree|押上|クリスマスマーケット/i, point: { lat: 35.7101, lon: 139.8107 }, label: '東京晴空塔' },
  { pattern: /牡蠣と貝|oyster\s*and\s*shell/i, point: { lat: 35.6675, lon: 139.772 }, label: '築地（牡蠣と貝）' },
  { pattern: /下北澤|下北沢|shimokitazawa/i, point: { lat: 35.6615, lon: 139.6682 }, label: '下北澤' },
  { pattern: /traveler|駅たびコンシェルジュ|グランスタ|八重洲|yaechika|東京站|東京駅|tokyo\s*station|jr\s*east|丸之內|丸の内/i, point: { lat: 35.6812, lon: 139.7671 }, label: '東京站' },
  { pattern: /明治神宮|meiji\s*jingu|onodera|おのでら|表參道|表参道|omotesando|原宿|harajuku/i, point: { lat: 35.6654, lon: 139.7123 }, label: '原宿・表參道' },
  { pattern: /starbucks\s*reserve|ロースタリー|i'm\s*donut/i, point: { lat: 35.6493, lon: 139.6926 }, label: 'Starbucks Reserve 中目黑' },
  { pattern: /代官山蔦屋|t-site/i, point: { lat: 35.6487, lon: 139.6996 }, label: '代官山蔦屋書店' },
  { pattern: /青の洞窟|青之洞窟|公園通り/i, point: { lat: 35.664, lon: 139.6987 }, label: '青の洞窟 SHIBUYA' },
  { pattern: /shibuya|澀谷|渋谷|viron|hinine/i, point: { lat: 35.658, lon: 139.7016 }, label: '澀谷' },
  { pattern: /gyutan|牛たん|牛舌|shinjuku|新宿/i, point: { lat: 35.6938, lon: 139.7006 }, label: '新宿' },
  { pattern: /kamo\s*to\s*negi|鴨to葱|上野|ueno|阿美橫/i, point: { lat: 35.7089, lon: 139.7745 }, label: '上野' },
  { pattern: /淺草|浅草|senso-ji|雷門/i, point: { lat: 35.7148, lon: 139.7967 }, label: '淺草' },
  { pattern: /銀座|ginza|築地|tsukiji/i, point: { lat: 35.6717, lon: 139.765 }, label: '銀座・築地' },
  { pattern: /秋葉原|akihabara/i, point: { lat: 35.6984, lon: 139.7731 }, label: '秋葉原' },
  { pattern: /池袋|ikebukuro/i, point: { lat: 35.7295, lon: 139.7109 }, label: '池袋' },
  { pattern: /六本木|roppongi|東京鐵塔|tokyo\s*tower|麻布台|azabudai/i, point: { lat: 35.6628, lon: 139.7314 }, label: '六本木・麻布台' },
  { pattern: /中目黑|中目黒|nakameguro|代官山|daikanyama/i, point: { lat: 35.6443, lon: 139.6991 }, label: '中目黑・代官山' },
  { pattern: /台場|odaiba|豐洲|豊洲|toyosu|teamlab/i, point: { lat: 35.6356, lon: 139.7875 }, label: '台場・豐洲' },
  { pattern: /迪士尼|disney|舞濱|舞浜/i, point: { lat: 35.6329, lon: 139.8804 }, label: '東京迪士尼' },
  { pattern: /羽田|haneda|hnd/i, point: { lat: 35.5494, lon: 139.7798 }, label: '羽田機場' },
  { pattern: /品川|shinagawa/i, point: { lat: 35.6285, lon: 139.7388 }, label: '品川' },
  { pattern: /鎌倉|kamakura|江之島|江ノ島/i, point: { lat: 35.3192, lon: 139.5467 }, label: '鎌倉・江之島' },
  { pattern: /橫濱|横浜|yokohama/i, point: { lat: 35.4437, lon: 139.638 }, label: '橫濱' },
  { pattern: /箱根|hakone/i, point: { lat: 35.2324, lon: 139.1069 }, label: '箱根' },
];

const GEOCODE_CACHE_KEY = 'tokyo_note_geocode_cache_v1';

export function formatDurationZh(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins} 分鐘`;
  if (mins === 0) return `${hrs} 小時`;
  return `${hrs} 小時 ${mins} 分`;
}

/**
 * Extracts duration in minutes from natural Cantonese / Chinese transit notes.
 * Examples:
 *  - "約 1 小時 36 分" -> 96
 *  - "特快 25 分／普通約 1 小時" -> 25
 *  - "步行約 30 分鐘" -> 30
 *  - "踩單車約 10 分鐘" -> 10
 */
export function parseMinutesFromTransitNote(
  note?: string
): { minutes: number; mode: TravelMode } | null {
  if (!note?.trim()) return null;

  let mode: TravelMode = 'transit';
  if (/新幹線|あさま|はくたか|踊り子|踴子|特急/i.test(note)) {
    mode = 'shinkansen';
  } else if (/巴士|bus|接駁車|シャトル/i.test(note)) {
    mode = 'bus';
  } else if (/步行|行過去|走路|徒歩|單車/i.test(note)) {
    mode = 'walk';
  } else if (/的士|taxi/i.test(note)) {
    mode = 'taxi';
  }

  // Handle alternatives ("特快 25 分／普通約 1 小時") by taking the first option before "／" or "/"
  // while summing sequential legs ("搭車 3 分鐘...，再步行約 30 分鐘")!
  const cleaned = note.replace(/每\s*\d+\s*分鐘?一?班/g, '');
  const primaryBranch = cleaned.split(/[／/]/)[0] ?? cleaned;

  const durationRegex =
    /(?:(\d+(?:\.\d+)?)\s*(?:小時|hr|hour)(?:\s*(\d+)\s*(?:分鐘|分|min)?)?)|(?:(\d+)\s*(?:分鐘|分|min))/gi;
  let totalMinutes = 0;
  let matchCount = 0;
  let m: RegExpExecArray | null;
  while ((m = durationRegex.exec(primaryBranch)) !== null) {
    if (m[1]) {
      const hrs = Number.parseFloat(m[1]);
      const mins = m[2] ? Number.parseInt(m[2], 10) : 0;
      totalMinutes += Math.round(hrs * 60 + mins);
      matchCount++;
    } else if (m[3]) {
      totalMinutes += Number.parseInt(m[3], 10);
      matchCount++;
    }
  }

  if (matchCount > 0 && totalMinutes > 0 && totalMinutes <= 600) {
    // If both train/bus and walking appear in a compound note, prefer transit/bus over walk
    if (matchCount > 1 && mode === 'walk' && /急行|JR|線|鐵道|電車|地鐵|地鉄/i.test(primaryBranch)) {
      mode = 'transit';
    }
    return { minutes: totalMinutes, mode };
  }

  return null;
}

/**
 * Computes straight-line distance in kilometers between two lat/lon points (Haversine).
 */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Japan-calibrated travel duration estimator from straight-line distance.
 */
export function estimateTravelBetweenCoords(
  a: GeoPoint,
  b: GeoPoint
): { minutes: number; distanceKm: number; mode: TravelMode } {
  const distanceKm = haversineKm(a, b);
  if (distanceKm < 0.08) {
    return { minutes: 2, distanceKm: Number(distanceKm.toFixed(2)), mode: 'walk' };
  }
  if (distanceKm <= 1.2) {
    const walkMins = Math.max(3, Math.round(((distanceKm * 1.35) / 4.5) * 60));
    return { minutes: walkMins, distanceKm: Number(distanceKm.toFixed(1)), mode: 'walk' };
  }
  if (distanceKm <= 25) {
    const transitMins = Math.round(10 + ((distanceKm * 1.25) / 28) * 60);
    return { minutes: transitMins, distanceKm: Number(distanceKm.toFixed(1)), mode: 'transit' };
  }
  if (distanceKm <= 90) {
    const expressMins = Math.round(15 + ((distanceKm * 1.2) / 60) * 60);
    return { minutes: expressMins, distanceKm: Number(distanceKm.toFixed(1)), mode: 'transit' };
  }
  const shinkansenMins = Math.round(20 + ((distanceKm * 1.15) / 120) * 60);
  return {
    minutes: shinkansenMins,
    distanceKm: Number(distanceKm.toFixed(0)),
    mode: 'shinkansen',
  };
}

/**
 * Resolves offline coordinates for any text/item via explicit coords, Google Maps URL coords,
 * or the built-in Japan landmark table.
 */
export function resolveKnownCoords(
  input:
    | string
    | Pick<ItineraryItem, 'coords' | 'mapsUrl' | 'mapsQuery' | 'jpName' | 'title' | 'area'>
): GeoPoint | null {
  if (typeof input !== 'string') {
    if (input.coords && Number.isFinite(input.coords.lat) && Number.isFinite(input.coords.lon)) {
      return input.coords;
    }
    if (input.mapsUrl) {
      const m =
        input.mapsUrl.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ??
        input.mapsUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
      if (m) {
        const lat = Number.parseFloat(m[1]);
        const lon = Number.parseFloat(m[2]);
        if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon };
      }
    }

    // Check fields in strict destination-first priority so "A → B" transit cards
    // resolve to their arrival/destination point B rather than departure A.
    const extractAfterArrow = (text?: string): string | undefined => {
      if (!text) return undefined;
      const parts = text.split(/→|->|➡/);
      return parts.length > 1 ? parts[parts.length - 1].trim() : undefined;
    };

    const candidates = [
      input.mapsQuery,
      extractAfterArrow(input.jpName),
      extractAfterArrow(input.title),
      input.jpName,
      input.title,
      extractAfterArrow(input.area),
      input.area,
    ];

    for (const candidate of candidates) {
      if (!candidate?.trim()) continue;
      const found = resolveKnownCoords(candidate);
      if (found) return found;
    }
    return null;
  }

  const trimmed = input.trim();
  if (!trimmed) return null;

  // Check localStorage geocode cache first
  const cached = readGeocodeCache()[trimmed.toLowerCase()];
  if (cached) return cached;

  for (const entry of KNOWN_JAPAN_COORDS) {
    if (entry.pattern.test(trimmed)) {
      return entry.point;
    }
  }
  return null;
}

export interface LegTravelEstimate {
  minutes: number;
  mode: TravelMode;
  source: 'manual' | 'note' | 'coords';
  distanceKm?: number;
}

export function isPreFlightHongKongLeg(fromItem: ItineraryItem, toItem: ItineraryItem): boolean {
  const fromArea = (fromItem.area ?? '').trim();
  return /^香港$/i.test(fromArea) && /成田|羽田|東京|nrt|hnd/i.test(`${toItem.title} ${toItem.area ?? ''}`);
}

/**
 * 3-Layer Travel Time Resolver for Stop A -> Stop B:
 * 1. Manual user override on Stop A (`travelMinutesToNext`)
 * 2. Parsed duration from Stop B's `transitNote`
 * 3. Offline coordinate Haversine + Japan transit speed model
 */
export function resolveLegEstimate(
  fromItem: ItineraryItem,
  toItem: ItineraryItem
): LegTravelEstimate | null {
  if (fromItem.travelMinutesToNext && fromItem.travelMinutesToNext > 0) {
    return {
      minutes: Math.round(fromItem.travelMinutesToNext),
      mode: fromItem.travelModeToNext ?? 'transit',
      source: 'manual',
    };
  }

  // Skip cross-country Hong Kong airport bus -> international flight leg
  if (isPreFlightHongKongLeg(fromItem, toItem)) {
    return null;
  }

  const fromNote = parseMinutesFromTransitNote(toItem.transitNote);
  if (fromNote) {
    return {
      minutes: fromNote.minutes,
      mode: fromItem.travelModeToNext ?? fromNote.mode,
      source: 'note',
    };
  }

  const a = resolveKnownCoords(fromItem);
  const b = resolveKnownCoords(toItem);
  if (a && b) {
    const est = estimateTravelBetweenCoords(a, b);
    return {
      minutes: est.minutes,
      mode: fromItem.travelModeToNext ?? est.mode,
      source: 'coords',
      distanceKm: est.distanceKm,
    };
  }

  return null;
}

function readGeocodeCache(): Record<string, GeoPoint> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GEOCODE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, GeoPoint>) : {};
  } catch {
    return {};
  }
}

function writeGeocodeCache(key: string, point: GeoPoint): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readGeocodeCache();
    map[key.toLowerCase()] = point;
    window.localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota
  }
}

/**
 * Free, zero-API-key geocoder for Japan places via OpenStreetMap Nominatim (cached locally).
 */
export async function geocodeJapanPlace(
  query: string,
  knownPoint?: GeoPoint | null
): Promise<GeoPoint | null> {
  if (knownPoint) return knownPoint;
  const offline = resolveKnownCoords(query);
  if (offline) return offline;

  const trimmed = query.trim();
  if (!trimmed) return null;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=jp&q=${encodeURIComponent(trimmed)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as { lat?: string; lon?: string }[];
    const first = rows[0];
    if (!first?.lat || !first?.lon) return null;
    const point = {
      lat: Number.parseFloat(first.lat),
      lon: Number.parseFloat(first.lon),
    };
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return null;
    writeGeocodeCache(trimmed, point);
    return point;
  } catch {
    return null;
  }
}

/**
 * Automatically geocodes any uncached Japan itinerary stops in the background
 * so newly added places automatically display estimated travel times without manual input.
 */
export async function autoEstimateMissingLegs(
  items: ItineraryItem[]
): Promise<Record<string, LegTravelEstimate>> {
  const resolved: Record<string, LegTravelEstimate> = {};

  for (let i = 0; i < items.length - 1; i++) {
    const fromItem = items[i];
    const toItem = items[i + 1];
    if (fromItem.category === 'note' || toItem.category === 'note') continue;
    if (isPreFlightHongKongLeg(fromItem, toItem)) continue;

    // Skip if already synchronously resolved
    if (resolveLegEstimate(fromItem, toItem)) continue;

    const queryA = fromItem.mapsQuery?.trim() || fromItem.jpName?.trim() || fromItem.title.trim();
    const queryB = toItem.mapsQuery?.trim() || toItem.jpName?.trim() || toItem.title.trim();

    const ptA = resolveKnownCoords(fromItem) ?? (await geocodeJapanPlace(queryA));
    const ptB = resolveKnownCoords(toItem) ?? (await geocodeJapanPlace(queryB));

    if (ptA && ptB) {
      const est = estimateTravelBetweenCoords(ptA, ptB);
      resolved[fromItem.id] = {
        minutes: est.minutes,
        mode: fromItem.travelModeToNext ?? est.mode,
        source: 'coords',
        distanceKm: est.distanceKm,
      };
    }
  }

  return resolved;
}

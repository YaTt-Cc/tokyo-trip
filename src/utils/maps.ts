import type { DayPlan, ItineraryItem } from '../types/trip';

export interface ParsedMapsPaste {
  title?: string;
  mapsUrl?: string;
  mapsQuery?: string;
  coords?: { lat: number; lon: number };
}

const URL_REGEX = /https?:\/\/[^\s]+/i;

/**
 * Parses text copied directly from Google Maps "Share -> Copy" on iOS / Android / Desktop.
 * Examples:
 *   "成田東武ホテルエアポート\nhttps://maps.app.goo.gl/abc123"
 *   "https://www.google.com/maps/place/Tokyo+Skytree/@35.7100627,139.8107004,17z/..."
 *   "https://maps.app.goo.gl/dHYGFZbUzjgiTd5H9?g_st=ic"
 */
export function parseGoogleMapsShare(rawInput: string): ParsedMapsPaste {
  const trimmed = rawInput.trim();
  if (!trimmed) return {};

  const urlMatch = trimmed.match(URL_REGEX);
  const mapsUrl = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : undefined;

  // Extract human-readable text before/around the URL (e.g. iOS Google Maps share copies "Place Name\nhttps://...")
  let textWithoutUrl = mapsUrl ? trimmed.replace(mapsUrl, '').trim() : trimmed;
  textWithoutUrl = textWithoutUrl
    .replace(/^[\s·\-–—•]+|[\s·\-–—•]+$/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^google\s*maps$/i.test(line))
    .join(' ');

  let extractedName = textWithoutUrl || undefined;
  let coords: { lat: number; lon: number } | undefined;

  if (mapsUrl) {
    // Parse place name from /maps/place/<EncodedName>/
    const placeMatch = mapsUrl.match(/\/maps\/place\/([^/@?]+)/i);
    if (placeMatch?.[1] && !extractedName) {
      try {
        extractedName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));
      } catch {
        extractedName = placeMatch[1].replace(/\+/g, ' ');
      }
    }

    // Parse query param ?q=... or ?query=...
    try {
      const parsed = new URL(mapsUrl);
      const q = parsed.searchParams.get('q') || parsed.searchParams.get('query');
      if (q && !extractedName) {
        extractedName = q;
      }
    } catch {
      // ignore malformed URL
    }

    // Parse coordinates from @lat,lon or !3dlat!4dlon
    const atCoords = mapsUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const bangCoords = mapsUrl.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    const coordMatch = bangCoords ?? atCoords;
    if (coordMatch) {
      const lat = Number.parseFloat(coordMatch[1]);
      const lon = Number.parseFloat(coordMatch[2]);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        coords = { lat, lon };
      }
    }
  }

  return {
    title: extractedName,
    mapsUrl,
    mapsQuery: extractedName || (coords ? `${coords.lat},${coords.lon}` : undefined),
    coords,
  };
}

const GOOGLE_MAPS_QUERY_FIXUPS: { pattern: RegExp; replacement: string }[] = [
  { pattern: /^(?:mt\.?\s*omuro|大室山|大室山リフト)$/i, replacement: '大室山登山リフト 静岡県伊東市池672-2' },
  { pattern: /^城崎海岸$/i, replacement: '城ヶ崎海岸 門脇つり橋 静岡県伊東市' },
  { pattern: /^nagano\s*sta\.?$/i, replacement: '長野駅' },
  { pattern: /^長野知豪酒店$/i, replacement: 'チサン グランド 長野' },
  { pattern: /^hoshino\s*hot\s*spring$/i, replacement: '星野温泉 トンボの湯 軽井沢' },
  { pattern: /^kumoba\s*pond$/i, replacement: '雲場池 長野県軽井沢町' },
  { pattern: /^netsunoyu,\s*kusatsu$/i, replacement: '熱乃湯 群馬県草津町' },
];

function normalizeGoogleMapsQuery(raw: string): string {
  const trimmed = raw.trim();
  for (const rule of GOOGLE_MAPS_QUERY_FIXUPS) {
    if (rule.pattern.test(trimmed)) return rule.replacement;
  }
  return trimmed;
}

/**
 * Best query string for routing from/to an itinerary item in Google Maps.
 */
export function resolveLocationQuery(item: Pick<ItineraryItem, 'mapsQuery' | 'jpName' | 'title' | 'area'>): string {
  if (item.mapsQuery?.trim()) return normalizeGoogleMapsQuery(item.mapsQuery);
  if (item.jpName?.trim()) return normalizeGoogleMapsQuery(item.jpName);
  if (item.area?.trim()) return `${item.title} ${item.area}`.trim();
  return normalizeGoogleMapsQuery(item.title);
}

/**
 * Direct place link: prefers saved exact Google Maps URL (e.g. maps.app.goo.gl pin),
 * falling back to Google Maps universal search URL.
 */
export function buildPlaceLink(item: Pick<ItineraryItem, 'mapsUrl' | 'mapsQuery' | 'jpName' | 'title' | 'area'>): string {
  if (item.mapsUrl?.trim()) return item.mapsUrl.trim();
  const q = resolveLocationQuery(item);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

/**
 * Automatic station-to-station Google Maps public transit directions URL.
 */
export function buildTransitDirectionsUrl(
  origin: Pick<ItineraryItem, 'mapsQuery' | 'jpName' | 'title' | 'area'>,
  destination: Pick<ItineraryItem, 'mapsQuery' | 'jpName' | 'title' | 'area'>
): string {
  const from = resolveLocationQuery(origin);
  const to = resolveLocationQuery(destination);
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}&travelmode=transit`;
}

/**
 * One-tap "Return to Tonight's Hotel" transit link.
 * Omitting `origin` tells Google Maps mobile app to start from the user's current GPS position.
 */
export function buildReturnToHotelUrl(day: DayPlan): {
  directionsUrl: string | null;
  pinUrl: string | null;
} {
  const addressOrName = [day.hotelAddressJp, day.hotelName]
    .map((s) => s?.trim())
    .find((s) => s && !s.includes('待貼上') && !s.includes('可貼上'));

  const pinUrl = day.hotelMapsUrl?.trim() || null;

  if (addressOrName) {
    return {
      directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addressOrName)}&travelmode=transit`,
      pinUrl:
        pinUrl ??
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressOrName)}`,
    };
  }

  return {
    directionsUrl: pinUrl,
    pinUrl,
  };
}

/**
 * Formats a clean Cantonese/Markdown summary of a single day for sharing on WhatsApp
 * or pasting back into chat when refining plans.
 */
export function formatDaySummaryText(day: DayPlan): string {
  const lines: string[] = [
    `【Day ${day.dayNumber} · ${day.date}（${day.weekdayLabel}）${day.region}】`,
  ];

  if (day.hotelName) {
    const hotelLink = day.hotelMapsUrl ? ` (${day.hotelMapsUrl})` : '';
    lines.push(`住宿：${day.hotelName}${hotelLink}`);
  }

  day.items.forEach((item) => {
    const timePart = item.endTime ? `${item.time}–${item.endTime}` : item.time;
    const linkPart = item.mapsUrl ? ` ${item.mapsUrl}` : '';
    const notePart = item.notes ? `｜${item.notes}` : '';
    lines.push(`- ${timePart} ${item.title}${linkPart}${notePart}`);
  });

  return lines.join('\n');
}

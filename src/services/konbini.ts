export type KonbiniBrand = 'all' | 'seven' | 'lawson' | 'familymart' | 'newdays';
export type KonbiniRegion = 'jp' | 'hk';

export interface KonbiniBrandConfig {
  id: KonbiniBrand;
  label: string;
  sublabel: string;
  tagClass: string;
  jpQuery: string;
  hkQuery: string;
}

export const KONBINI_BRANDS: KonbiniBrandConfig[] = [
  {
    id: 'seven',
    label: '7-Eleven',
    sublabel: 'ATM 撳錢・飯糰・宵夜',
    tagClass: 'tag--accent',
    jpQuery: 'セブンイレブン',
    hkQuery: '7-Eleven',
  },
  {
    id: 'lawson',
    label: 'Lawson',
    sublabel: 'L-Chiki 炸雞・甜品',
    tagClass: 'tag--indigo',
    jpQuery: 'ローソン',
    hkQuery: 'Lawson',
  },
  {
    id: 'familymart',
    label: 'FamilyMart',
    sublabel: 'Famichiki・人氣襪仔',
    tagClass: 'tag--pine',
    jpQuery: 'ファミリーマート',
    hkQuery: 'FamilyMart',
  },
  {
    id: 'newdays',
    label: 'NewDays',
    sublabel: 'JR 車站內便利店',
    tagClass: 'tag--ochre',
    jpQuery: 'NewDays',
    hkQuery: 'OK便利店',
  },
];

function getBrandQuery(brand: KonbiniBrand, region: KonbiniRegion): string {
  if (brand === 'all') {
    return region === 'jp' ? 'コンビニ' : '便利店';
  }
  const found = KONBINI_BRANDS.find((b) => b.id === brand);
  if (!found) return region === 'jp' ? 'コンビニ' : '便利店';
  return region === 'jp' ? found.jpQuery : found.hkQuery;
}

/**
 * Builds a universal Google Maps search URL that works reliably on iOS Google Maps App,
 * Android Google Maps App, and Desktop browsers:
 * - Current GPS mode (no anchor): omits location so Google Maps searches around the phone's live blue dot.
 * - Hotel / Stop anchor mode: combines anchor name/address + brand keyword so iOS Google Maps
 *   locks onto that exact Japanese hotel/station even when opened while still in Hong Kong.
 */
export function buildKonbiniGoogleMapsUrl(params: {
  brand: KonbiniBrand;
  mode: 'gps' | 'anchor';
  region: KonbiniRegion;
  anchorQuery?: string;
}): string {
  const { brand, mode, region, anchorQuery } = params;
  const effectiveRegion: KonbiniRegion = mode === 'anchor' ? 'jp' : region;
  const brandKeyword = getBrandQuery(brand, effectiveRegion);

  if (mode === 'anchor' && anchorQuery?.trim()) {
    const combined = `${anchorQuery.trim()} ${brandKeyword}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(combined)}`;
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(brandKeyword)}`;
}

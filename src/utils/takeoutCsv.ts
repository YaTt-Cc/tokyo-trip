import type { FoodSpot } from '../types/trip';
import { parseGoogleMapsShare } from './maps';

export const FOOD_AREAS = [
  '東京',
  '伊豆・熱海',
  '輕井澤',
  '長野',
  '草津溫泉',
  '成田',
  '其他',
] as const;

export const FOOD_CUISINES = [
  '拉麵',
  '壽司・刺身',
  '海鮮・丼',
  '燒肉・牛舌',
  '蕎麥・烏冬',
  '居酒屋・串燒',
  'Cafe・甜品',
  '洋食・漢堡',
  '其他',
] as const;

export function inferFoodArea(text: string): string {
  const lower = text.toLowerCase();
  if (/伊豆|伊東|熱海|城崎|城ヶ崎|大室山|atami|ito|izu/.test(lower)) return '伊豆・熱海';
  if (/輕井澤|軽井沢|星野|雲場池|高崎|karuizawa|takasaki/.test(lower)) return '輕井澤';
  if (/長野|地獄谷|雪猴|戶隱|戸隠|善光寺|nagano|yamanouchi/.test(lower)) return '長野';
  if (/草津|湯畑|群馬|kusatsu|yubatake/.test(lower)) return '草津溫泉';
  if (/成田|narita/.test(lower)) return '成田';
  return '東京';
}

export function inferFoodCuisine(text: string): string {
  const lower = text.toLowerCase();
  if (/拉麵|拉面|ラーメン|ramen|沾麵|つけ麺/.test(lower)) return '拉麵';
  if (/壽司|寿司|すし|sushi|刺身|omakase/.test(lower)) return '壽司・刺身';
  if (/海鮮|丼|どんぶり|donburi|鰻|うなぎ|unagi/.test(lower)) return '海鮮・丼';
  if (/牛舌|牛タン|燒肉|焼肉|yakiniku|和牛|wagyu|壽喜燒|すき焼き|涮鍋|しゃぶ/.test(lower)) {
    return '燒肉・牛舌';
  }
  if (/蕎麥|そば|soba|烏冬|うどん|udon/.test(lower)) return '蕎麥・烏冬';
  if (/居酒屋|串燒|燒鳥|焼鳥|yakitori|izakaya|關東煮|おでん/.test(lower)) {
    return '居酒屋・串燒';
  }
  if (/cafe|coffee|咖啡|珈琲|茶|抹茶|hojicha|焙茶|甜品|蛋糕|布丁|麵包|bakery|sweets|饅頭/.test(lower)) {
    return 'Cafe・甜品';
  }
  if (/漢堡|burger|洋食|豬扒|とんかつ|tonkatsu|蛋包飯|pizza|pasta/.test(lower)) {
    return '洋食・漢堡';
  }
  return '其他';
}

/**
 * RFC-4180 compliant CSV parser handling UTF-8 BOM, quoted fields,
 * escaped double-quotes (""), and embedded newlines.
 */
export function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(field.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(field.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      field = '';
    } else {
      field += ch;
    }
  }

  currentRow.push(field.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

export type CsvEntryKind = 'food' | 'hotel' | 'place';

export interface ParsedFoodDraft {
  name: string;
  area: string;
  cuisine: string;
  tags: string[];
  mapsUrl?: string;
  notes?: string;
  isRainBackup: boolean;
  kind: CsvEntryKind;
}

export function classifyCsvEntryKind(
  title: string,
  notes: string,
  tags: string[]
): CsvEntryKind {
  const joinedTags = tags.join(' ').toLowerCase();
  const signal = `${title} ${notes}`.toLowerCase();

  if (/酒店|旅館|住宿|hotel|inn|guest\s?house|ryokan|hostel|futabaya/.test(`${joinedTags} ${signal}`)) {
    return 'hotel';
  }
  if (/食物|餐廳|美食|food|restaurant/.test(joinedTags)) {
    return 'food';
  }
  if (
    /ramen|拉麵|sushi|壽司|yakiniku|燒肉|gyutan|牛舌|udon|烏冬|soba|蕎麥|osobar|bakery|sawamura|brasserie|crepe|shokudo|食堂|brewery|oden|關東煮|luncheonette|だんご|糰子|maguro|鮪|鰻魚|kikuya|磯一|greekee|cafe|coffee|咖啡|居酒屋|餐廳/.test(
      signal
    )
  ) {
    return 'food';
  }
  return 'place';
}

/**
 * Parses a Google Takeout "Saved" CSV file:
 * Standard headers: Title, Note, URL, Tags, Comment (or localized equivalents).
 */
export function parseGoogleTakeoutCsv(csvText: string): ParsedFoodDraft[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const titleIdx = headers.findIndex((h) => ['title', 'name', '標題', '名稱', 'タイトル'].includes(h));
  const noteIdx = headers.findIndex((h) => ['note', 'notes', '備註', 'メモ'].includes(h));
  const urlIdx = headers.findIndex((h) => ['url', 'link', '連結', '網址'].includes(h));
  const tagsIdx = headers.findIndex((h) => ['tags', 'tag', '標籤', 'タグ'].includes(h));
  const commentIdx = headers.findIndex((h) => ['comment', 'comments', '評論', 'コメント'].includes(h));

  const effectiveTitleIdx = titleIdx >= 0 ? titleIdx : 0;
  const effectiveUrlIdx = urlIdx >= 0 ? urlIdx : 2;

  const drafts: ParsedFoodDraft[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rawTitle = row[effectiveTitleIdx]?.trim() ?? '';
    const rawUrl = effectiveUrlIdx >= 0 ? row[effectiveUrlIdx]?.trim() : '';
    const rawNote = noteIdx >= 0 ? row[noteIdx]?.trim() : '';
    const rawComment = commentIdx >= 0 ? row[commentIdx]?.trim() : '';
    const rawTags = tagsIdx >= 0 ? row[tagsIdx]?.trim() : '';

    if (!rawTitle && !rawUrl) continue;

    const combinedNotes = [rawNote, rawComment].filter(Boolean).join(' · ') || undefined;
    const tagList = rawTags
      ? rawTags
          .split(/[|,;、]+/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const signalText = `${rawTitle} ${combinedNotes ?? ''} ${tagList.join(' ')}`;
    const isRainBackup = /雨|rain|室內|商場|百貨|地下街|yaechika|cafe|車站/i.test(signalText);
    const kind = classifyCsvEntryKind(rawTitle, combinedNotes ?? '', tagList);

    drafts.push({
      name: rawTitle || parseGoogleMapsShare(rawUrl).title || '未命名地點',
      area: inferFoodArea(signalText),
      cuisine: inferFoodCuisine(signalText),
      tags: tagList,
      mapsUrl: rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : undefined,
      notes: combinedNotes,
      isRainBackup,
      kind,
    });
  }

  return drafts;
}

/**
 * Parses pasted multi-line text containing Google Maps share links or restaurant names.
 * Supports patterns like:
 *   "AFURI 原宿 https://maps.app.goo.gl/xxx"
 *   or two consecutive lines:
 *   "AFURI 原宿"
 *   "https://maps.app.goo.gl/xxx"
 */
export function parseBatchMapsPaste(rawText: string): ParsedFoodDraft[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  // If it looks like CSV with a header row, route to CSV parser
  if (lines.length >= 2 && /title|name|標題|名稱/i.test(lines[0]) && lines[0].includes(',')) {
    const csvResult = parseGoogleTakeoutCsv(rawText);
    if (csvResult.length > 0) return csvResult;
  }

  const drafts: ParsedFoodDraft[] = [];
  let pendingTitle: string | null = null;

  for (const line of lines) {
    const hasUrl = /https?:\/\//i.test(line);
    if (!hasUrl) {
      if (pendingTitle) {
        drafts.push({
          name: pendingTitle,
          area: inferFoodArea(pendingTitle),
          cuisine: inferFoodCuisine(pendingTitle),
          tags: [],
          isRainBackup: /雨|室內|cafe/i.test(pendingTitle),
          kind: classifyCsvEntryKind(pendingTitle, '', []),
        });
      }
      pendingTitle = line.replace(/^[-•*]\s*/, '');
      continue;
    }

    const parsed = parseGoogleMapsShare(line);
    const name = parsed.title || pendingTitle || '未命名餐廳';
    pendingTitle = null;
    drafts.push({
      name,
      area: inferFoodArea(name),
      cuisine: inferFoodCuisine(name),
      tags: [],
      mapsUrl: parsed.mapsUrl,
      isRainBackup: /雨|室內|cafe/i.test(name),
      kind: classifyCsvEntryKind(name, '', []),
    });
  }

  if (pendingTitle) {
    drafts.push({
      name: pendingTitle,
      area: inferFoodArea(pendingTitle),
      cuisine: inferFoodCuisine(pendingTitle),
      tags: [],
      isRainBackup: /雨|室內|cafe/i.test(pendingTitle),
      kind: classifyCsvEntryKind(pendingTitle, '', []),
    });
  }

  return drafts;
}

/**
 * Deduplicates incoming drafts against existing FoodSpots (by normalized URL or name).
 */
export function convertDraftsToNewSpots(
  drafts: ParsedFoodDraft[],
  existing: FoodSpot[]
): { newSpots: FoodSpot[]; skippedCount: number } {
  const existingUrls = new Set(
    existing.map((s) => s.mapsUrl?.trim().toLowerCase()).filter(Boolean)
  );
  const existingNames = new Set(existing.map((s) => s.name.trim().toLowerCase()));

  const newSpots: FoodSpot[] = [];
  let skippedCount = 0;

  drafts.forEach((d, idx) => {
    const urlKey = d.mapsUrl?.trim().toLowerCase();
    const nameKey = d.name.trim().toLowerCase();

    if ((urlKey && existingUrls.has(urlKey)) || existingNames.has(nameKey)) {
      skippedCount++;
      return;
    }

    if (urlKey) existingUrls.add(urlKey);
    existingNames.add(nameKey);

    newSpots.push({
      id: `food_${Date.now().toString(36)}_${idx}`,
      name: d.name,
      area: d.area,
      cuisine: d.cuisine,
      tags: d.tags,
      mapsUrl: d.mapsUrl,
      notes: d.notes,
      votes: [],
      isRainBackup: d.isRainBackup,
      status: 'pocket',
    });
  });

  return { newSpots, skippedCount };
}

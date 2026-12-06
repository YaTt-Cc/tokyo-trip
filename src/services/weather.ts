export interface HourlyForecastPoint {
  hourLabel: string; // e.g. "09:00"
  tempC: number;
  precipProb: number;
  weatherCode: number;
  windKmh: number;
}

export interface DayWeatherReport {
  dateUsed: string;
  isExactTripDate: boolean;
  source: 'JMA' | 'Open-Meteo';
  locationLabel: string;
  tempMax: number;
  tempMin: number;
  precipProbMax: number;
  weatherCode: number;
  hourly: HourlyForecastPoint[];
  fetchedAt: string;
}

const CACHE_PREFIX = 'tokyo_note_weather_v1_';
const CACHE_TTL_MS = 15 * 60 * 1000;

interface OpenMeteoResponse {
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: (number | null)[];
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: (number | null)[];
    weather_code?: number[];
    wind_speed_10m?: number[];
  };
}

export function describeWmoCode(code: number): {
  label: string;
  kind: 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
} {
  if (code === 0) return { label: '晴朗', kind: 'clear' };
  if (code === 1 || code === 2) return { label: '晴時多雲', kind: 'partly' };
  if (code === 3) return { label: '多雲轉陰', kind: 'cloudy' };
  if (code === 45 || code === 48) return { label: '有霧', kind: 'fog' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: '有雨', kind: 'rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { label: '降雪', kind: 'snow' };
  }
  if (code >= 95) return { label: '雷雨', kind: 'storm' };
  return { label: '多雲', kind: 'cloudy' };
}

function extractDayReport(
  data: OpenMeteoResponse,
  targetDate: string,
  source: 'JMA' | 'Open-Meteo',
  locationLabel: string
): DayWeatherReport | null {
  const dailyTimes = data.daily?.time ?? [];
  if (dailyTimes.length === 0) return null;

  let dayIdx = dailyTimes.indexOf(targetDate);
  const isExactTripDate = dayIdx !== -1;
  if (dayIdx === -1) {
    dayIdx = 0; // fallback to today's live regional weather
  }

  const dateUsed = dailyTimes[dayIdx];
  const tempMax = Math.round(data.daily?.temperature_2m_max?.[dayIdx] ?? 0);
  const tempMin = Math.round(data.daily?.temperature_2m_min?.[dayIdx] ?? 0);
  const precipProbMax = Math.round(data.daily?.precipitation_probability_max?.[dayIdx] ?? 0);
  const weatherCode = data.daily?.weather_code?.[dayIdx] ?? 0;

  const hourlyTimes = data.hourly?.time ?? [];
  const hourly: HourlyForecastPoint[] = [];

  for (let i = 0; i < hourlyTimes.length; i++) {
    const stamp = hourlyTimes[i];
    if (!stamp.startsWith(dateUsed)) continue;
    const hourStr = stamp.slice(11, 16); // "HH:mm"
    const hourNum = Number.parseInt(hourStr.slice(0, 2), 10);
    // Focus on active travel hours 06:00 - 23:00
    if (hourNum < 6 || hourNum > 23) continue;

    hourly.push({
      hourLabel: hourStr,
      tempC: Math.round(data.hourly?.temperature_2m?.[i] ?? tempMax),
      precipProb: Math.round(data.hourly?.precipitation_probability?.[i] ?? 0),
      weatherCode: data.hourly?.weather_code?.[i] ?? weatherCode,
      windKmh: Math.round(data.hourly?.wind_speed_10m?.[i] ?? 0),
    });
  }

  return {
    dateUsed,
    isExactTripDate,
    source,
    locationLabel,
    tempMax,
    tempMin,
    precipProbMax,
    weatherCode,
    hourly,
    fetchedAt: new Date().toISOString(),
  };
}

function readCache(cacheKey: string): DayWeatherReport | null {
  try {
    const raw = window.localStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DayWeatherReport;
    const age = Date.now() - new Date(parsed.fetchedAt).getTime();
    if (age < CACHE_TTL_MS) return parsed;
    return null;
  } catch {
    return null;
  }
}

function readStaleCache(cacheKey: string): DayWeatherReport | null {
  try {
    const raw = window.localStorage.getItem(cacheKey);
    if (!raw) return null;
    return JSON.parse(raw) as DayWeatherReport;
  } catch {
    return null;
  }
}

function writeCache(cacheKey: string, report: DayWeatherReport): void {
  try {
    window.localStorage.setItem(cacheKey, JSON.stringify(report));
  } catch {
    // ignore cache quota issues
  }
}

export async function fetchDayWeather(params: {
  lat: number;
  lon: number;
  targetDate: string;
  locationLabel: string;
  forceRefresh?: boolean;
}): Promise<DayWeatherReport> {
  const { lat, lon, targetDate, locationLabel, forceRefresh = false } = params;
  const cacheKey = `${CACHE_PREFIX}${lat.toFixed(2)}_${lon.toFixed(2)}_${targetDate}`;

  if (!forceRefresh) {
    const cached = readCache(cacheKey);
    if (cached) return cached;
  }

  const baseQuery = `latitude=${lat}&longitude=${lon}&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTokyo`;

  try {
    // 1. Prefer official Japan Meteorological Agency (JMA) model via Open-Meteo
    const jmaRes = await fetch(`https://api.open-meteo.com/v1/jma?${baseQuery}`);
    if (jmaRes.ok) {
      const jmaData = (await jmaRes.json()) as OpenMeteoResponse;
      const jmaReport = extractDayReport(jmaData, targetDate, 'JMA', locationLabel);
      if (jmaReport && jmaReport.isExactTripDate) {
        writeCache(cacheKey, jmaReport);
        return jmaReport;
      }
    }

    // 2. Extended 16-day Open-Meteo forecast (covers full trip horizon cleanly)
    const extRes = await fetch(`https://api.open-meteo.com/v1/forecast?${baseQuery}&forecast_days=16`);
    if (extRes.ok) {
      const extData = (await extRes.json()) as OpenMeteoResponse;
      const extReport = extractDayReport(extData, targetDate, 'Open-Meteo', locationLabel);
      if (extReport) {
        writeCache(cacheKey, extReport);
        return extReport;
      }
    }

    throw new Error('天氣服務暫時無回應');
  } catch (err) {
    const stale = readStaleCache(cacheKey);
    if (stale) return stale;
    throw err;
  }
}

export interface TenkiLinkItem {
  label: string;
  url: string;
  isSpot?: boolean;
}

export const TENKI_DAY_LINKS: Record<string, TenkiLinkItem[]> = {
  '2026-12-11': [
    {
      label: '東京（千代田區）10日預報',
      url: 'https://tenki.jp/forecast/3/16/4410/13101/10days.html',
    },
  ],
  '2026-12-12': [
    {
      label: '大室山登山纜車（景點專用）',
      url: 'https://tenki.jp/leisure/5/25/168/2535/10days.html',
      isSpot: true,
    },
    {
      label: '伊豆（伊東市）10日預報',
      url: 'https://tenki.jp/forecast/5/25/5020/22208/10days.html',
    },
  ],
  '2026-12-13': [
    {
      label: '輕井澤（輕井澤町）10日預報',
      url: 'https://tenki.jp/forecast/3/23/4820/20321/10days.html',
    },
  ],
  '2026-12-14': [
    {
      label: '地獄谷野猿公苑（景點專用）',
      url: 'https://tenki.jp/leisure/3/23/150/4618/10days.html',
      isSpot: true,
    },
    {
      label: '山之內町（地獄谷區域）',
      url: 'https://tenki.jp/forecast/3/23/4810/20561/10days.html',
    },
  ],
  '2026-12-15': [
    {
      label: '草津溫泉 湯畑（景點專用）',
      url: 'https://tenki.jp/leisure/3/13/69/16716/10days.html',
      isSpot: true,
    },
    {
      label: '草津町（區域預報）',
      url: 'https://tenki.jp/forecast/3/13/4220/10426/10days.html',
    },
  ],
  '2026-12-16': [
    {
      label: '東京（千代田區）10日預報',
      url: 'https://tenki.jp/forecast/3/16/4410/13101/10days.html',
    },
  ],
  '2026-12-17': [
    {
      label: '東京（千代田區）10日預報',
      url: 'https://tenki.jp/forecast/3/16/4410/13101/10days.html',
    },
  ],
};

export function getTenkiLinksForDay(targetDate: string, locationLabel: string): TenkiLinkItem[] {
  if (TENKI_DAY_LINKS[targetDate]) {
    return TENKI_DAY_LINKS[targetDate];
  }
  const text = locationLabel.toLowerCase();
  if (/伊東|熱海|伊豆|大室/.test(text)) return TENKI_DAY_LINKS['2026-12-12'];
  if (/輕井澤|軽井沢/.test(text)) return TENKI_DAY_LINKS['2026-12-13'];
  if (/長野|地獄谷|山之內/.test(text)) return TENKI_DAY_LINKS['2026-12-14'];
  if (/草津|湯畑/.test(text)) return TENKI_DAY_LINKS['2026-12-15'];
  return TENKI_DAY_LINKS['2026-12-11'];
}

export const JMA_LINKS = {
  radar: 'https://tenki.jp/radar/',
  forecast: 'https://tenki.jp/forecast/3/16/4410/13101/10days.html',
} as const;

export interface FxRateResult {
  rate: number; // 1 JPY -> HKD
  source: string;
  dateLabel: string;
  fetchedAt: string;
}

const FX_CACHE_KEY = 'tokyo_note_fx_jpy_hkd_v1';
const FX_CACHE_TTL_MS = 60 * 60 * 1000;

export function readCachedFxRate(): FxRateResult | null {
  try {
    const raw = window.localStorage.getItem(FX_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FxRateResult;
  } catch {
    return null;
  }
}

function writeCachedFxRate(res: FxRateResult): void {
  try {
    window.localStorage.setItem(FX_CACHE_KEY, JSON.stringify(res));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchLiveJpyToHkdRate(forceRefresh = false): Promise<FxRateResult> {
  const cached = readCachedFxRate();
  if (!forceRefresh && cached) {
    const age = Date.now() - new Date(cached.fetchedAt).getTime();
    if (age < FX_CACHE_TTL_MS) {
      return cached;
    }
  }

  // Primary: Frankfurter (free, no key, ECB reference rates)
  try {
    const res = await fetch('https://api.frankfurter.dev/v1/latest?base=JPY&symbols=HKD');
    if (res.ok) {
      const data = (await res.json()) as { date?: string; rates?: { HKD?: number } };
      const rate = data.rates?.HKD;
      if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
        const result: FxRateResult = {
          rate,
          source: 'ECB / Frankfurter',
          dateLabel: data.date ?? new Date().toISOString().slice(0, 10),
          fetchedAt: new Date().toISOString(),
        };
        writeCachedFxRate(result);
        return result;
      }
    }
  } catch {
    // Fall through to backup provider
  }

  // Backup: Open ExchangeRate API (free, no key)
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/JPY');
    if (res.ok) {
      const data = (await res.json()) as {
        time_last_update_utc?: string;
        rates?: { HKD?: number };
      };
      const rate = data.rates?.HKD;
      if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
        const result: FxRateResult = {
          rate,
          source: 'Open ER-API',
          dateLabel: new Date().toISOString().slice(0, 10),
          fetchedAt: new Date().toISOString(),
        };
        writeCachedFxRate(result);
        return result;
      }
    }
  } catch {
    // Fall back to stale cache if offline
  }

  if (cached) return cached;
  throw new Error('暫時無法連線取得即時匯率，已沿用手動／預設匯率');
}

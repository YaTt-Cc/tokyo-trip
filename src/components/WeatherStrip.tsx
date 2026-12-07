import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudSnow,
  CloudSun,
  Droplets,
  ExternalLink,
  Radar,
  RefreshCw,
  Sun,
} from 'lucide-react';
import {
  describeWmoCode,
  fetchDayWeather,
  getTenkiLinksForDay,
  type DayWeatherReport,
} from '../services/weather';

interface WeatherStripProps {
  lat: number;
  lon: number;
  targetDate: string;
  locationLabel: string;
}

function WeatherGlyph({ code, size = 18 }: { code: number; size?: number }) {
  const { kind } = describeWmoCode(code);
  switch (kind) {
    case 'clear':
      return <Sun size={size} strokeWidth={1.75} style={{ color: 'var(--ochre)' }} />;
    case 'partly':
      return <CloudSun size={size} strokeWidth={1.75} style={{ color: 'var(--ochre)' }} />;
    case 'fog':
      return <CloudFog size={size} strokeWidth={1.75} style={{ color: 'var(--ink-muted)' }} />;
    case 'rain':
      return <CloudDrizzle size={size} strokeWidth={1.75} style={{ color: 'var(--indigo)' }} />;
    case 'snow':
      return <CloudSnow size={size} strokeWidth={1.75} style={{ color: 'var(--indigo)' }} />;
    case 'storm':
      return <CloudLightning size={size} strokeWidth={1.75} style={{ color: 'var(--accent)' }} />;
    default:
      return <Cloud size={size} strokeWidth={1.75} style={{ color: 'var(--ink-2)' }} />;
  }
}

export function WeatherStrip({ lat, lon, targetDate, locationLabel }: WeatherStripProps) {
  const [report, setReport] = useState<DayWeatherReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const loadWeather = (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    fetchDayWeather({ lat, lon, targetDate, locationLabel, forceRefresh })
      .then((res) => {
        setReport(res);
        setLoading(false);
      })
      .catch(() => {
        setError('暫時未能連線讀取天氣（離線或網路受限），可點擊右方開啟 JMA 雷達');
        setLoading(false);
      });
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchDayWeather({ lat, lon, targetDate, locationLabel })
      .then((res) => {
        if (cancelled) return;
        setReport(res);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError('暫時未能連線讀取天氣，可稍後重試或開 JMA 官方雷達');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lat, lon, targetDate, locationLabel]);

  const desc = report ? describeWmoCode(report.weatherCode) : null;
  const tenkiLinks = getTenkiLinksForDay(targetDate, locationLabel);
  const primaryTenki = tenkiLinks[0];

  return (
    <section className="weather-box" aria-label="即時天氣與 tenki.jp 預報">
      <div className="weather-top">
        <button
          type="button"
          className="weather-summary-btn"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
        >
          {loading && !report ? (
            <span className="weather-loading">正在讀取 {locationLabel} 天氣預報…</span>
          ) : report && desc ? (
            <>
              <WeatherGlyph code={report.weatherCode} size={20} />
              <div className="weather-summary-text">
                <div className="weather-summary-line">
                  <strong className="weather-loc">{report.locationLabel}</strong>
                  <span>{desc.label}</span>
                  <span className="mono weather-range">
                    {report.tempMin}° / {report.tempMax}°C
                  </span>
                </div>
                <div className="weather-subline">
                  <span className="mono" style={{ whiteSpace: 'nowrap' }}>
                    <Droplets size={11} style={{ verticalAlign: '-1px', marginRight: 2 }} />
                    降雨機率 {report.precipProbMax}%
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="mono" style={{ whiteSpace: 'nowrap' }}>
                    {report.source}
                    {report.isExactTripDate ? ` · ${report.dateUsed}` : ` · 實況 ${report.dateUsed}`}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <span className="weather-loading">{error ?? '未有天氣資料'}</span>
          )}
        </button>

        <div className="weather-actions">
          <a
            href={primaryTenki.url}
            target="_blank"
            rel="noopener noreferrer"
            className="radar-link"
            title={`開啟 tenki.jp：${primaryTenki.label}`}
          >
            <Radar size={13} strokeWidth={1.75} />
            <span>tenki.jp</span>
            <ExternalLink size={11} strokeWidth={1.75} />
          </a>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-label={expanded ? '收合逐小時預報與預報連結' : '展開逐小時預報與預報連結'}
            title={expanded ? '收合詳情' : '展開逐小時預報'}
          >
            {expanded ? (
              <ChevronUp size={15} strokeWidth={1.85} />
            ) : (
              <ChevronDown size={15} strokeWidth={1.85} />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="weather-drawer">
          {report && report.hourly.length > 0 && (
            <div className="hourly-strip" role="list" aria-label="逐小時天氣預報">
              {report.hourly.map((pt) => (
                <div key={pt.hourLabel} className="hourly-cell" role="listitem">
                  <span className="hourly-time mono">{pt.hourLabel.slice(0, 2)}h</span>
                  <WeatherGlyph code={pt.weatherCode} size={15} />
                  <span className="hourly-temp mono">{pt.tempC}°</span>
                  <span
                    className={`hourly-rain mono ${pt.precipProb >= 40 ? 'hourly-rain--high' : ''}`}
                  >
                    {pt.precipProb}%
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Dedicated tenki.jp 10-day & attraction forecast links + refresh */}
          <div className="weather-links-bar" aria-label="tenki.jp 當日預報連結">
            {tenkiLinks.map((item) => (
              <a
                key={item.url}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`weather-ext-pill ${item.isSpot ? 'weather-ext-pill--spot' : ''}`}
              >
                <span>{item.label}</span>
                <ExternalLink size={11} strokeWidth={1.75} />
              </a>
            ))}
            <button
              type="button"
              className="weather-refresh-btn"
              onClick={() => loadWeather(true)}
              aria-label="重新整理天氣"
              title="重新整理天氣"
            >
              <RefreshCw size={12} strokeWidth={1.75} className={loading ? 'spin' : ''} />
              <span>更新</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

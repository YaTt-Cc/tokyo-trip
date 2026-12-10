import type {
  DayLuggagePlan,
  LuggageActionMode,
  TripLuggageData,
} from '../types/trip';

export const ECBO_CLOAK_URL = 'https://cloak.ecbo.io/zh-TW';

export const LUGGAGE_MODE_META: Record<
  LuggageActionMode,
  { label: string; shortLabel: string; tagClass: string }
> = {
  'hotel-drop': {
    label: '酒店擺低行李',
    shortLabel: '擺酒店',
    tagClass: 'tag--pine',
  },
  'locker-overnight': {
    label: '儲物櫃過夜（孭背囊）',
    shortLabel: 'Locker 過夜',
    tagClass: 'tag--accent',
  },
  'locker-day': {
    label: '車站儲物櫃暫存',
    shortLabel: 'Locker 暫存',
    tagClass: 'tag--ochre',
  },
  carry: {
    label: '大喼跟身轉酒店',
    shortLabel: '帶喼移動',
    tagClass: 'tag--indigo',
  },
  airport: {
    label: '退房直去機場',
    shortLabel: '直接返港',
    tagClass: 'tag--neutral',
  },
};

export const LOCKER_STATION_PRESETS = [
  { label: '東京站', query: '東京駅' },
  { label: '輕井澤站', query: '軽井沢駅' },
  { label: '新宿站', query: '新宿駅' },
  { label: '長野站', query: '長野駅' },
] as const;

export const TOKYO_EXIT_PRESETS = [
  '八重洲北口 B1',
  '八重洲地下中央口',
  '丸之內地下北口',
  '銀之鈴廣場旁',
  '輕井澤站 南口（Outlet）',
  '輕井澤站 北口',
] as const;

export function buildLockerGoogleMapsUrl(stationQuery: string): string {
  const q = `${stationQuery.trim() || '東京駅'} コインロッカー`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

/**
 * Pre-filled 7-day luggage playbook tailored to the exact 2026-12-11 to 12-17 itinerary.
 */
export function createDefaultLuggageData(): TripLuggageData {
  const dayPlans: Record<string, DayLuggagePlan> = {
    'day-1': {
      dayId: 'day-1',
      mode: 'hotel-drop',
      headline: '直接去日本橋酒店擺低大喼，輕裝逛東京',
      bagType: '大喼 → Almont Inn 日本橋',
      lockerTips:
        '未到 Check-in 時間可直接放 Almont Inn Nihombashi 前台免費寄存，夜晚返嚟先領取入房。',
      steps: [
        {
          id: 'lug-d1-1',
          text: '搭機場巴士到東京站後，直接去 Almont Inn 日本橋擺低大喼',
          done: false,
        },
        {
          id: 'lug-d1-2',
          text: '執定明日去伊東／熱海過夜用嘅輕便背囊（1 晚換洗衣物＋暖包）',
          done: false,
        },
      ],
    },
    'day-2': {
      dayId: 'day-2',
      mode: 'locker-overnight',
      headline: '東京站投幣櫃寄存大喼（過夜）· 孭背囊去伊東熱海',
      bagType: '背囊輕裝 1 晚（大喼留東京站）',
      lockerStation: '東京駅',
      lockerTips:
        '東京站大型 28–30 吋櫃多集中在「八重洲北口 B1 / 八重洲地下中央口 / 丸之內地下北口」。一般投幣櫃過凌晨 00:00 會計第 2 日費用（最多連放 3 日，明朝取件補差額即可）。切記用 Suica 鎖櫃必須用同一張卡開，寄存完即刻用下方表單記低出口＋櫃號！',
      steps: [
        {
          id: 'lug-d2-1',
          text: '朝早退房後，去伊東前將大喼寄存喺東京站投幣儲物櫃',
          done: false,
        },
        {
          id: 'lug-d2-2',
          text: '喺下方記低「東京站出口＋櫃號＋用邊位張 Suica 拍卡」防唔記得',
          done: false,
        },
        {
          id: 'lug-d2-3',
          text: '只孭輕便背囊搭踊子號／新幹線去伊東・熱海玩兩日一夜',
          done: false,
        },
      ],
    },
    'day-3': {
      dayId: 'day-3',
      mode: 'locker-day',
      headline: '東京站攞返大喼 → 輕井澤站 24h Locker 暫存 → 21:15 新幹線返高崎',
      bagType: '大喼轉輕井澤 24h Locker → 深夜返高崎',
      lockerStation: '軽井沢駅',
      lockerTips:
        '⚠️ 因為要睇完 19:30–20:30 高原教會先返車站，必須用「輕井澤站 24 小時投幣儲物櫃（北口 1F 西側等）」，千祈唔好用人工寄存處（17:00 關門）！朝早熱海返東京站記得預留 15–20 分鐘去尋日個出口攞返大喼（過夜需補第 2 日費用）。',
      steps: [
        {
          id: 'lug-d3-1',
          text: '07:00 熱海出發返抵東京站，憑昨日紀錄攞返大喼（並按「已攞返」）',
          done: false,
        },
        {
          id: 'lug-d3-2',
          text: '搭北陸新幹線到輕井澤站，務必擺入「24 小時投幣儲物櫃」（唔好用 17:00 關門嘅人工寄存）並記低位置',
          done: false,
        },
        {
          id: 'lug-d3-3',
          text: '20:35 由高原教會搭的士返輕井澤站攞返大喼，趕 21:15 新幹線返高崎 Hotel Sun（最終 Check-in 22:30）',
          done: false,
        },
      ],
    },
    'day-4': {
      dayId: 'day-4',
      mode: 'hotel-drop',
      headline: '直接去長野站旁酒店擺低大喼，再輕裝去睇雪猴',
      bagType: '大喼 → 長野知豪酒店（站旁）',
      lockerStation: '長野駅',
      lockerTips:
        '長野知豪酒店（チサン グランド 長野）喺長野站善光寺口步行約 5 分鐘，唔洗花錢搵站內儲物櫃，直接行去酒店前台免費寄存大喼，再去東口搭巴士入地獄谷！',
      steps: [
        {
          id: 'lug-d4-1',
          text: '高崎退房帶大喼搭新幹線去長野站',
          done: false,
        },
        {
          id: 'lug-d4-2',
          text: '直接行去長野知豪酒店前台擺低大喼（免搵 Locker）',
          done: false,
        },
        {
          id: 'lug-d4-3',
          text: '輕裝搭長電急行巴士去地獄谷野猿公苑睇馬騮',
          done: false,
        },
      ],
    },
    'day-5': {
      dayId: 'day-5',
      mode: 'carry',
      headline: '長野站／酒店攞埋大喼，帶去草津溫泉旅館',
      bagType: '大喼跟身 → 草津溫泉 ふたばや',
      lockerTips:
        'ふたばや（離湯畑 1 分鐘）Check-in 前及退房後皆可免費寄存大喼（無接駁車）。由草津巴士總站行落旅館係落斜約 8–10 分鐘；若落雪石板路難拉，站外搭起錶的士約 ¥500–¥700（3 分鐘）最舒服。擺低後全日逛湯畑、西之河原及浸溫泉全程兩手空空！',
      steps: [
        {
          id: 'lug-d5-1',
          text: '長野酒店退房帶大喼，搭免費新幹線→JR 吾妻線→JR 巴士上草津',
          done: false,
        },
        {
          id: 'lug-d5-2',
          text: '抵達草津巴士總站後，沿落斜行 8–10 分鐘（或搭起錶的士 ~¥600）送大喼去 ふたばや 免費寄存',
          done: false,
        },
      ],
    },
    'day-6': {
      dayId: 'day-6',
      mode: 'locker-day',
      headline: '草津返東京站擺 Locker 暫存 → 食完牛舌攞返去成田酒店',
      bagType: '大喼放東京站 Locker → 21:24 攞返',
      lockerStation: '東京駅',
      lockerTips:
        '⚠️ 由 ふたばや 去草津巴士總站係「上斜路」且冬季可能有雪，強烈建議退房時請旅館叫的士（~¥500–¥700 / 3 分鐘）去巴士總站！13:30 返抵東京站後，建議擺喺總武線快速（成田機場月台）近丸之內／八重洲地下中央口大型櫃，夜晚食完 19:00 新宿牛舌趕 21:24 JR 會順路好多！',
      steps: [
        {
          id: 'lug-d6-0',
          text: '草津 ふたばや 退房請前台叫起錶的士（~¥600 / 3 分鐘）上斜去草津巴士總站',
          done: false,
        },
        {
          id: 'lug-d6-1',
          text: '草津返抵東京站後，將大喼暫存於站內儲物櫃並記低櫃號',
          done: false,
        },
        {
          id: 'lug-d6-2',
          text: '輕裝去澀谷最後掃貨 ＋ 19:00 食新宿牛舌',
          done: false,
        },
        {
          id: 'lug-d6-3',
          text: '預留時間返東京站攞返大喼，趕搭 21:24 JR 去成田東武酒店',
          done: false,
        },
      ],
    },
    'day-7': {
      dayId: 'day-7',
      mode: 'airport',
      headline: '直接退房帶喼去成田機場返香港（無需寄存）',
      bagType: '大喼直接機場托運',
      lockerTips:
        '成田東武機場酒店退房後搭免費接駁車約 10 分鐘直達航廈，直接 Check-in 托運行李返香港！',
      steps: [
        {
          id: 'lug-d7-1',
          text: '執齊手信與免稅品，酒店退房搭免費接駁車去成田機場托運',
          done: false,
        },
      ],
    },
  };

  return {
    dayPlans,
    activeLockers: [],
  };
}

/**
 * Ensures any document (including older cloud docs) always has a complete 7-day luggage object.
 */
export function getEffectiveLuggageData(raw?: TripLuggageData): TripLuggageData {
  const defaults = createDefaultLuggageData();
  if (!raw) return defaults;
  return {
    dayPlans: {
      ...defaults.dayPlans,
      ...(raw.dayPlans ?? {}),
    },
    activeLockers: Array.isArray(raw.activeLockers) ? raw.activeLockers : [],
  };
}

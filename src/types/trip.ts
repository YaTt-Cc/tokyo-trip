export type TabId = 'itinerary' | 'food' | 'split' | 'shopping' | 'toolkit';

export type SyncMode = 'local' | 'firebase';

export type SyncStatus = 'local' | 'connecting' | 'synced' | 'offline' | 'error';

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  tripRoomId?: string;
}

export interface Traveler {
  id: string;
  name: string;
}

export interface TripMeta {
  title: string;
  issueLabel: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  jpyToHkdRate: number;
  travelers: Traveler[];
  homeBaseName: string;
  homeBaseAddressJp: string;
  docConfirmed: boolean;
}

export type ItineraryCategory =
  | 'transit'
  | 'sightseeing'
  | 'food'
  | 'hotel'
  | 'shopping'
  | 'onsen'
  | 'note';

export type TravelMode = 'transit' | 'walk' | 'bus' | 'shinkansen' | 'taxi';

export interface ItineraryItem {
  id: string;
  time: string; // HH:mm
  endTime?: string;
  title: string;
  jpName?: string;
  area?: string;
  category: ItineraryCategory;
  transitNote?: string;
  mapsQuery?: string;
  mapsUrl?: string;
  coords?: { lat: number; lon: number };
  travelMinutesToNext?: number;
  travelModeToNext?: TravelMode;
  notes?: string;
  costJpy?: number;
  isRainBackup?: boolean;
}

export interface DayPlan {
  id: string;
  dayNumber: number;
  date: string; // YYYY-MM-DD
  weekdayLabel: string;
  region: string;
  weatherCoords?: { lat: number; lon: number; label: string };
  hotelName?: string;
  hotelAddressJp?: string;
  hotelMapsUrl?: string;
  items: ItineraryItem[];
}

export interface FoodSpot {
  id: string;
  name: string;
  jpName?: string;
  area: string;
  cuisine: string;
  tags: string[];
  priceTier?: '$' | '$$' | '$$$';
  mapsUrl?: string;
  notes?: string;
  votes: string[]; // traveler IDs
  isRainBackup: boolean;
  status: 'pocket' | 'scheduled' | 'visited';
  scheduledDayId?: string;
}

export interface ExpenseItem {
  id: string;
  date: string;
  title: string;
  amountJpy: number;
  paidBy: string; // traveler ID
  splitAmong: string[]; // traveler IDs
  category: 'food' | 'transit' | 'hotel' | 'ticket' | 'shopping' | 'other';
  isTaxFree?: boolean;
  notes?: string;
}

export interface SouvenirItem {
  id: string;
  name: string;
  recipient: string;
  shop?: string;
  budgetJpy?: number;
  bought: boolean;
  notes?: string;
}

export type TodoStage = 'before' | 'booking' | 'packing' | 'during';

export interface TodoItem {
  id: string;
  title: string;
  stage: TodoStage;
  assignee?: string; // 'both' | traveler ID
  dueDate?: string; // YYYY-MM-DD
  done: boolean;
  notes?: string;
}

export interface TripBudget {
  totalTripBudgetJpy: number;
  defaultDailyBudgetJpy: number;
  dailyOverridesJpy: Record<string, number>; // keyed by DayPlan.date (YYYY-MM-DD)
  inputCurrency?: 'jpy' | 'hkd';
}

export interface TaxiCard {
  id: string;
  label: string;
  nameJp: string;
  addressJp: string;
  phone?: string;
  noteJp?: string;
}

export interface PhraseCard {
  id: string;
  category: 'dining' | 'transit' | 'shopping' | 'emergency' | 'hotel';
  zhLabel: string;
  jpText: string;
  romaji?: string;
}

export interface FlightInfo {
  id: string;
  direction: 'outbound' | 'inbound';
  date: string;
  flightNo?: string;
  departTime: string;
  arriveTime: string;
  departAirport: string;
  arriveAirport: string;
  terminal?: string;
  notes?: string;
}

export interface ToolkitData {
  flights: FlightInfo[];
  taxiCards: TaxiCard[];
  phraseCards: PhraseCard[];
}

export type LuggageActionMode =
  | 'hotel-drop'
  | 'locker-overnight'
  | 'locker-day'
  | 'carry'
  | 'airport';

export interface LuggageStep {
  id: string;
  text: string;
  done: boolean;
}

export interface DayLuggagePlan {
  dayId: string;
  mode: LuggageActionMode;
  headline: string;
  bagType: string;
  lockerStation?: string;
  lockerTips?: string;
  steps: LuggageStep[];
}

export interface ActiveLockerMemo {
  id: string;
  station: string;
  exitArea: string;
  lockerNumber: string;
  paymentNote: string;
  dailyFeeJpy?: number;
  storedAt: string;
  pickupDayId?: string;
  status: 'stored' | 'picked_up';
  notes?: string;
}

export interface TripLuggageData {
  dayPlans: Record<string, DayLuggagePlan>;
  activeLockers: ActiveLockerMemo[];
}

export interface TripDocument {
  schemaVersion: number;
  updatedAt: string;
  updatedBy: string;
  meta: TripMeta;
  days: DayPlan[];
  foodSpots: FoodSpot[];
  expenses: ExpenseItem[];
  souvenirs: SouvenirItem[];
  budget?: TripBudget;
  todos?: TodoItem[];
  luggage?: TripLuggageData;
  toolkit: ToolkitData;
}

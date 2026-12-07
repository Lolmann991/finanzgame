// Datentypen des Simulationskerns. Der Kern kennt keine Grafik:
// alles hier ist reines JSON und lässt sich speichern und testen.

export type Sector = 'energie' | 'pharma' | 'tech' | 'bau' | 'logistik' | 'handel';

export type EventKind =
  | 'uebernahme'
  | 'gewinnwarnung'
  | 'zahlen'
  | 'zulassung'
  | 'ablehnung'
  | 'staatsauftrag'
  | 'skandal'
  | 'vorstand'
  | 'zins';

export type Activity = 'golf' | 'oper' | 'wein' | 'dinner' | 'kunst';

export interface CompanyDef {
  id: string;
  name: string;
  ticker: string;
  sector: Sector;
  /** Aktien in Millionen */
  shares: number;
  /** Gewinn je Aktie in Dollar */
  eps: number;
  /** faires Kurs-Gewinn-Verhältnis */
  pe: number;
  /** erwartetes Gewinnwachstum pro Jahr */
  growth: number;
  /** typische Tagesschwankung, z. B. 0.02 = 2 % */
  vol: number;
  ceo: string;
  blurb: string;
}

export interface Company extends CompanyDef {
  price: number;
  /** fairer Wert laut Fundamentaldaten */
  fair: number;
  /** Eröffnungskurs des Tages */
  open: number;
  /** Kurse des laufenden Tages, ein Wert pro Tick */
  dayTicks: number[];
  /** Schlusskurse vergangener Tage, höchstens 260 */
  closes: number[];
  /** Ergebnis der letzten Bilanzanalyse */
  analysis: { day: number; value: number } | null;
}

export interface ContactDef {
  id: string;
  name: string;
  role: string;
  org: string;
  sectors: Sector[];
  /** Nur diese Arten von Nachrichten kennt der Kontakt. Leer = alle. */
  kinds: EventKind[];
  likes: Activity;
  /** 0..1, wie verschwiegen der Kontakt ist */
  discretion: number;
  /** 0..1, wie oft seine Tipps stimmen */
  reliability: number;
  relationship: number;
  /** Preis für gekaufte Informationen */
  price: number;
  bio: string;
}

export interface Contact extends ContactDef {
  /** positiv: der Kontakt schuldet dir etwas; negativ: du schuldest ihm */
  favors: number;
  likesKnown: boolean;
  lastMet: number;
  lastAsked: number;
}

export interface MarketEvent {
  id: string;
  kind: EventKind;
  /** null bei marktweiten Ereignissen */
  companyId: string | null;
  impact: number;
  createdDay: number;
  publishDay: number;
  publishTick: number;
  headline: string;
  tipText: string;
  published: boolean;
}

export interface Tip {
  id: string;
  /** null = anonymer Hinweis */
  contactId: string | null;
  /** null = falscher Tipp */
  eventId: string | null;
  companyId: string | null;
  direction: 1 | -1;
  text: string;
  /** 0..100, wie glaubwürdig der Tipp wirkt */
  credibility: number;
  day: number;
  /** Tag, bis zu dem der Tipp spätestens wertlos ist */
  expiresDay: number;
  paid: boolean;
}

export interface Position {
  /** positiv = gekauft, negativ = leerverkauft */
  qty: number;
  avg: number;
}

export type OrderLabel = 'Limit' | 'Stop-Loss' | 'Take-Profit';

export interface Order {
  id: string;
  companyId: string;
  side: 'buy' | 'sell';
  qty: number;
  /** limit: auslösen, wenn der Kurs günstig ist; stop: wenn er sich gegen dich bewegt */
  kind: 'limit' | 'stop';
  label: OrderLabel;
  price: number;
  createdDay: number;
}

export interface Trade {
  day: number;
  tick: number;
  companyId: string;
  /** positiv = Kauf, negativ = Verkauf */
  qty: number;
  price: number;
  reason: string;
}

export interface Mail {
  id: string;
  day: number;
  from: string;
  subject: string;
  body: string;
  read: boolean;
  tipId?: string;
}

export interface NewsItem {
  id: string;
  day: number;
  tick: number;
  text: string;
  companyId: string | null;
  tone: -1 | 0 | 1;
}

export interface SuspicionHit {
  day: number;
  companyId: string;
  amount: number;
  reason: string;
}

export interface Tutorial {
  active: boolean;
  flags: Record<string, boolean>;
  finished: boolean;
}

export interface GameState {
  version: 1;
  seed: number;
  /** Zustand des Zufallsgenerators */
  rng: number;
  day: number;
  tick: number;
  /** Ticks pro Sekunde: 1, 2 oder 4 */
  speed: number;
  paused: boolean;
  cash: number;
  positions: Record<string, Position>;
  orders: Order[];
  trades: Trade[];
  companies: Company[];
  contacts: Contact[];
  events: MarketEvent[];
  tips: Tip[];
  mails: Mail[];
  news: NewsItem[];
  /** 0..100 */
  suspicion: number;
  suspicionLevel: number;
  hits: SuspicionHit[];
  lawyerReadyDay: number;
  appointmentsLeft: number;
  /** Marktstimmung -1 (Panik) bis 1 (Euphorie) */
  sentiment: number;
  tutorial: Tutorial;
  gameOver: { reason: 'bankrott' | 'anklage'; day: number } | null;
  nextId: number;
  startCash: number;
}

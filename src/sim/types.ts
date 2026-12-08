// Datentypen des Simulationskerns. Der Kern kennt keine Grafik:
// alles hier ist reines JSON und lässt sich speichern und testen.

export type Sector = 'energie' | 'pharma' | 'tech' | 'bau' | 'logistik' | 'handel' | 'anleihen' | 'rohstoffe' | 'devisen' | 'krypto';

/** Art des Wertpapiers; Ereignisse, Tipps und Mandate betreffen nur Aktien. */
export type AssetClass = 'aktie' | 'anleihe' | 'rohstoff' | 'waehrung' | 'krypto';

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
  /** fehlt bei Aktien */
  asset?: AssetClass;
  /** jährlicher Kupon bei Anleihen */
  coupon?: number;
  /** Reaktion auf Zinsentscheidungen; ersetzt die Branchenempfindlichkeit */
  rateBeta?: number;
  /** Reaktion auf die Marktstimmung; Gold steigt bei Angst */
  sentBeta?: number;
  /** Nachkommastellen beim Kurs */
  decimals?: number;
  /** Einheit für die Anzeige, z. B. Unze */
  unit?: string;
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
  /** Optionen: auffälliger als Aktien */
  option?: boolean;
}

export interface Mail {
  id: string;
  day: number;
  from: string;
  subject: string;
  body: string;
  read: boolean;
  tipId?: string;
  /** Entscheidung, die der Spieler in der Mail treffen muss */
  choice?: { incidentId: string; options: string[]; chosen: number | null; until: number; result?: string };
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

// ---------- Phase 2: Kanzlei, Personal, Mandate, Investoren, Gespräche ----------

export type Role = 'trader' | 'analyst' | 'networker' | 'restructurer' | 'lawyer' | 'compliance';

export type Trait = 'ehrgeizig' | 'loyal' | 'gierig' | 'gewissenhaft' | 'redselig' | 'abgebrueht';

export interface Person {
  id: string;
  name: string;
  role: Role;
  /** 0..100 */
  skill: number;
  /** Gehalt pro Tag */
  salary: number;
  trait: Trait;
  quirk: string;
}

export interface Employee extends Person {
  /** 0..100; unter 20 droht Kündigung oder Schlimmeres */
  loyalty: number;
  hiredDay: number;
  lastBonusDay: number;
  /** weiß von krummen Geschäften */
  knowsSecrets: boolean;
}

export interface Candidate extends Person {
  /** gefordertes Gehalt pro Tag */
  asks: number;
  untilDay: number;
  /** nach einem gescheiterten Gespräch nicht mehr verfügbar */
  refused: boolean;
}

export type MandateKind = 'beratung' | 'sanierung' | 'gutachten' | 'schatten';

export type MandateStatus = 'angebot' | 'aktiv' | 'erfolg' | 'gescheitert' | 'abgelehnt' | 'verfallen';

export interface Mandate {
  id: string;
  kind: MandateKind;
  /** Auftraggeber (Firma aus dem Markt oder Privatperson) */
  client: string;
  clientCompanyId: string | null;
  /** Firma, um die es geht */
  companyId: string | null;
  fee: number;
  /** Laufzeit in Tagen nach Annahme */
  days: number;
  offerUntil: number;
  startDay: number;
  dueDay: number;
  status: MandateStatus;
  /** zugehöriges Marktereignis, das der Spieler vorab kennt */
  eventId: string | null;
  /** Gründe für einen Interessenkonflikt bei Annahme */
  conflicts: string[];
  /** Lügen im Gespräch über Erfahrung */
  bluffed: boolean;
  summary: string;
}

export type InvestorProfile = 'familie' | 'immobilien' | 'tech' | 'oel';

export interface Investor {
  id: string;
  name: string;
  profile: InvestorProfile;
  bio: string;
  /** erwartete Jahresrendite */
  minReturn: number;
  /** was der Spieler versprochen hat */
  promised: number;
  /** Vermögen, das er höchstens anlegen würde */
  wealth: number;
  status: 'interessent' | 'investiert' | 'abgezogen' | 'abgesagt';
  /** Fondsanteile */
  units: number;
  /** insgesamt eingezahlt */
  deposited: number;
  /** Höchststand für die Erfolgsprovision */
  hwm: number;
  joinedDay: number;
  lastReportDay: number;
  /** 0..100 */
  trust: number;
  /** Berichte mit zu schwacher Rendite, bis er abzieht */
  patience: number;
  /** frühester Tag für den nächsten Pitch nach einer Absage */
  retryDay: number;
}

export interface Fund {
  /** alle Anteile; Anteilswert = Eigenkapital / units */
  units: number;
  /** Anteile des Spielers */
  playerUnits: number;
  /** Summe der eingenommenen Erfolgsprovisionen */
  feesEarned: number;
  /** Anteilswert beim letzten Monatsabschluss */
  mark: number;
}

export type LieKind = 'rendite' | 'referenz' | 'versprechen';

export interface Lie {
  id: string;
  day: number;
  targetKind: 'investor' | 'staff' | 'client';
  targetId: string;
  targetName: string;
  kind: LieKind;
  claim: string;
  /** behauptete Rendite bei kind = rendite */
  value: number;
  /** spätestens bis dahin muss ein Versprechen eingelöst sein */
  dueDay: number;
  exposed: boolean;
  resolved: boolean;
}

export type Answer = 'fakten' | 'charme' | 'bluff' | 'druck' | 'angebot';

export type DialogueKind = 'pitch' | 'hire' | 'mandat';

export interface DialogueLine {
  who: 'me' | 'them' | 'note';
  text: string;
}

export interface Dialogue {
  kind: DialogueKind;
  targetId: string;
  name: string;
  subtitle: string;
  round: number;
  maxRounds: number;
  /** Verhandlungsbalken 0..100 */
  bar: number;
  /** ab hier sagt das Gegenüber zu */
  threshold: number;
  log: DialogueLine[];
  last: Answer | null;
  /** Konditionen, die das Gespräch verändert: Rendite, Gehalt oder Honorar */
  terms: number;
  lies: number;
  /** vorbereitete Antworten der aktuellen Runde */
  options: { answer: Answer; text: string; value?: number }[];
  result: 'offen' | 'zusage' | 'absage';
}

export interface Firm {
  name: string;
  /** 0 Boutique … 4 Imperium */
  stage: number;
  /** öffentlicher Ruf 0..100 */
  repPublic: number;
  /** Ruf im Hinterzimmer 0..100 */
  repShadow: number;
  /** höchste Stufe, für die schon eine Aufstiegsnachricht kam */
  notified: number;
  /** seit diesem Tag ist das eigene Kapital aufgebraucht */
  brokeSince?: number;
}

// ---------- Phase 3: Krisen, Rivalen, Turnaround, Justiz ----------

export interface Crisis {
  id: string;
  name: string;
  /** Tag, ab dem sie wirkt; davor gibt es nur Gerüchte */
  startDay: number;
  endDay: number;
  /** danach erholen sich die Kurse teilweise, bis zu diesem Tag */
  recoverUntil: number;
  announced: boolean;
}

export type RivalStyle = 'trader' | 'gentleman' | 'hai';

export interface Rival {
  id: string;
  name: string;
  boss: string;
  style: RivalStyle;
  capital: number;
  /** öffentlicher Ruf 0..100 */
  rep: number;
  /** Verdacht der Aufsicht gegen den Rivalen 0..100 */
  suspicion: number;
  /** wie feindselig er dir gegenüber ist 0..100 */
  hostility: number;
  alive: boolean;
  /** frühester Tag für die nächste eigene Aktion gegen ihn */
  cooldown: number;
  lastMove: string;
}

export interface Problem {
  text: string;
  /** Änderung der Marge, z. B. -0.02 */
  margin: number;
  /** Änderung des Umsatzes als Anteil */
  revenue: number;
  /** zusätzliche Schulden in Dollar */
  debt: number;
  found: boolean;
}

export type MeasureKind = 'kosten' | 'abbau' | 'vertrieb' | 'schulden' | 'verkauf' | 'management' | 'bilanz';

export interface Venture {
  id: string;
  name: string;
  sector: Sector;
  blurb: string;
  status: 'markt' | 'gekauft' | 'verkauft' | 'pleite' | 'weg';
  /** wahre Zahlen; was der Verkäufer zeigt, steht in reported() */
  revenue: number;
  margin: number;
  /** bestmögliche Marge nach der Sanierung */
  potential: number;
  debt: number;
  askPrice: number;
  problems: Problem[];
  dd: 'keine' | 'laeuft' | 'fertig';
  ddUntil: number;
  listedUntil: number;
  offerRejectedDay: number;
  boughtDay: number;
  paid: number;
  /** Stimmung der Belegschaft 0..100 */
  morale: number;
  measure: { kind: MeasureKind; endDay: number; success: boolean } | null;
  newManagement: boolean;
  cooked: boolean;
  exitSearchUntil: number;
  exitOffer: { price: number; until: number; buyer: string } | null;
  /** Tage in Folge mit negativem Eigenkapital */
  negDays: number;
  value: number;
  values: number[];
  soldFor: number;
}

export interface Trial {
  startDay: number;
  /** wer angeklagt ist; nach einer Verurteilung führt schon jemand anderes die Kanzlei */
  accused?: string;
  /** 0..2: welche Verhandlung als Nächstes kommt */
  hearing: number;
  nextDay: number;
  /** wartet auf die Entscheidung des Spielers */
  pending: boolean;
  evidence: number;
  defense: number;
  log: string[];
  cooperated: boolean;
  verdict: 'offen' | 'freispruch' | 'vergleich' | 'schuldig';
}

export interface Boss {
  name: string;
  generation: number;
  convictions: number;
}

// ---------- Phase 4: Karriere, Offshore, Medien, Privatleben ----------

export type Difficulty = 'leicht' | 'normal' | 'hart';
export type EndingKind = 'gut' | 'zwiespaeltig' | 'absturz';

export interface Career {
  /** 0 bis 4; im letzten Kapitel stehen die Enden offen */
  chapter: number;
  chapterStart: number;
  stats: { mandates: number; turnarounds: number; bigTurnarounds: number; offshore: number };
  /** gewähltes Ende */
  ending: { id: string; day: number } | null;
  /** nach einem Ende im offenen Spiel weiter */
  open: boolean;
  /** Enden, auf die schon per Mail hingewiesen wurde */
  notified: string[];
}

export interface OffshoreOffer {
  id: string;
  client: string;
  amount: number;
  fee: number;
  suspicion: number;
  bank: string;
  until: number;
}

export interface OffshoreTransfer {
  id: string;
  client: string;
  amount: number;
  fee: number;
  bank: string;
  day: number;
  /** Briefkastenfirmen dazwischen: weniger Verdacht, mehr Mitwisser */
  layers: number;
  /** Verdacht, den der Transfer auslöst */
  sus: number;
  doneDay: number;
  done: boolean;
}

export interface Offshore {
  offers: OffshoreOffer[];
  transfers: OffshoreTransfer[];
  /** eigenes Nummernkonto, gehört nicht zum Fonds */
  stash: number;
  stashBank: string;
  /** Banken, deren Unterlagen schon an die Presse gingen */
  leaked: string[];
  /** Tag des letzten Angebots */
  lastOffer: number;
}

export type MediaKind = 'newsletter' | 'social' | 'zeitung' | 'tv';

export interface Medium {
  id: string;
  kind: MediaKind;
  name: string;
  /** 0..100 */
  reach: number;
  /** 0..100 */
  cred: number;
  /** Tage mit gefärbten Berichten */
  colored: number[];
  readyDay: number;
  paid: number;
}

export interface Life {
  /** 0..100 */
  stress: number;
  /** Familienfrieden 0..100 */
  family: number;
  /** Interesse der Presse 0..100 */
  press: number;
  partner: string;
  divorced: boolean;
  properties: { id: string; paid: number; day: number }[];
  /** bis zu diesem Tag nicht im Büro */
  awayUntil: number;
  collapses: number;
  freeReadyDay: number;
}

// ---------- Phase 5: Derivate, Büro ----------

export type OptionType = 'call' | 'put';

export interface OptionPos {
  id: string;
  companyId: string;
  type: OptionType;
  strike: number;
  /** verfällt am Ende dieses Tages */
  expiry: number;
  /** Kontrakte zu je 100 Stück */
  contracts: number;
  /** gezahlte Prämie je Stück */
  avg: number;
}

export type Device = 'laptop' | 'studio' | 'station';
export type OfficeStyle = 'modern' | 'klassisch';

export interface Office {
  device: Device;
  style: OfficeStyle;
  /** gekaufte Einrichtung */
  decor: string[];
}

export interface GameState {
  version: 5;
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
  gameOver: { reason: 'bankrott' | 'anklage' | 'zusammenbruch'; day: number } | null;
  nextId: number;
  startCash: number;
  firm: Firm;
  fund: Fund;
  staff: Employee[];
  candidates: Candidate[];
  mandates: Mandate[];
  investors: Investor[];
  lies: Lie[];
  dialogue: Dialogue | null;
  crisis: Crisis | null;
  /** Ereignisse, die nur einmal kommen sollen */
  seenIncidents: string[];
  rivals: Rival[];
  ventures: Venture[];
  trial: Trial | null;
  boss: Boss;
  difficulty: Difficulty;
  career: Career;
  offshore: Offshore;
  media: Medium[];
  life: Life;
  options: OptionPos[];
  office: Office;
}

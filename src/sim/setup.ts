import companies from '../data/companies.json';
import contacts from '../data/contacts.json';
import { TICKS_PER_DAY } from './calendar';
import { scheduleEvent } from './events';
import { closeDay, stepPrices } from './market';
import { between } from './rng';
import { growthMail, welcomeMail } from './tutorial';
import type { CompanyDef, ContactDef, GameState } from './types';
import { APPOINTMENTS_PER_DAY } from './contacts';
import { addProspect } from './investors';
import { offerMandate } from './mandates';
import { refreshCandidates } from './staff';
import { equity } from './trading';

export const START_CASH = 500_000;
/** Tage Kursgeschichte, die vor Spielbeginn simuliert werden */
const HISTORY_DAYS = 120;

export function newGame(seed: number = Math.floor(Math.random() * 2 ** 31), opts: { tutorial?: boolean } = {}): GameState {
  const g: GameState = {
    version: 2,
    seed,
    rng: seed,
    day: 0,
    tick: 0,
    speed: 1,
    paused: true,
    cash: START_CASH,
    positions: {},
    orders: [],
    trades: [],
    companies: [],
    contacts: [],
    events: [],
    tips: [],
    mails: [],
    news: [],
    suspicion: 0,
    suspicionLevel: 0,
    hits: [],
    lawyerReadyDay: 0,
    appointmentsLeft: APPOINTMENTS_PER_DAY,
    sentiment: 0,
    tutorial: { active: opts.tutorial ?? true, flags: {}, finished: false },
    gameOver: null,
    nextId: 0,
    startCash: START_CASH,
    firm: { name: 'Harbor Point Capital', stage: 0, repPublic: 10, repShadow: 0, notified: 0 },
    fund: { units: START_CASH, playerUnits: START_CASH, feesEarned: 0, mark: 1 },
    staff: [],
    candidates: [],
    mandates: [],
    investors: [],
    lies: [],
    dialogue: null,
  };

  g.companies = (companies as CompanyDef[]).map((d) => {
    const fair = d.eps * d.pe;
    const price = fair * between(g, 0.85, 1.15);
    return { ...d, fair, price, open: price, dayTicks: [price], closes: [], analysis: null };
  });

  // Kursgeschichte vorab simulieren, damit Charts von Anfang an etwas zeigen.
  for (let d = 0; d < HISTORY_DAYS; d++) {
    for (let t = 0; t < TICKS_PER_DAY; t++) stepPrices(g);
    closeDay(g);
  }

  g.contacts = (contacts as ContactDef[]).map((d) => ({ ...d, favors: 0, likesKnown: false, lastMet: -99, lastAsked: -99 }));

  // Ein paar Ereignisse stehen schon an, damit die erste Woche Tipps hergibt.
  scheduleEvent(g, { companyId: 'halvorsen', minDays: 4 });
  for (let i = 0; i < 4; i++) scheduleEvent(g);

  refreshCandidates(g);
  addProspect(g, 'familie');
  // Ein erster, sauberer Auftrag: braucht einen Analysten
  offerMandate(g, 'gutachten');
  welcomeMail(g);
  return g;
}

/** Hebt einen Spielstand aus Phase 1 auf den aktuellen Stand. */
export function migrate(g: GameState): GameState {
  const old = g as unknown as { version: number };
  if (old.version === 1) {
    const eq = equity(g);
    g.firm = { name: 'Harbor Point Capital', stage: 0, repPublic: 10, repShadow: 0, notified: 0 };
    // Bisherige Gewinne bleiben im Anteilswert sichtbar.
    g.fund = { units: g.startCash, playerUnits: g.startCash, feesEarned: 0, mark: eq / g.startCash };
    g.staff = [];
    g.candidates = [];
    g.mandates = [];
    g.investors = [];
    g.lies = [];
    g.dialogue = null;
    g.version = 2;
    refreshCandidates(g);
    addProspect(g, 'familie');
    if (g.day >= 4) growthMail(g);
  }
  return g;
}

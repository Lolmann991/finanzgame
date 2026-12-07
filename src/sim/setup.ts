import companies from '../data/companies.json';
import contacts from '../data/contacts.json';
import instruments from '../data/instruments.json';
import { TICKS_PER_DAY } from './calendar';
import { scheduleEvent } from './events';
import { closeDay, stepPrices } from './market';
import { between } from './rng';
import { growthMail, welcomeMail } from './tutorial';
import type { Company, CompanyDef, ContactDef, GameState } from './types';
import { APPOINTMENTS_PER_DAY } from './contacts';
import { addProspect } from './investors';
import { offerMandate } from './mandates';
import { refreshCandidates } from './staff';
import { createRivals } from './rivals';
import { equity } from './trading';
import { listVenture } from './turnaround';

export const START_CASH = 500_000;
/** Tage Kursgeschichte, die vor Spielbeginn simuliert werden */
const HISTORY_DAYS = 120;

/** Name der Person, die die Kanzlei gründet: die Spielfigur */
const FOUNDERS = ['Alex Harper', 'Sam Whitford', 'Jamie Calloway', 'Robin Ashby', 'Taylor Marsh', 'Drew Kensington'];
const founder = (seed: number) => FOUNDERS[Math.abs(seed) % FOUNDERS.length];

export function newGame(seed: number = Math.floor(Math.random() * 2 ** 31), opts: { tutorial?: boolean } = {}): GameState {
  const g: GameState = {
    version: 3,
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
    crisis: null,
    seenIncidents: [],
    rivals: [],
    ventures: [],
    trial: null,
    boss: { name: founder(seed), generation: 1, convictions: 0 },
  };

  g.companies = [...(companies as CompanyDef[]), ...(instruments as CompanyDef[])].map((d) => makeCompany(g, d));

  // Kursgeschichte vorab simulieren, damit Charts von Anfang an etwas zeigen.
  for (let d = 0; d < HISTORY_DAYS; d++) {
    for (let t = 0; t < TICKS_PER_DAY; t++) stepPrices(g);
    closeDay(g);
  }

  g.contacts = (contacts as ContactDef[]).map((d) => ({ ...d, favors: 0, likesKnown: false, lastMet: -99, lastAsked: -99 }));

  // Ein paar Ereignisse stehen schon an, damit die erste Woche Tipps hergibt.
  scheduleEvent(g, { companyId: 'halvorsen', minDays: 4 });
  for (let i = 0; i < 4; i++) scheduleEvent(g);

  createRivals(g);
  listVenture(g);
  refreshCandidates(g);
  addProspect(g, 'familie');
  // Ein erster, sauberer Auftrag: braucht einen Analysten
  offerMandate(g, 'gutachten');
  welcomeMail(g);
  return g;
}

/** Hebt einen Spielstand aus Phase 1 auf den aktuellen Stand. */
function makeCompany(g: GameState, d: CompanyDef): Company {
  const fair = d.eps * d.pe;
  const price = fair * (d.asset ? between(g, 0.97, 1.03) : between(g, 0.85, 1.15));
  return { ...d, fair, price, open: price, dayTicks: [price], closes: [], analysis: null };
}

/** Hebt einen älteren Spielstand auf den aktuellen Stand. */
export function migrate(g: GameState): GameState {
  const old = g as unknown as { version: number };
  // Felder aus Phase 3 zuerst, weil das Kapital jetzt auch Beteiligungen zählt
  if (old.version < 3) {
    g.crisis = null;
    g.seenIncidents = [];
    g.rivals = [];
    g.ventures = [];
    g.trial = null;
    g.boss = { name: founder(g.seed), generation: 1, convictions: 0 };
  }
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
    old.version = 2;
    refreshCandidates(g);
    addProspect(g, 'familie');
    if (g.day >= 4) growthMail(g);
  }
  if (old.version === 2) {
    // Neue Märkte mit eigener Kursgeschichte
    const added = (instruments as CompanyDef[]).filter((d) => !g.companies.some((c) => c.id === d.id)).map((d) => makeCompany(g, d));
    g.companies.push(...added);
    for (let d = 0; d < HISTORY_DAYS; d++) {
      for (let t = 0; t < TICKS_PER_DAY; t++) stepPrices(g, added);
      closeDay(g, added);
    }
    createRivals(g);
    listVenture(g);
    g.version = 3;
  }
  return g;
}

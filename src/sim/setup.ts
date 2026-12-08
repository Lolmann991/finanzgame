import companies from '../data/companies.json';
import contacts from '../data/contacts.json';
import instruments from '../data/instruments.json';
import { TICKS_PER_DAY } from './calendar';
import { scheduleEvent } from './events';
import { closeDay, stepPrices } from './market';
import { between } from './rng';
import { growthMail, welcomeMail } from './tutorial';
import type { Company, CompanyDef, ContactDef, Difficulty, GameState, Office } from './types';
import { DIFFICULTY } from './difficulty';
import { careerFromStage, newCareer } from './career';
import { BANKS } from './offshore';
import { PARTNER } from './life';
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

export function newGame(seed: number = Math.floor(Math.random() * 2 ** 31), opts: { tutorial?: boolean; difficulty?: Difficulty } = {}): GameState {
  const difficulty = opts.difficulty ?? 'normal';
  const cash = DIFFICULTY[difficulty].cash;
  const g: GameState = {
    version: 5,
    seed,
    rng: seed,
    day: 0,
    tick: 0,
    speed: 1,
    paused: true,
    cash,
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
    startCash: cash,
    firm: { name: 'Harbor Point Capital', stage: 0, repPublic: 10, repShadow: 0, notified: 0 },
    fund: { units: cash, playerUnits: cash, feesEarned: 0, mark: 1 },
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
    difficulty,
    career: newCareer(),
    offshore: newOffshore(),
    media: [],
    life: newLife(),
    options: [],
    office: newOffice(),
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
  if (old.version < 5) {
    g.options = [];
    g.office = newOffice();
  }
  if (old.version < 4) {
    // Phase-4-Felder zuerst, weil Kosten und Kapital sie schon lesen
    g.difficulty = 'normal';
    g.offshore = newOffshore();
    g.media = [];
    g.life = newLife();
    g.career = newCareer(g.day);
  }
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
    addMissingInstruments(g);
    createRivals(g);
    listVenture(g);
    old.version = 3;
  }
  if (old.version === 3) {
    g.difficulty = 'normal';
    g.offshore = newOffshore();
    g.media = [];
    g.life = newLife();
    g.career = careerFromStage(g);
    old.version = 4;
  }
  if (old.version === 4) {
    // Krypto kommt mit eigener Kursgeschichte dazu
    addMissingInstruments(g);
    g.version = 5;
  }
  return g;
}

/** Neue Märkte mit eigener Kursgeschichte */
function addMissingInstruments(g: GameState) {
  const added = (instruments as CompanyDef[]).filter((d) => !g.companies.some((c) => c.id === d.id)).map((d) => makeCompany(g, d));
  if (!added.length) return;
  g.companies.push(...added);
  for (let d = 0; d < HISTORY_DAYS; d++) {
    for (let t = 0; t < TICKS_PER_DAY; t++) stepPrices(g, added);
    closeDay(g, added);
  }
}

export function newOffice(): Office {
  return { device: 'laptop', style: 'modern', decor: [] };
}

function newOffshore() {
  return { offers: [], transfers: [], stash: 0, stashBank: BANKS[0], leaked: [], lastOffer: -1 };
}

function newLife() {
  return { stress: 10, family: 65, press: 0, partner: PARTNER, divorced: false, properties: [], awayUntil: 0, collapses: 0, freeReadyDay: 0 };
}

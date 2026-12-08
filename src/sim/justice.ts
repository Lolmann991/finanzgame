import { addRep, nav, ownerCash, playerWealth, power } from './firm';
import { scale } from './incidents';
import { withdraw } from './investors';
import { addMail, addNews } from './log';
import { clamp, pick, rand } from './rng';
import { equity } from './trading';
import type { GameState } from './types';

// Ermittlung, Anklage, Prozess, Nachfolger.
// Erreicht der Verdacht 100, kommt es zur Anklage. In drei Verhandlungstagen
// entscheidet der Spieler über die Verteidigung. Am Ende steht Freispruch, Vergleich oder Haft.
// Nach einer Verurteilung übernimmt ein Nachfolger die Kanzlei; nach der zweiten ist Schluss.

export const HEARINGS = 3;
export const STAR_LAWYERS = 150_000;

const SUCCESSORS = ['Morgan Hale', 'Avery Lindqvist', 'Jordan Castellano', 'Riley Okafor', 'Casey Wainwright', 'Quinn Delacroix'];

export type TrialOption = 'verteidigung' | 'schweigen' | 'kooperation' | 'zeugen' | 'vergleich';

export const TRIAL_OPTIONS: Record<TrialOption, { label: string; text: string }> = {
  verteidigung: { label: 'Staranwälte bezahlen', text: 'Teuer, aber die beste Verteidigung, die man kaufen kann.' },
  schweigen: { label: 'Schweigen', text: 'Nichts sagen, nichts zugeben. Hilft ein wenig.' },
  kooperation: { label: 'Mit der Anklage kooperieren', text: 'Kontakte und Rivalen belasten. Die Beweislage gegen dich wird schwächer, aber dein Netzwerk wird dir das nie verzeihen.' },
  zeugen: { label: 'Zeugen beeinflussen', text: 'Illegal. Klappt es, bricht die Anklage ein. Fliegt es auf, wird alles schlimmer.' },
  vergleich: { label: 'Vergleich anbieten', text: 'Eine hohe Zahlung, dafür kein Urteil. Die Anklage muss zustimmen.' },
};

export function startTrial(g: GameState): void {
  const recent = g.hits.filter((h) => g.day - h.day <= 120).reduce((s, h) => s + h.amount, 0);
  const exposed = g.lies.filter((l) => l.exposed).length;
  const evidence = clamp(45 + Math.min(35, recent * 0.3) + exposed * 3, 0, 100);
  const defense = clamp(20 + 25 * Math.min(1, power(g, 'lawyer')) + g.firm.repPublic * 0.1, 0, 100);
  g.trial = { startDay: g.day, accused: g.boss.name, hearing: 0, nextDay: g.day + 3, pending: false, evidence, defense, log: [], cooperated: false, verdict: 'offen' };
  g.suspicion = 100;
  addRep(g, -8);
  addNews(g, `Anklage gegen ${g.boss.name} von ${g.firm.name} wegen Insiderhandels.`, null, -1);
  addMail(
    g,
    'Staatsanwaltschaft Southern District',
    'Anklageschrift',
    `Gegen ${g.boss.name} wird Anklage wegen Insiderhandels erhoben. Der erste Verhandlungstag ist in drei Tagen.\n\nEs gibt ${HEARINGS} Verhandlungstage. An jedem entscheidest du, wie du dich verteidigst. Bis dahin läuft das Geschäft weiter.`,
  );
}

export const defenseCost = (g: GameState) => STAR_LAWYERS * scale(g);

/** Chance auf Freispruch nach dem letzten Verhandlungstag */
export function acquittalChance(g: GameState): number {
  const t = g.trial;
  if (!t) return 0;
  return clamp(1 / (1 + Math.exp(-(t.defense - t.evidence) / 12)) + (t.cooperated ? 0.1 : 0), 0.02, 0.98);
}

export function settlementChance(g: GameState): number {
  const t = g.trial;
  if (!t) return 0;
  return clamp(0.25 + (t.defense - t.evidence) / 100 + (t.cooperated ? 0.25 : 0), 0.05, 0.9);
}

export function canChoose(g: GameState, o: TrialOption): boolean {
  const t = g.trial;
  if (!t || !t.pending) return false;
  if (o === 'verteidigung') return g.cash >= defenseCost(g);
  if (o === 'kooperation') return !t.cooperated;
  if (o === 'vergleich') return t.hearing >= 1;
  return true;
}

/** Entscheidung an einem Verhandlungstag */
export function chooseDefense(g: GameState, o: TrialOption): void {
  const t = g.trial;
  if (!t || !canChoose(g, o)) return;
  const day = `Tag ${t.hearing + 1}: `;
  switch (o) {
    case 'verteidigung':
      ownerCash(g, -defenseCost(g));
      t.defense = clamp(t.defense + 15, 0, 100);
      t.log.push(day + 'Die Staranwälte zerpflücken die Zeugen der Anklage.');
      break;
    case 'schweigen':
      t.defense = clamp(t.defense + 4, 0, 100);
      t.log.push(day + 'Du schweigst. Die Geschworenen mustern dich.');
      break;
    case 'kooperation':
      t.cooperated = true;
      t.evidence = clamp(t.evidence - 20, 0, 100);
      addRep(g, 0, -20);
      for (const c of g.contacts) c.relationship = clamp(c.relationship - 25, 0, 100);
      for (const r of g.rivals) if (r.alive) r.suspicion = clamp(r.suspicion + 20, 0, 100);
      t.log.push(day + 'Du belastest Kontakte und Konkurrenten. Die Anklage ist dankbar, dein Netzwerk nicht.');
      break;
    case 'zeugen':
      addRep(g, 0, 3);
      if (rand(g) < 0.5) {
        t.evidence = clamp(t.evidence - 25, 0, 100);
        t.log.push(day + 'Ein wichtiger Zeuge erinnert sich plötzlich an nichts mehr.');
      } else {
        t.evidence = clamp(t.evidence + 25, 0, 100);
        t.log.push(day + 'Der Versuch, einen Zeugen zu beeinflussen, fliegt auf. Neue Anklage wegen Behinderung der Justiz.');
      }
      break;
    case 'vergleich':
      if (rand(g) < settlementChance(g)) {
        t.log.push(day + 'Die Anklage nimmt den Vergleich an.');
        verdict(g, 'vergleich');
        return;
      }
      t.evidence = clamp(t.evidence + 5, 0, 100);
      t.log.push(day + 'Die Anklage lehnt den Vergleich ab. Der Richter ist verärgert.');
      break;
  }
  t.hearing += 1;
  t.pending = false;
  t.nextDay = g.day + 5;
  if (t.hearing >= HEARINGS) verdict(g, rand(g) < acquittalChance(g) ? 'freispruch' : 'schuldig');
}

function verdict(g: GameState, v: 'freispruch' | 'vergleich' | 'schuldig'): void {
  const t = g.trial!;
  t.verdict = v;
  t.pending = true; // Urteil anzeigen, bis der Spieler schließt
  g.hits = [];
  if (v === 'freispruch') {
    g.suspicion = 35;
    addRep(g, -5);
    addNews(g, `Freispruch für ${g.boss.name}. Die Anklage konnte Insiderhandel nicht beweisen.`, null, 1);
    t.log.push('Urteil: Freispruch. Der Ruf hat gelitten, aber du bist frei.');
    return;
  }
  if (v === 'vergleich') {
    const fine = Math.round(Math.max(0, equity(g)) * 0.25);
    ownerCash(g, -fine);
    g.suspicion = 45;
    addRep(g, -12);
    addNews(g, `${g.firm.name} zahlt ${fine.toLocaleString('de-DE')} $ im Vergleich mit der Staatsanwaltschaft.`, null, -1);
    t.log.push(`Vergleich: ${fine.toLocaleString('de-DE')} $ Strafzahlung, kein Urteil.`);
    return;
  }
  g.boss.convictions += 1;
  g.life.press = Math.min(100, g.life.press + 30);
  addNews(g, `${g.boss.name} wegen Insiderhandels verurteilt.`, null, -1);
  if (g.boss.convictions >= 2) {
    t.log.push('Urteil: schuldig. Nach der zweiten Verurteilung entzieht die Aufsicht der Kanzlei die Lizenz.');
    g.gameOver = { reason: 'anklage', day: g.day };
    return;
  }
  succession(g);
}

/** Haft: Ein Nachfolger übernimmt, mit Strafe, Abgängen und beschädigtem Ruf. */
function succession(g: GameState): void {
  const t = g.trial!;
  const old = g.boss.name;
  const fine = Math.round(Math.max(0, playerWealth(g)) * 0.4);
  ownerCash(g, -fine);
  g.fund.playerUnits = Math.max(0, g.fund.playerUnits - fine / Math.max(0.01, nav(g)));
  const name = pick(g, SUCCESSORS.filter((n) => n !== old));
  g.boss = { name, generation: g.boss.generation + 1, convictions: g.boss.convictions };
  g.suspicion = 30;
  addRep(g, -25, -10);
  g.tips = [];
  for (const c of g.contacts) c.relationship *= 0.6;
  const gone: string[] = [];
  for (const e of [...g.staff]) {
    e.loyalty = clamp(e.loyalty - 20, 0, 100);
    if (e.knowsSecrets && rand(g) < 0.5) {
      g.staff = g.staff.filter((x) => x.id !== e.id);
      gone.push(e.name);
    }
  }
  for (const inv of g.investors) {
    if (inv.status === 'investiert' && rand(g) < 0.6) withdraw(g, inv, 'Mit einer verurteilten Kanzlei will ich nichts zu tun haben.');
  }
  t.log.push(
    `Urteil: schuldig. ${old} muss ins Gefängnis und zahlt ${fine.toLocaleString('de-DE')} $ Strafe. ${name} übernimmt die Kanzlei.` +
      (gone.length ? ` Gekündigt haben: ${gone.join(', ')}.` : ''),
  );
  addMail(
    g,
    'Die Partner der Kanzlei',
    'Du übernimmst',
    `${old} sitzt. Ab heute führst du die Kanzlei, als ${name}: weniger Geld, weniger Freunde, aber noch nicht am Ende.\n\nDie Aufsicht beobachtet uns weiter. Eine zweite Verurteilung überlebt die Kanzlei nicht.`,
  );
  if (equity(g) <= 0) g.gameOver = { reason: 'bankrott', day: g.day };
}

/** Prozess-Ansicht schließen, nachdem das Urteil gefallen ist */
export function closeTrial(g: GameState): void {
  if (g.trial && g.trial.verdict !== 'offen') g.trial = null;
}

/** Täglich: Steht ein Verhandlungstag an, wartet das Spiel auf die Entscheidung. */
export function dailyTrial(g: GameState): void {
  const t = g.trial;
  if (!t || t.verdict !== 'offen') return;
  g.suspicion = 100;
  if (!t.pending && g.day >= t.nextDay) t.pending = true;
}

import { addRep, playerWealth } from './firm';
import { addMail, addNews } from './log';
import { privateWealth } from './life';
import { league } from './rivals';
import type { EndingKind, GameState } from './types';

// Karriere in Kapiteln: Jedes Kapitel hat ein paar Ziele, die durch das Spiel führen.
// Im letzten Kapitel stehen die Enden offen. Wer ein gutes oder zwiespältiges Ende wählt,
// kann danach im offenen Spiel weitermachen. Absturz heißt: Bankrott, Lizenz weg oder Zusammenbruch.

export interface Goal {
  id: string;
  label: string;
  done: (g: GameState) => boolean;
  /** Fortschritt als Text, z. B. 2 / 3 */
  progress?: (g: GameState) => string;
}

export interface Chapter {
  title: string;
  place: string;
  intro: string;
  goals: Goal[];
}

const invested = (g: GameState) => g.investors.filter((i) => i.status === 'investiert').length;
const closeContacts = (g: GameState) => g.contacts.filter((c) => c.relationship >= 70).length;

export const CHAPTERS: Chapter[] = [
  {
    title: 'Kapitel 1: Zwei Räume',
    place: 'Pearl Street',
    intro:
      'Zwei Räume, ein Telefon, ein Name an der Tür. Niemand an der Wall Street kennt dich. Das soll sich ändern.\n\nZiel für dieses Kapitel: ein erstes Team, ein erster Investor und genug Kapital, um umzuziehen.',
    goals: [
      { id: 'hire', label: 'Den ersten Mitarbeiter einstellen', done: (g) => g.staff.length >= 1 },
      { id: 'investor', label: 'Einen Investor gewinnen', done: (g) => invested(g) >= 1 },
      { id: 'stage1', label: 'Zur Kanzlei aufsteigen', done: (g) => g.firm.stage >= 1 },
    ],
  },
  {
    title: 'Kapitel 2: Ein Name in der Stadt',
    place: 'Water Street',
    intro:
      'Eine ganze Etage, ein Empfang, Visitenkarten mit Prägung. Jetzt zählen Aufträge und Ergebnisse.\n\nZiel: Mandate erfolgreich abschließen, eine Firma sanieren und mit Gewinn verkaufen, dann weiter nach oben.',
    goals: [
      { id: 'mandates', label: 'Drei Mandate erfolgreich abschließen', done: (g) => g.career.stats.mandates >= 3, progress: (g) => `${Math.min(3, g.career.stats.mandates)} / 3` },
      { id: 'turnaround', label: 'Eine Beteiligung mit Gewinn verkaufen', done: (g) => g.career.stats.turnarounds >= 1 },
      { id: 'stage2', label: 'Zum Investmenthaus aufsteigen', done: (g) => g.firm.stage >= 2 },
    ],
  },
  {
    title: 'Kapitel 3: Macht und Meinung',
    place: 'Broadway',
    intro:
      'Drei Etagen am Broadway. Jetzt öffnen sich Türen, die offiziell nicht existieren: Offshore-Geschäfte, eigene Zeitungen, Einfluss.\n\nZiel: ein eigenes Medium, ein öffentlicher Ruf, der etwas zählt, und der Sprung zum Konzern.',
    goals: [
      { id: 'media', label: 'Ein eigenes Medium besitzen', done: (g) => g.media.length >= 1 },
      { id: 'rep', label: 'Öffentlicher Ruf 55', done: (g) => g.firm.repPublic >= 55, progress: (g) => `${Math.floor(g.firm.repPublic)} / 55` },
      { id: 'stage3', label: 'Zum Konzern aufsteigen', done: (g) => g.firm.stage >= 3 },
    ],
  },
  {
    title: 'Kapitel 4: Ganz oben',
    place: 'Midtown',
    intro:
      'Ein Turm in Midtown. Die Konkurrenz zählt jetzt jede deiner Bewegungen, die Presse auch.\n\nZiel: die Rangliste anführen, dir etwas gönnen, das man sieht, und das Imperium gründen.',
    goals: [
      { id: 'top', label: 'Platz 1 der Rangliste', done: (g) => league(g)[0]?.me === true },
      { id: 'luxury', label: 'Villa, Penthouse oder Yacht besitzen', done: (g) => g.life.properties.some((p) => ['villa', 'penthouse', 'yacht'].includes(p.id)) },
      { id: 'stage4', label: 'Zum Imperium aufsteigen', done: (g) => g.firm.stage >= 4 },
    ],
  },
  {
    title: 'Kapitel 5: Das Erbe',
    place: 'Park Avenue',
    intro:
      'Ein eigener Wolkenkratzer. Mehr geht nicht. Die Frage ist nur noch, wie die Geschichte endet.\n\nIm Fenster Karriere stehen die möglichen Enden. Wähle eines, sobald du die Bedingungen erfüllst.',
    goals: [],
  },
];

export interface Ending {
  id: string;
  kind: EndingKind;
  title: string;
  need: string;
  text: string;
  /** ab welchem Kapitel (0-basiert) */
  from: number;
  ok: (g: GameState) => boolean;
  /** danach weiterspielen möglich */
  canContinue: boolean;
}

export const ENDINGS: Ending[] = [
  {
    id: 'ruhestand',
    kind: 'gut',
    title: 'Sauberer Ruhestand',
    need: 'Ab Kapitel 4: Privatvermögen 25 Mio. $, Verdacht unter 30, keine Verurteilung',
    text: 'Du verkaufst deine Anteile, bevor die Aufsicht zuschlägt, und ziehst dich zurück. Golf am Vormittag, Stiftungsrat am Nachmittag. Die Wall Street erinnert sich an dich als jemanden, der wusste, wann Schluss ist.',
    from: 3,
    ok: (g) => privateWealth(g) >= 25_000_000 && g.suspicion < 30 && g.boss.convictions === 0 && !g.trial,
    canContinue: true,
  },
  {
    id: 'legende',
    kind: 'gut',
    title: 'Legende der Wall Street',
    need: 'Kapitel 5: öffentlicher Ruf 75 und fünf Beteiligungen mit über 30 % Gewinn verkauft',
    text: 'Fünf Firmen gerettet, tausende Jobs erhalten, und ein Ruf, den kein Skandal mehr erschüttert. Wirtschaftsschulen schreiben Fallstudien über dich.',
    from: 4,
    ok: (g) => g.firm.repPublic >= 75 && g.career.stats.bigTurnarounds >= 5 && !g.trial,
    canContinue: true,
  },
  {
    id: 'strippenzieher',
    kind: 'zwiespaeltig',
    title: 'Der Strippenzieher',
    need: 'Kapitel 5: Ruf im Hinterzimmer 70 und acht enge Kontakte (Beziehung 70+)',
    text: 'Senatoren rufen dich an, nicht umgekehrt. Niemand kann dir etwas nachweisen, aber jeder weiß Bescheid. Macht ohne Glanz, Reichtum ohne Ruhe.',
    from: 4,
    ok: (g) => g.firm.repShadow >= 70 && closeContacts(g) >= 8 && !g.trial,
    canContinue: true,
  },
  {
    id: 'flucht',
    kind: 'zwiespaeltig',
    title: 'Abgang in die Karibik',
    need: 'Jederzeit: 2 Mio. $ auf dem Nummernkonto, dazu Verdacht 70 oder ein laufender Prozess',
    text: 'Ein Privatjet, ein Land ohne Auslieferungsabkommen, ein Haus am Strand. Das Geld reicht für immer. Nach New York kannst du nie wieder.',
    from: 0,
    ok: (g) => g.offshore.stash >= 2_000_000 && (g.suspicion >= 70 || !!g.trial),
    canContinue: false,
  },
];

export const ABSTURZ: Record<string, { title: string; text: string }> = {
  bankrott: { title: 'Bankrott', text: 'Dein eigenes Kapital ist aufgezehrt. Die Bank schließt die Konten, die Investoren klagen, die Kanzlei ist am Ende.' },
  anklage: { title: 'Lizenz entzogen', text: 'Nach der zweiten Verurteilung im Haus entzieht die Aufsicht der Kanzlei die Lizenz. Die Türen bleiben zu.' },
  zusammenbruch: { title: 'Ausgebrannt', text: 'Der dritte Zusammenbruch. Die Ärzte verbieten dir jede Arbeit. Die Kanzlei wird abgewickelt, ohne dich.' },
};

export const KIND_LABEL: Record<EndingKind, string> = { gut: 'Gutes Ende', zwiespaeltig: 'Zwiespältiges Ende', absturz: 'Absturz' };

export const chapter = (g: GameState) => CHAPTERS[g.career.chapter];
export const ending = (id: string) => ENDINGS.find((e) => e.id === id);

export function available(g: GameState, e: Ending): boolean {
  return g.career.chapter >= e.from && !g.career.ending && !g.gameOver && e.ok(g);
}

/** Ein Ende wählen. Gute und zwiespältige Enden zeigen einen Abspann. */
export function chooseEnding(g: GameState, id: string): { ok: boolean; msg: string } {
  const e = ending(id);
  if (!e) return { ok: false, msg: 'Dieses Ende gibt es nicht.' };
  if (!available(g, e)) return { ok: false, msg: 'Die Bedingungen sind noch nicht erfüllt.' };
  g.career.ending = { id, day: g.day };
  g.paused = true;
  addNews(g, e.id === 'flucht' ? `${g.boss.name} hat das Land verlassen. Die Behörden suchen.` : `${g.boss.name}: ${e.title}.`, null, e.kind === 'gut' ? 1 : -1);
  return { ok: true, msg: e.title };
}

/** Nach einem Ende im offenen Spiel weiter. */
export function continueOpen(g: GameState): void {
  const e = g.career.ending && ending(g.career.ending.id);
  if (!e?.canContinue) return;
  g.career.open = true;
}

/** Bilanz für den Abspann */
export function summary(g: GameState) {
  return {
    days: g.day,
    wealth: privateWealth(g),
    fundShare: playerWealth(g),
    repPublic: g.firm.repPublic,
    repShadow: g.firm.repShadow,
    turnarounds: g.career.stats.turnarounds,
    mandates: g.career.stats.mandates,
    convictions: g.boss.convictions,
    bosses: g.boss.generation,
    chapter: g.career.chapter + 1,
  };
}

/** Täglich: Kapitelziele prüfen und auf erreichbare Enden hinweisen. */
export function dailyCareer(g: GameState): void {
  const c = g.career;
  if (c.ending) return;
  const ch = CHAPTERS[c.chapter];
  if (ch.goals.length && ch.goals.every((goal) => goal.done(g)) && c.chapter < CHAPTERS.length - 1) {
    c.chapter += 1;
    c.chapterStart = g.day;
    const next = CHAPTERS[c.chapter];
    addRep(g, 2);
    addMail(g, 'Tagebuch', next.title, next.intro);
    addNews(g, `${g.firm.name} wächst weiter. Man spricht über ${g.boss.name}.`, null, 1);
  }
  for (const e of ENDINGS) {
    if (!c.notified.includes(e.id) && available(g, e)) {
      c.notified.push(e.id);
      addMail(g, 'Tagebuch', `Ein mögliches Ende: ${e.title}`, `${e.text}\n\nDieses Ende kannst du jetzt im Fenster Karriere wählen. Du musst nicht: Das Spiel geht weiter, solange du willst.`);
    }
  }
}

export function newCareer(day = 0) {
  return { chapter: 0, chapterStart: day, stats: { mandates: 0, turnarounds: 0, bigTurnarounds: 0, offshore: 0 }, ending: null, open: false, notified: [] as string[] };
}

/** Für alte Spielstände: Kapitel nach der erreichten Stufe einordnen */
export function careerFromStage(g: GameState) {
  const c = newCareer(g.day);
  c.chapter = Math.min(g.firm.stage, CHAPTERS.length - 1);
  c.stats.mandates = g.mandates.filter((m) => m.status === 'erfolg').length;
  const sold = g.ventures.filter((v) => v.status === 'verkauft');
  c.stats.turnarounds = sold.filter((v) => v.soldFor > v.paid).length;
  c.stats.bigTurnarounds = sold.filter((v) => v.soldFor > v.paid * 1.3).length;
  return c;
}

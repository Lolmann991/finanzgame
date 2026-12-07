import { addMail } from './log';
import type { GameState } from './types';

/** Die geführte erste Spielwoche: jede Aufgabe wird erledigt, sobald der Spieler sie einmal macht. */
export const STEPS = [
  { flag: 'market', title: 'Börse öffnen', text: 'Öffne die Börse im Dock unten und sieh dir eine Firma an.' },
  { flag: 'buy', title: 'Aktien kaufen', text: 'Kaufe Aktien einer Firma, die dir gefällt. Die Bilanzanalyse hilft beim Einschätzen.' },
  { flag: 'stop', title: 'Stop-Loss setzen', text: 'Sichere die Position mit einem Stop-Loss ab: Er verkauft automatisch, wenn der Kurs fällt.' },
  { flag: 'meet', title: 'Kontakt treffen', text: 'Öffne die Kontakte und lade Walter Brennan zum Golf ein. Treffen stärken die Beziehung.' },
  { flag: 'tip', title: 'Um einen Tipp bitten', text: 'Bitte einen vertrauten Kontakt um einen Tipp. Ab Beziehung 35 reden die Leute.' },
  { flag: 'risk', title: 'Risiko prüfen', text: 'Öffne die Risiko-Anzeige. Jeder Trade kurz vor einer Meldung lässt den Verdacht steigen.' },
] as const;

export type TutorialFlag = (typeof STEPS)[number]['flag'];

export function markTutorial(g: GameState, flag: TutorialFlag): void {
  if (!g.tutorial.active || g.tutorial.flags[flag]) return;
  g.tutorial.flags[flag] = true;
  if (STEPS.every((s) => g.tutorial.flags[s.flag]) && !g.tutorial.finished) {
    g.tutorial.finished = true;
    addMail(
      g,
      'Harold Wexler',
      'Gut gemacht',
      'Du kennst jetzt die Werkzeuge. Ab hier entscheidest du allein.\n\nEin letzter Rat: Ein Tipp ist nur so viel wert wie das Risiko, das du dafür eingehst. Wer zu oft richtig liegt, fällt auf.\n\nHarold',
    );
  }
}

/** Erklärt Personal, Mandate und Investoren, sobald die ersten Tage geschafft sind. */
export function growthMail(g: GameState): void {
  addMail(
    g,
    'Harold Wexler',
    'Zeit zu wachsen',
    [
      'Allein kommst du nicht weit. Vier Dinge machen aus einer Boutique ein Imperium:',
      'Personal: Analysten, Trader, Netzwerker, Sanierer, Anwälte und Compliance. Jeder hat Stärken, Macken und will bei Laune gehalten werden. Unzufriedene kündigen, und wer zu viel weiß, redet vielleicht.',
      'Mandate: Firmen bezahlen dich für Gutachten, Sanierungen und Übernahmen. Dabei erfährst du Dinge, mit denen du nicht handeln darfst.',
      'Investoren: Fremdes Geld macht den Fonds größer, und du bekommst 20 % vom Gewinn. Aber halte, was du versprichst. Und lüg nicht. Die Leute merken sich das.',
      'Ruf: Der öffentliche Ruf bringt Mandanten und Investoren. Der Ruf im Hinterzimmer öffnet andere Türen.',
      'Gespräche kosten einen Termin. Während ihr redet, steht die Uhr.',
      'Harold',
    ].join('\n\n'),
  );
}

export function welcomeMail(g: GameState): void {
  addMail(
    g,
    'Harold Wexler',
    'Willkommen in der Kanzlei',
    [
      'Glückwunsch zur eigenen Kanzlei. Kleines Büro, große Aussicht.',
      'Du startest mit 500.000 $ Kapital. Die Miete kostet 1.500 $ am Tag, also lass das Geld arbeiten.',
      'Drei Dinge machen dich reich: Börsenhandel, Informationen aus deinem Netzwerk und ein gutes Gespür für den richtigen Moment.',
      'Aber Vorsicht: Insiderhandel ist illegal. Die Finanzaufsicht sieht sich jeden Trade an, der kurz vor einer Meldung passiert.',
      'Rechts findest du die Aufgaben für deine erste Woche. Leertaste pausiert, 1 bis 3 ändern das Tempo.',
      'Harold Wexler\nDein früherer Mentor',
    ].join('\n\n'),
  );
}

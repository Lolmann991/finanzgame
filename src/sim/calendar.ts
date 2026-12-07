// Spielzeit: ein Handelstag hat 60 Ticks. Bei 1x dauert ein Tick eine Sekunde.
// Der Handel läuft von 9:30 bis 16:00 Uhr, Wochenenden werden übersprungen.

export const TICKS_PER_DAY = 60;
const START = Date.UTC(2027, 0, 4); // Montag, 4. Januar 2027
const OPEN_MIN = 9 * 60 + 30;
const MIN_PER_TICK = 390 / TICKS_PER_DAY;

export function dateOf(day: number): Date {
  const week = Math.floor(day / 5);
  const weekday = day % 5;
  return new Date(START + (week * 7 + weekday) * 86_400_000);
}

const dateFmt = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const shortFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function formatDate(day: number): string {
  return dateFmt.format(dateOf(day));
}

export function formatShortDate(day: number): string {
  return shortFmt.format(dateOf(day));
}

export function formatClock(tick: number): string {
  const m = Math.round(OPEN_MIN + tick * MIN_PER_TICK);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

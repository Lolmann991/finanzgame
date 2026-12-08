import { addRep, ownerCash } from './firm';
import { addMail, addNews } from './log';
import { applyImpact, company } from './market';
import { clamp, newId, rand } from './rng';
import { rival } from './rivals';
import { addSuspicion } from './suspicion';
import type { GameState, MediaKind, Medium } from './types';

// Eigene Medien: Stimmung machen, Kurse bewegen, den eigenen Ruf polieren.
// Jedes Medium hat Reichweite und Glaubwürdigkeit. Gefärbte Berichte kosten Glaubwürdigkeit,
// und dann wirken sie kaum noch. Kursbeeinflussung fällt der Aufsicht auf.

export const MEDIA: Record<MediaKind, { label: string; name: string; text: string; price: number; upkeep: number; reach: number; cred: number; minStage: number }> = {
  newsletter: {
    label: 'Finanz-Newsletter',
    name: 'The Ticker Sheet',
    text: 'Ein Börsenbrief für ein paar tausend Leser. Billig, aber mit wenig Wirkung.',
    price: 60_000,
    upkeep: 150,
    reach: 8,
    cred: 60,
    minStage: 1,
  },
  social: {
    label: 'Social-Media-Kanal',
    name: 'Bullhorn Markets',
    text: 'Videos und kurze Beiträge für junge Anleger. Große Reichweite, wenig Glaubwürdigkeit.',
    price: 400_000,
    upkeep: 600,
    reach: 22,
    cred: 40,
    minStage: 1,
  },
  zeitung: {
    label: 'Wirtschaftszeitung',
    name: 'The Manhattan Ledger',
    text: 'Eine traditionsreiche Zeitung. Wenn sie etwas schreibt, glauben es die meisten.',
    price: 6_000_000,
    upkeep: 6_000,
    reach: 45,
    cred: 75,
    minStage: 2,
  },
  tv: {
    label: 'TV-Finanzsender',
    name: 'MarketNine',
    text: 'Ein Sender, der in jeder Händlerstube läuft. Bewegt Kurse in Minuten.',
    price: 45_000_000,
    upkeep: 40_000,
    reach: 80,
    cred: 65,
    minStage: 3,
  },
};

export type MediaAction = 'push' | 'attack' | 'rival' | 'image' | 'quash' | 'serious' | 'marketing';

export const ACTIONS: Record<MediaAction, { label: string; text: string; colored: boolean }> = {
  push: { label: 'Aktie hochschreiben', text: 'Ein begeisterter Bericht über eine Firma. Wer selbst kauft, betreibt Kursmanipulation.', colored: true },
  attack: { label: 'Aktie schlechtschreiben', text: 'Ein kritischer Bericht. Hilft Leerverkäufern, kann aber auch auf dich zurückfallen.', colored: true },
  rival: { label: 'Rivalen angreifen', text: 'Eine Enthüllungsgeschichte über einen Konkurrenten. Schadet seinem Ruf und macht ihn wütend.', colored: true },
  image: { label: 'Eigenen Ruf polieren', text: 'Ein Porträt deiner Kanzlei, warm und schmeichelhaft.', colored: true },
  quash: { label: 'Geschichte zurückhalten', text: 'Unangenehme Berichte über dich erscheinen nicht. Die Presse verliert das Interesse.', colored: true },
  serious: { label: 'Seriöse Recherche', text: 'Echter Journalismus kostet Geld, bringt aber Glaubwürdigkeit zurück.', colored: false },
  marketing: { label: 'Reichweite ausbauen', text: 'Werbung, neue Formate, bekannte Gesichter. Teuer, aber mehr Leute schauen zu.', colored: false },
};

const COOLDOWN = 3;

export const mediaUnlocked = (g: GameState) => g.firm.stage >= 1 || g.media.length > 0;

export function medium(g: GameState, id: string): Medium {
  const m = g.media.find((x) => x.id === id);
  if (!m) throw new Error(`Unbekanntes Medium: ${id}`);
  return m;
}

/** Wert eines Mediums: Kaufpreis, angepasst an Reichweite und Glaubwürdigkeit */
export function mediumValue(m: Medium): number {
  const d = MEDIA[m.kind];
  return d.price * clamp(0.6 + (m.reach - d.reach) / 100 + (m.cred - d.cred) / 150, 0.2, 2);
}

export const mediaValue = (g: GameState) => (g.media ?? []).reduce((s, m) => s + mediumValue(m), 0);

/** Laufende Kosten minus Werbeeinnahmen; gut geführte Medien tragen sich fast selbst. */
export function mediumNet(m: Medium): number {
  const d = MEDIA[m.kind];
  const income = d.upkeep * 0.85 * (m.reach / d.reach) * (m.cred / d.cred);
  return d.upkeep - income;
}

export const mediaCost = (g: GameState) => (g.media ?? []).reduce((s, m) => s + mediumNet(m), 0);

/** Wie stark ein Bericht wirkt: 0 bis etwa 0,1 */
export const reportPower = (m: Medium) => (m.reach / 100) * (m.cred / 100) * 0.14;

export function canBuy(g: GameState, kind: MediaKind): { ok: boolean; msg: string } {
  const d = MEDIA[kind];
  if (g.firm.stage < d.minStage) return { ok: false, msg: `Eine ${d.label} kann sich erst eine größere Kanzlei leisten.` };
  if (g.media.some((m) => m.kind === kind)) return { ok: false, msg: `Du hast schon einen ${d.label}.` };
  if (g.cash < d.price) return { ok: false, msg: 'Dafür fehlt das Bargeld.' };
  return { ok: true, msg: '' };
}

export function buyMedium(g: GameState, kind: MediaKind): { ok: boolean; msg: string } {
  const check = canBuy(g, kind);
  if (!check.ok) return check;
  const d = MEDIA[kind];
  g.cash -= d.price;
  g.media.push({ id: newId(g, 'md'), kind, name: d.name, reach: d.reach, cred: d.cred, colored: [], readyDay: g.day, paid: d.price });
  addNews(g, `${g.firm.name} übernimmt ${d.name}. Kritiker fürchten um die Unabhängigkeit.`, null, 0);
  return { ok: true, msg: `${d.name} gehört jetzt der Kanzlei.` };
}

export function sellMedium(g: GameState, id: string): { ok: boolean; msg: string } {
  const m = medium(g, id);
  const price = Math.round(mediumValue(m));
  g.cash += price;
  g.media = g.media.filter((x) => x.id !== id);
  return { ok: true, msg: `${m.name} ist verkauft für ${price.toLocaleString('de-DE')} $.` };
}

export function actionCost(m: Medium, a: MediaAction): number {
  const d = MEDIA[m.kind];
  if (a === 'serious') return d.upkeep * 10;
  if (a === 'marketing') return Math.round(d.price * 0.06);
  return 0;
}

/**
 * Ein Bericht. target ist eine Firma (push, attack) oder ein Rivale (rival).
 * Gibt eine Meldung für den Spieler zurück.
 */
export function publish(g: GameState, id: string, a: MediaAction, target?: string): { ok: boolean; msg: string } {
  const m = medium(g, id);
  if (g.day < m.readyDay) return { ok: false, msg: `Die Redaktion von ${m.name} ist erst in ${m.readyDay - g.day} Tagen wieder frei.` };
  const cost = actionCost(m, a);
  if (g.cash < cost) return { ok: false, msg: 'Dafür fehlt das Geld.' };
  const p = reportPower(m);
  let msg = '';
  switch (a) {
    case 'push':
    case 'attack': {
      if (!target) return { ok: false, msg: 'Über welche Firma?' };
      const c = company(g, target);
      const dir = a === 'push' ? 1 : -1;
      applyImpact(c, dir * p);
      addNews(g, a === 'push' ? `${m.name}: „${c.name} vor dem großen Durchbruch“` : `${m.name}: „Was ${c.name} verschweigt“`, c.id, dir as 1 | -1);
      // Wer vom eigenen Bericht profitiert, manipuliert den Markt.
      const pos = g.positions[c.id];
      const aligned = pos && Math.sign(pos.qty) === dir ? Math.abs(pos.qty * c.price) : 0;
      if (aligned > 10_000) {
        const s = 4 + 120 * p + 3 * Math.log10(aligned / 10_000);
        addSuspicion(g, s);
        msg = `Der Bericht bewegt ${c.ticker} um etwa ${(p * 70).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %. Weil du selbst positioniert bist, wird die Aufsicht hellhörig.`;
      } else {
        addSuspicion(g, 1);
        msg = `Der Bericht bewegt ${c.ticker} um etwa ${(p * 70).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %.`;
      }
      break;
    }
    case 'rival': {
      if (!target || !g.rivals.some((x) => x.id === target && x.alive)) return { ok: false, msg: 'Über wen?' };
      const r = rival(g, target);
      r.rep = clamp(r.rep - (3 + m.reach / 10) * (m.cred / 70), 0, 100);
      r.capital *= 1 - p * 0.3;
      r.hostility = clamp(r.hostility + 15, 0, 100);
      addNews(g, `${m.name} enthüllt fragwürdige Geschäfte bei ${r.name}.`, null, -1);
      msg = `Die Geschichte über ${r.name} sitzt. ${r.boss} wird sich rächen wollen.`;
      break;
    }
    case 'image': {
      // Wer ständig über sich selbst berichtet, wirkt bald wie Werbung.
      const recent = m.colored.filter((x) => g.day - x <= 30).length;
      const gain = (0.6 + (m.reach / 25) * (m.cred / 100)) / (1 + recent * 0.5);
      addRep(g, gain);
      msg = `Das Porträt kommt gut an. Ruf +${gain.toLocaleString('de-DE', { maximumFractionDigits: 1 })}.`;
      break;
    }
    case 'quash': {
      const drop = 8 + (m.reach / 4) * (m.cred / 100);
      g.life.press = clamp(g.life.press - drop, 0, 100);
      msg = `Die Geschichte erscheint nicht. Presseinteresse −${Math.round(drop)}.`;
      break;
    }
    case 'serious':
      ownerCash(g, -cost);
      m.cred = clamp(m.cred + 8, 0, 100);
      msg = `Eine aufwendige Recherche. Glaubwürdigkeit von ${m.name} steigt.`;
      break;
    case 'marketing': {
      ownerCash(g, -cost);
      const cap = Math.min(100, MEDIA[m.kind].reach * 1.8);
      m.reach = clamp(m.reach + 4, 0, cap);
      msg = `${m.name} erreicht mehr Menschen.`;
      break;
    }
  }
  if (ACTIONS[a].colored) {
    m.cred = clamp(m.cred - (a === 'image' ? 3 : 6), 0, 100);
    m.colored.push(g.day);
    m.colored = m.colored.filter((d) => g.day - d <= 40);
  }
  m.readyDay = g.day + COOLDOWN;
  return { ok: true, msg };
}

/** Täglich: Glaubwürdigkeit erholt sich, Journalisten murren, Rivalen schreiben zurück. */
export function dailyMedia(g: GameState): void {
  for (const m of g.media) {
    const d = MEDIA[m.kind];
    const recent = m.colored.filter((x) => g.day - x <= 30).length;
    if (recent === 0) m.cred = clamp(m.cred + 0.15, 0, d.cred + 10);
    if (m.cred < 35) m.reach = clamp(m.reach - 0.05, 1, 100);
    // Zu viel Auftragsschreiberei: Ein Journalist kündigt und packt aus.
    if (recent >= 4 && rand(g) < 0.012 * (recent - 3)) {
      m.cred = clamp(m.cred - 10, 0, 100);
      m.colored = [];
      g.life.press = clamp(g.life.press + 15, 0, 100);
      addSuspicion(g, 8);
      addNews(g, `Ex-Redakteur von ${m.name}: „Wir haben auf Bestellung von ${g.firm.name} geschrieben.“`, null, -1);
      addMail(g, `Redaktion ${m.name}`, 'Kündigung und Interview', 'Ein Redakteur hat gekündigt und einem Konkurrenzblatt alles erzählt. Die Aufsicht liest mit.');
    }
  }
  // Medienkrieg: Rivalen mit eigenen Blättern schreiben gegen die Kanzlei.
  const hostile = g.rivals.filter((r) => r.alive && r.hostility > 55 && r.capital > 10_000_000);
  if (hostile.length && rand(g) < 0.01 * hostile.length) {
    const r = hostile[Math.floor(rand(g) * hostile.length)];
    const own = Math.max(0, ...g.media.map((m) => reportPower(m)));
    const hit = own > 0.03 ? 1 : 2.5;
    addRep(g, -hit);
    g.life.press = clamp(g.life.press + 6, 0, 100);
    addNews(g, `Ein Blatt aus dem Umfeld von ${r.name} schießt gegen ${g.firm.name}.`, null, -1);
    r.lastMove = 'Hetzartikel über dich lanciert';
  }
}

import { addRep, ownerCash } from './firm';
import { addMail, addNews } from './log';
import { clamp, newId, pick, rand } from './rng';
import { addSuspicion } from './suspicion';
import { takeOut } from './life';
import type { GameState, OffshoreOffer } from './types';

// Offshore-Konten: spät, selten und sehr riskant. Die Kanzlei schafft das Geld von Anlegern
// außer Landes und kassiert eine Provision. Je größer der Betrag, desto kleiner der Prozentsatz,
// in Dollar steigt die Provision aber leicht. Jeder Transfer erhöht den Verdacht.

export const BANKS = ['Cayman Meridian Trust', 'Banque Lémanique Privée', 'Panorama Fiduciary', 'Isle of Saints Bank'];
const CLIENTS = [
  'Viktor Salenko',
  'Rafael Montenegro',
  'Philippa Crane-Morrow',
  'Konrad Basler',
  'Teodor Varga',
  'Ein Rohstoffhändler aus Genf',
  'Ein Bauunternehmer aus Miami',
  'Ein Reeder aus Piräus',
];

export const MIN_STAGE = 2;
export const MIN_SHADOW = 40;
export const MAX_LAYERS = 3;
const OFFER_DAYS = 7;
const MAX_AMOUNT = [5e8, 2e9, 5e9, 5e10, 2e11];

export const offshoreUnlocked = (g: GameState) => g.firm.stage >= MIN_STAGE && g.firm.repShadow >= MIN_SHADOW;

/** Provision in Dollar: 50 Mio. $ bringen 50.000 $, 200 Mrd. $ etwa 392.000 $. */
export function offshoreFee(amount: number): number {
  return Math.round(50_000 * Math.pow(amount / 5e7, 0.2477));
}

/** Verdacht je Betrag: 50 Mio. $ +5, 1 Mrd. $ +10, 10 Mrd. $ +20, 50 Mrd. $ +30, 200 Mrd. $ +40 */
const SUS_POINTS: [number, number][] = [
  [5e7, 5],
  [1e9, 10],
  [1e10, 20],
  [5e10, 30],
  [2e11, 40],
];

export function offshoreSuspicion(amount: number): number {
  const x = Math.log10(Math.max(amount, SUS_POINTS[0][0]));
  for (let i = 1; i < SUS_POINTS.length; i++) {
    const [a0, s0] = SUS_POINTS[i - 1];
    const [a1, s1] = SUS_POINTS[i];
    const x0 = Math.log10(a0);
    const x1 = Math.log10(a1);
    if (x <= x1) return s0 + ((x - x0) / (x1 - x0)) * (s1 - s0);
  }
  return SUS_POINTS[SUS_POINTS.length - 1][1];
}

/** Tarnen über Briefkastenfirmen: je Schicht ein Viertel weniger Verdacht, aber Gebühren, Zeit und ein Mitwisser mehr. */
export const layerSuspicion = (o: { suspicion: number }, layers: number) => o.suspicion * (1 - 0.25 * layers);
export const layerCost = (o: { fee: number }, layers: number) => Math.round(o.fee * 0.25 * layers);
export const layerDays = (layers: number) => 3 + 4 * layers;

export function makeOffer(g: GameState): OffshoreOffer {
  const max = MAX_AMOUNT[g.firm.stage];
  const amount = Math.round(Math.pow(10, Math.log10(5e7) + rand(g) * (Math.log10(max) - Math.log10(5e7))) / 1e6) * 1e6;
  const offer: OffshoreOffer = {
    id: newId(g, 'os'),
    client: pick(g, CLIENTS),
    amount,
    fee: offshoreFee(amount),
    suspicion: Math.round(offshoreSuspicion(amount) * 10) / 10,
    bank: pick(g, BANKS),
    until: g.day + OFFER_DAYS,
  };
  g.offshore.offers.push(offer);
  g.offshore.lastOffer = g.day;
  addMail(
    g,
    offer.client,
    'Eine diskrete Bitte',
    `Ich habe gehört, Ihre Kanzlei sei verschwiegen. Ich möchte ${formatAmount(amount)} außer Landes bringen, zur ${offer.bank}. Für Ihre Mühe biete ich ${offer.fee.toLocaleString('de-DE')} $.\n\nIch erwarte Ihre Antwort binnen einer Woche. Das Angebot finden Sie im Fenster Offshore.`,
  );
  return offer;
}

export function formatAmount(v: number): string {
  if (v >= 1e9) return `${(v / 1e9).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Mrd. $`;
  return `${Math.round(v / 1e6).toLocaleString('de-DE')} Mio. $`;
}

export function acceptOffer(g: GameState, id: string, layers: number): { ok: boolean; msg: string } {
  const o = g.offshore.offers.find((x) => x.id === id);
  if (!o) return { ok: false, msg: 'Das Angebot gibt es nicht mehr.' };
  layers = clamp(Math.round(layers), 0, MAX_LAYERS);
  const cost = layerCost(o, layers);
  if (g.cash < cost) return { ok: false, msg: 'Für die Briefkastenfirmen fehlt das Geld.' };
  ownerCash(g, -cost);
  g.offshore.offers = g.offshore.offers.filter((x) => x.id !== id);
  g.offshore.transfers.unshift({
    id: newId(g, 'tr'),
    client: o.client,
    amount: o.amount,
    fee: o.fee,
    bank: o.bank,
    day: g.day,
    layers,
    sus: layerSuspicion(o, layers),
    doneDay: g.day + layerDays(layers),
    done: false,
  });
  addRep(g, 0, 3);
  return {
    ok: true,
    msg: layers
      ? `Das Geld wandert über ${layers} Briefkastenfirma${layers > 1 ? 'en' : ''}. Abschluss in ${layerDays(layers)} Tagen.`
      : `Die Überweisung läuft direkt. Abschluss in ${layerDays(0)} Tagen.`,
  };
}

export function declineOffer(g: GameState, id: string): { ok: boolean; msg: string } {
  const o = g.offshore.offers.find((x) => x.id === id);
  if (!o) return { ok: false, msg: 'Das Angebot gibt es nicht mehr.' };
  g.offshore.offers = g.offshore.offers.filter((x) => x.id !== id);
  addRep(g, 0, -1);
  goesToRival(g, o);
  return { ok: true, msg: `${o.client} ist enttäuscht und sucht sich jemand anderen.` };
}

/** Eine Absage schickt den Anleger eventuell zur Konkurrenz. */
function goesToRival(g: GameState, o: OffshoreOffer): void {
  const r = g.rivals.find((x) => x.alive && x.style === 'hai') ?? g.rivals.find((x) => x.alive);
  if (!r || rand(g) > 0.5) return;
  r.capital += o.fee;
  r.suspicion = clamp(r.suspicion + o.suspicion * 0.6, 0, 100);
  r.lastMove = `Offshore-Geschäft für ${o.client} übernommen`;
}

// ---------- Eigenes Nummernkonto ----------

export const stashSuspicion = (amount: number) => Math.max(2, 3 + 6 * Math.log10(Math.max(1, amount) / 100_000));
export const STASH_FEE = 0.03;

/** Eigenes Geld auf ein Nummernkonto bringen. Bei einer Verurteilung kommt da niemand ran. */
export function depositStash(g: GameState, amount: number): { ok: boolean; msg: string } {
  if (!offshoreUnlocked(g) && g.offshore.stash <= 0) return { ok: false, msg: 'Dafür fehlen dir noch die Verbindungen.' };
  amount = Math.round(amount);
  if (amount < 50_000) return { ok: false, msg: 'Unter 50.000 $ lohnt sich der Aufwand nicht.' };
  if (!takeOut(g, amount)) return { ok: false, msg: 'So viel gehört dir nicht, oder es fehlt das Bargeld.' };
  g.offshore.stash += amount * (1 - STASH_FEE);
  addSuspicion(g, stashSuspicion(amount));
  return { ok: true, msg: `${amount.toLocaleString('de-DE')} $ liegen jetzt bei der ${g.offshore.stashBank}, abzüglich ${Math.round(STASH_FEE * 100)} % Gebühr.` };
}

// ---------- Tageslauf ----------

export function dailyOffshore(g: GameState): void {
  const o = g.offshore;
  for (const offer of [...o.offers]) {
    if (g.day > offer.until) {
      o.offers = o.offers.filter((x) => x.id !== offer.id);
      goesToRival(g, offer);
      addMail(g, offer.client, 'Schade', 'Sie haben sich nicht gemeldet. Ich habe andere Wege gefunden.');
    }
  }

  for (const t of o.transfers) {
    if (!t.done && g.day >= t.doneDay) {
      t.done = true;
      ownerCash(g, t.fee);
      g.career.stats.offshore += 1;
      addSuspicion(g, t.sus);
      addMail(g, t.client, 'Angekommen', `Das Geld ist bei der ${t.bank}. ${t.fee.toLocaleString('de-DE')} $ für Sie, wie vereinbart.\n\nIch werde Sie weiterempfehlen. Diskret, versteht sich.`);
    }
    // Jede Briefkastenfirma ist ein Mitwisser, der irgendwann redet.
    if (t.done && t.layers > 0 && rand(g) < 0.0004 * t.layers) {
      addSuspicion(g, 12);
      addNews(g, `Ein Treuhänder aus ${t.bank.includes('Cayman') ? 'George Town' : 'Panama-Stadt'} packt aus und nennt Namen.`, null, -1);
      t.layers -= 1;
    }
  }

  // Datenleck: Unterlagen einer Offshore-Bank landen bei der Presse.
  const banks = new Set(o.transfers.map((t) => t.bank));
  if (o.stash > 0) banks.add(o.stashBank);
  const open = [...banks].filter((b) => !o.leaked.includes(b));
  if (open.length && rand(g) < 0.0015 * open.length) leak(g, pick(g, open));

  if (offshoreUnlocked(g) && o.offers.length === 0) {
    const chance = o.lastOffer < 0 ? 0.06 : 0.006;
    if (rand(g) < chance && g.day - o.lastOffer > 20) makeOffer(g);
  }
}

export function leak(g: GameState, bank: string): number {
  const o = g.offshore;
  o.leaked.push(bank);
  let sus = o.transfers.filter((t) => t.bank === bank && t.done).reduce((s, t) => s + t.sus * 0.6, 0);
  if (o.stashBank === bank && o.stash > 0) sus += 10;
  addNews(g, `Datenleck bei der ${bank}: Zehntausende Kontodaten bei Journalisten.`, null, -1);
  if (sus > 0) {
    addSuspicion(g, sus);
    g.life.press = clamp(g.life.press + 20, 0, 100);
    addMail(g, 'Rechtsabteilung (intern)', `Leak bei der ${bank}`, `Unsere Namen stehen in den Unterlagen. Die Aufsicht wird Fragen stellen. Verdacht +${Math.round(sus)}.`);
  }
  // Die Bank wechselt danach den Namen, das Spiel geht weiter.
  if (o.stashBank === bank) o.stashBank = BANKS.find((b) => !o.leaked.includes(b)) ?? bank;
  return sus;
}


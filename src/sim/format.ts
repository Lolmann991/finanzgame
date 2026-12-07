const money0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const pct1 = new Intl.NumberFormat('de-DE', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });

export const money = (v: number) => money0.format(v);
export const price = (v: number) => money2.format(v);
export const num = (v: number) => num0.format(v);
export const pct = (v: number) => pct1.format(v);

export function bigMoney(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Mrd. $`;
  if (a >= 1e6) return `${(v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Mio. $`;
  return money(v);
}

/** Kurs mit den Nachkommastellen des Instruments, z. B. 1,0912 bei Euro / Dollar */
export function quote(v: number, decimals = 2): string {
  return v.toLocaleString('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

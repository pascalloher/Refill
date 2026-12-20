// Beträge werden als ganze Rappen gespeichert und so angezeigt: 1234 -> "12.34"
export function chf(rappen: number | undefined | null): string {
  const r = Math.round(rappen ?? 0);
  const neg = r < 0;
  const abs = Math.abs(r);
  const fr = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  const rp = (abs % 100).toString().padStart(2, '0');
  return `${neg ? '−' : ''}${fr}.${rp}`;
}

/** "12.50", "12,5", "12" -> 1250. Gibt null zurück, wenn keine gültige Zahl. */
export function zuRappen(text: string): number | null {
  const t = text.trim().replace(/['’\s]/g, '').replace(',', '.').replace('−', '-');
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}

export function datumKurz(d: Date): string {
  return d.toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function zeitKurz(d: Date): string {
  return d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
}
export function tagTitel(d: Date): string {
  return d.toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' });
}
export function heuteIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function isoZuCh(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

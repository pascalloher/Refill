import type { Buchung, Lagerbewegung } from './types';

export const zeitMs = (b: { zeit: { toMillis(): number } | null; clientZeit?: { toMillis(): number } }) =>
  b.zeit?.toMillis() ?? b.clientZeit?.toMillis() ?? Date.now();

export function saldo(buchungen: Buchung[]): number {
  return buchungen.reduce((s, b) => s + (b.betrag || 0), 0);
}

export function saldiJeMitglied(buchungen: Buchung[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const b of buchungen) m.set(b.mitgliedId, (m.get(b.mitgliedId) ?? 0) + (b.betrag || 0));
  return m;
}

/** Buchungen chronologisch mit dem offenen Betrag nach jeder Buchung, neueste zuerst. */
export function mitLaufendemSaldo(buchungen: Buchung[]): (Buchung & { nachher: number })[] {
  const sortiert = [...buchungen].sort((a, b) => zeitMs(a) - zeitMs(b));
  let s = 0;
  return sortiert.map((b) => ({ ...b, nachher: (s += b.betrag || 0) })).reverse();
}

/** Bestand je Produkt und Lagerort: Lagerbewegungen minus Konsum (Storno zählt zurück). */
export function bestand(bewegungen: Lagerbewegung[], buchungen: Buchung[]): Map<string, Map<string, number>> {
  const m = new Map<string, Map<string, number>>();
  const add = (p: string, l: string, n: number) => {
    if (!m.has(p)) m.set(p, new Map());
    const pm = m.get(p)!;
    pm.set(l, (pm.get(l) ?? 0) + n);
  };
  for (const b of bewegungen) add(b.produktId, b.lagerortId, b.menge);
  for (const b of buchungen) {
    if ((b.typ === 'konsum' || b.typ === 'storno') && b.produktId && b.lagerortId) add(b.produktId, b.lagerortId, -(b.menge ?? 0));
  }
  return m;
}

export const menge = (m: Map<string, Map<string, number>>, p: string, l: string) => m.get(p)?.get(l) ?? 0;

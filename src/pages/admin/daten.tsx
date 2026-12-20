import { createContext, useContext, type ReactNode } from 'react';
import { useSammlung } from '../../lib/hooks';
import { useVerein } from '../../lib/sitzung';
import type {
  Bezugsort, Buchung, Einkauf, Helfertag, Kassabuchung, Lagerbewegung, Lagerort, Mitglied, Produkt
} from '../../lib/types';

export interface Daten {
  mitglieder: Mitglied[];
  produkte: Produkt[];
  lagerorte: Lagerort[];
  bezugsorte: Bezugsort[];
  buchungen: Buchung[];
  lager: Lagerbewegung[];
  einkaeufe: Einkauf[];
  kassa: Kassabuchung[];
  helfertage: Helfertag[];
  laedt: boolean;
  fehler: string | null;
  pfad: string;
  kannAendern: boolean;
}

const Ctx = createContext<Daten | null>(null);

export function DatenProvider({ children }: { children: ReactNode }) {
  const { vid, zugang } = useVerein();
  const p = `vereine/${vid}`;
  const m = useSammlung<Mitglied>(`${p}/mitglieder`);
  const pr = useSammlung<Produkt>(`${p}/produkte`);
  const l = useSammlung<Lagerort>(`${p}/lagerorte`);
  const b = useSammlung<Bezugsort>(`${p}/bezugsorte`);
  const bu = useSammlung<Buchung>(`${p}/buchungen`);
  const lb = useSammlung<Lagerbewegung>(`${p}/lagerbewegungen`);
  const e = useSammlung<Einkauf>(`${p}/einkaeufe`);
  const k = useSammlung<Kassabuchung>(`${p}/kassabuch`);
  const h = useSammlung<Helfertag>(`${p}/helfertage`);
  const alle = [m, pr, l, b, bu, lb, e, k, h];
  const wert: Daten = {
    mitglieder: [...m.daten].sort((a, c) => a.name.localeCompare(c.name) || a.vorname.localeCompare(c.vorname)),
    produkte: [...pr.daten].sort((a, c) => (a.sortierung ?? 0) - (c.sortierung ?? 0) || a.name.localeCompare(c.name)),
    lagerorte: l.daten, bezugsorte: b.daten, buchungen: bu.daten, lager: lb.daten,
    einkaeufe: [...e.daten].sort((a, c) => c.datum.localeCompare(a.datum)),
    kassa: [...k.daten].sort((a, c) => c.datum.localeCompare(a.datum) || (c.zeit?.toMillis() ?? 0) - (a.zeit?.toMillis() ?? 0)),
    helfertage: [...h.daten].sort((a, c) => c.von.toMillis() - a.von.toMillis()),
    laedt: alle.some((x) => x.laedt),
    fehler: alle.find((x) => x.fehler)?.fehler ?? null,
    pfad: p,
    kannAendern: zugang.rolle === 'kassier' || zugang.email === ''
  };
  return <Ctx.Provider value={wert}>{children}</Ctx.Provider>;
}

export function useDaten(): Daten {
  const d = useContext(Ctx);
  if (!d) throw new Error('useDaten ausserhalb der Verwaltung');
  return d;
}

export const mitgliedName = (ms: Mitglied[], id: string) => {
  const x = ms.find((m) => m.id === id);
  return x ? `${x.name} ${x.vorname}` : 'unbekannt';
};

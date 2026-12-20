import type { Timestamp } from 'firebase/firestore';

export type Rolle = 'mitglied' | 'helfer' | 'kassier' | 'revisor';

export interface Verein {
  id: string;
  name: string;
  kurz: string;
  farbe: string;
  logoPfad?: string;
  twint?: string;
  schuldengrenze?: number; // Rappen
  stornoMinuten?: number;
}

export interface Zugang { email: string; mitgliedId: string; rolle: Rolle; }

export interface Mitglied {
  id: string;
  name: string;
  vorname: string;
  email: string;
  telefon: string;
  rolle: Rolle;
  aktiv: boolean;
  referenz: string;
  beitragsbefreit: boolean;
}

export interface Produkt {
  id: string;
  name: string;
  kategorie: string;
  preis: number; // Rappen
  farbe: string;
  aktiv: boolean;
  sortierung: number;
  einheit: string;
  mindestbestand: Record<string, number>; // lagerortId -> Menge
}

export interface Lagerort { id: string; name: string; aktiv: boolean; konsum: boolean; }
export interface Bezugsort { id: string; name: string; aktiv: boolean; lagerortId: string; }

export interface Helfertag {
  id: string;
  anlass: string;
  von: Timestamp;
  bis: Timestamp;
  mitteilung: string;
}

export type BuchungTyp = 'konsum' | 'storno' | 'zahlung' | 'uebertrag' | 'korrektur';

export interface Buchung {
  id: string;
  typ: BuchungTyp;
  mitgliedId: string;
  betrag: number; // Rappen; > 0 erhöht den offenen Betrag
  zeit: Timestamp | null;
  clientZeit?: Timestamp;
  erfasstVon: string;
  // Konsum / Storno
  produktId?: string;
  produktName?: string;
  menge?: number;
  preis?: number;
  bezugsortId?: string;
  lagerortId?: string;
  helfertagId?: string | null;
  bezug?: string;
  // Kassier
  art?: 'twint' | 'bar' | 'bank';
  text?: string;
  datum?: string;
  beitrag?: number;
}

export type LagerTyp = 'einkauf' | 'korrektur' | 'umlagerung' | 'inventur' | 'anfang';
export interface Lagerbewegung {
  id: string;
  typ: LagerTyp;
  produktId: string;
  lagerortId: string;
  menge: number;
  grund: string;
  einkaufId?: string;
  zeit: Timestamp | null;
  erfasstVon: string;
}

export interface EinkaufPosition { produktId: string | null; text: string; menge: number; betrag: number; lagerortId: string | null; }
export interface Einkauf {
  id: string;
  datum: string;
  lieferant: string;
  total: number;
  zahlungsart: 'vereinskarte' | 'bar' | 'privat';
  bezahltVon: string;
  positionen: EinkaufPosition[];
  belegPfad: string | null;
  status: 'entwurf' | 'freigegeben';
  rueckerstattet: boolean;
}

export type KassaTyp = 'einnahme' | 'ausgabe' | 'bezug' | 'einzahlung' | 'differenz' | 'anfang';
export interface Kassabuchung { id: string; datum: string; text: string; betrag: number; typ: KassaTyp; zeit: Timestamp | null; erfasstVon: string; }

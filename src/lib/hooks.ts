import { useEffect, useState } from 'react';
import {
  collection, doc, onSnapshot, query, type QueryConstraint, type DocumentData
} from 'firebase/firestore';
import { db } from './firebase';

export interface Lade<T> { daten: T; laedt: boolean; fehler: string | null; }

/** Live-Abfrage einer Sammlung unter vereine/{vid}/... */
/** `schluessel` beschreibt die Bedingungen; ändert er sich, wird die Abfrage neu gestartet. */
export function useSammlung<T extends { id: string }>(
  pfad: string | null,
  bedingungen: QueryConstraint[] = [],
  schluessel = ''
): Lade<T[]> {
  const [zustand, setZustand] = useState<Lade<T[]>>({ daten: [], laedt: true, fehler: null });
  useEffect(() => {
    if (!pfad) { setZustand({ daten: [], laedt: false, fehler: null }); return; }
    const q = query(collection(db, pfad), ...bedingungen);
    return onSnapshot(
      q,
      (snap) => setZustand({ daten: snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }) as T), laedt: false, fehler: null }),
      (e) => setZustand({ daten: [], laedt: false, fehler: e.message })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pfad, schluessel]);
  return zustand;
}

export function useDokument<T extends { id: string }>(pfad: string | null): Lade<T | null> {
  const [zustand, setZustand] = useState<Lade<T | null>>({ daten: null, laedt: true, fehler: null });
  useEffect(() => {
    if (!pfad) { setZustand({ daten: null, laedt: false, fehler: null }); return; }
    return onSnapshot(
      doc(db, pfad),
      (snap) => setZustand({ daten: snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null, laedt: false, fehler: null }),
      (e) => setZustand({ daten: null, laedt: false, fehler: e.message })
    );
  }, [pfad]);
  return zustand;
}

import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, type QueryConstraint, type DocumentData } from 'firebase/firestore';
import { db } from './firebase';

export interface Loadable<T> { data: T; loading: boolean; error: string | null; }
type Keyed<T> = Loadable<T> & { source: string };

export function useCollection<T extends { id: string }>(
  path: string | null,
  constraints: QueryConstraint[] = [],
  key = ''
): Loadable<T[]> {
  const source = `${path}|${key}`;
  const [state, setState] = useState<Keyed<T[]> | null>(null);
  useEffect(() => {
    if (!path) return;
    return onSnapshot(
      query(collection(db, path), ...constraints),
      (snap) => setState({ source, data: snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }) as T), loading: false, error: null }),
      (e) => setState({ source, data: [], loading: false, error: e.message })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);
  // Daten des vorherigen Pfads nie anzeigen, z. B. den Saldo des zuletzt gewählten Mitglieds
  return state?.source === source ? state : { data: [], loading: !!path, error: null };
}

export function useDocument<T extends { id: string }>(path: string | null): Loadable<T | null> {
  const source = String(path);
  const [state, setState] = useState<Keyed<T | null> | null>(null);
  useEffect(() => {
    if (!path) return;
    return onSnapshot(
      doc(db, path),
      (snap) => setState({ source, data: snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null, loading: false, error: null }),
      (e) => setState({ source, data: null, loading: false, error: e.message })
    );
  }, [source]);
  return state?.source === source ? state : { data: null, loading: !!path, error: null };
}

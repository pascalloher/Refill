import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, type QueryConstraint, type DocumentData } from 'firebase/firestore';
import { db } from './firebase';

export interface Loadable<T> { data: T; loading: boolean; error: string | null; }

export function useCollection<T extends { id: string }>(
  path: string | null,
  constraints: QueryConstraint[] = [],
  key = ''
): Loadable<T[]> {
  const [state, setState] = useState<Loadable<T[]>>({ data: [], loading: true, error: null });
  useEffect(() => {
    if (!path) { setState({ data: [], loading: false, error: null }); return; }
    return onSnapshot(
      query(collection(db, path), ...constraints),
      (snap) => setState({ data: snap.docs.map((d) => ({ id: d.id, ...(d.data() as DocumentData) }) as T), loading: false, error: null }),
      (e) => setState({ data: [], loading: false, error: e.message })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key]);
  return state;
}

export function useDocument<T extends { id: string }>(path: string | null): Loadable<T | null> {
  const [state, setState] = useState<Loadable<T | null>>({ data: null, loading: true, error: null });
  useEffect(() => {
    if (!path) { setState({ data: null, loading: false, error: null }); return; }
    return onSnapshot(
      doc(db, path),
      (snap) => setState({ data: snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null, loading: false, error: null }),
      (e) => setState({ data: null, loading: false, error: e.message })
    );
  }, [path]);
  return state;
}

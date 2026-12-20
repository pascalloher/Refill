import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collectionGroup, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { Verein, Zugang } from './types';

export interface VereinZugang { vereinId: string; zugang: Zugang; }

interface Sitzung {
  user: User | null;
  laedt: boolean;
  zugaenge: VereinZugang[];
  betreiber: boolean;
}

const Ctx = createContext<Sitzung>({ user: null, laedt: true, zugaenge: [], betreiber: false });

export function SitzungProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLaedt, setAuthLaedt] = useState(true);
  const [zugaenge, setZugaenge] = useState<VereinZugang[]>([]);
  const [zLaedt, setZLaedt] = useState(false);
  const [betreiber, setBetreiber] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setAuthLaedt(false); }), []);

  useEffect(() => {
    if (!user || !user.emailVerified || !user.email) { setZugaenge([]); setBetreiber(false); return; }
    setZLaedt(true);
    getDoc(doc(db, 'betreiber', user.uid)).then((s) => setBetreiber(s.exists())).catch(() => setBetreiber(false));
    const q = query(collectionGroup(db, 'zugang'), where('email', '==', user.email.toLowerCase()));
    return onSnapshot(q, (snap) => {
      setZugaenge(snap.docs.map((d) => ({ vereinId: d.ref.parent.parent!.id, zugang: d.data() as Zugang })));
      setZLaedt(false);
    }, () => { setZugaenge([]); setZLaedt(false); });
  }, [user]);

  return <Ctx.Provider value={{ user, laedt: authLaedt || zLaedt, zugaenge, betreiber }}>{children}</Ctx.Provider>;
}

export const useSitzung = () => useContext(Ctx);

// ---------- aktueller Verein ----------
interface VereinCtx { verein: Verein; zugang: Zugang; vid: string; }
const VCtx = createContext<VereinCtx | null>(null);

export function VereinProvider({ vid, children, fallback }: { vid: string; children: ReactNode; fallback: ReactNode }) {
  const { zugaenge, betreiber } = useSitzung();
  const z = zugaenge.find((x) => x.vereinId === vid)?.zugang
    ?? (betreiber ? { email: '', mitgliedId: '', rolle: 'kassier' as const } : undefined);
  const [verein, setVerein] = useState<Verein | null>(null);
  useEffect(() => {
    if (!z) return;
    return onSnapshot(doc(db, 'vereine', vid), (s) => setVerein(s.exists() ? ({ id: s.id, ...s.data() } as Verein) : null));
  }, [vid, !!z]);
  useEffect(() => {
    if (verein?.farbe) document.documentElement.style.setProperty('--akzent', verein.farbe);
  }, [verein?.farbe]);
  if (!z || !verein) return <>{fallback}</>;
  return <VCtx.Provider value={{ verein, zugang: z, vid }}>{children}</VCtx.Provider>;
}

export function useVerein(): VereinCtx {
  const v = useContext(VCtx);
  if (!v) throw new Error('useVerein ausserhalb eines Vereins');
  return v;
}

export const istAdminRolle = (r: string) => r === 'kassier';
export const siehtVerwaltung = (r: string) => r === 'kassier' || r === 'revisor';

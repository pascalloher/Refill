import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collectionGroup, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { Access, Club } from './types';
import { normalizeEmail } from './text';

export interface ClubAccess { clubId: string; access: Access; }

interface Session {
  user: User | null;
  loading: boolean;
  accesses: ClubAccess[];
  operator: boolean;
}

const SessionContext = createContext<Session>({ user: null, loading: true, accesses: [], operator: false });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [accesses, setAccesses] = useState<ClubAccess[]>([]);
  const [accessLoading, setAccessLoading] = useState(false);
  const [operator, setOperator] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setAuthLoading(false); }), []);

  useEffect(() => {
    if (!user || !user.emailVerified || !user.email) { setAccesses([]); setOperator(false); return; }
    setAccessLoading(true);
    getDoc(doc(db, 'operators', user.uid)).then((s) => setOperator(s.exists())).catch(() => setOperator(false));
    const q = query(collectionGroup(db, 'access'), where('email', '==', normalizeEmail(user.email)));
    return onSnapshot(q, (snap) => {
      setAccesses(snap.docs.map((d) => ({ clubId: d.ref.parent.parent!.id, access: d.data() as Access })));
      setAccessLoading(false);
    }, () => { setAccesses([]); setAccessLoading(false); });
  }, [user]);

  return (
    <SessionContext.Provider value={{ user, loading: authLoading || accessLoading, accesses, operator }}>
      {children}
    </SessionContext.Provider>
  );
}

export const useSession = () => useContext(SessionContext);

interface ClubContextValue { club: Club; access: Access; clubId: string; }
const ClubContext = createContext<ClubContextValue | null>(null);

export function ClubProvider({ clubId, children, fallback }: { clubId: string; children: ReactNode; fallback: ReactNode }) {
  const { accesses, operator } = useSession();
  const access = accesses.find((x) => x.clubId === clubId)?.access
    ?? (operator ? { email: '', memberId: '', role: 'treasurer' as const } : undefined);
  const [club, setClub] = useState<Club | null>(null);
  useEffect(() => {
    if (!access) return;
    return onSnapshot(doc(db, 'clubs', clubId), (s) => setClub(s.exists() ? ({ id: s.id, ...s.data() } as Club) : null));
  }, [clubId, !!access]);
  useEffect(() => {
    if (club?.color) document.documentElement.style.setProperty('--accent', club.color);
  }, [club?.color]);
  if (!access || !club) return <>{fallback}</>;
  return <ClubContext.Provider value={{ club, access, clubId }}>{children}</ClubContext.Provider>;
}

export function useClub(): ClubContextValue {
  const value = useContext(ClubContext);
  if (!value) throw new Error('useClub outside of ClubProvider');
  return value;
}

export const canSeeAdmin = (role: string) => role === 'treasurer' || role === 'auditor';

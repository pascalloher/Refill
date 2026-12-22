import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collectionGroup, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { Access, Club } from './types';
import { normalizeEmail } from './text';
import { useDocument } from './hooks';

export interface ClubAccess { clubId: string; access: Access; }

interface Session {
  user: User | null;
  loading: boolean;
  accesses: ClubAccess[];
  operator: boolean;
  error: boolean;
}
interface Rights { uid: string; accesses: ClubAccess[] | null; operator: boolean | null; error: boolean; }

const SessionContext = createContext<Session>({ user: null, loading: true, accesses: [], operator: false, error: false });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [rights, setRights] = useState<Rights | null>(null);

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setAuthLoading(false); }), []);

  useEffect(() => {
    if (!user || !user.emailVerified || !user.email) return;
    let active = true;
    const uid = user.uid;
    const update = (patch: Partial<Rights>) => {
      if (active) setRights((r) => ({ ...(r?.uid === uid ? r : { uid, accesses: null, operator: null, error: false }), ...patch }));
    };
    getDoc(doc(db, 'operators', uid)).then((s) => update({ operator: s.exists() }), () => update({ operator: false }));
    const q = query(collectionGroup(db, 'access'), where('email', '==', normalizeEmail(user.email)));
    const stop = onSnapshot(q, (snap) => {
      update({ accesses: snap.docs.map((d) => ({ clubId: d.ref.parent.parent!.id, access: d.data() as Access })), error: false });
    }, () => update({ accesses: [], error: true }));
    return () => { active = false; stop(); };
  }, [user]);

  const current = user && rights?.uid === user.uid ? rights : null;
  const rightsLoading = !!user?.emailVerified && (!current || current.accesses === null || current.operator === null);
  return (
    <SessionContext.Provider value={{
      user, loading: authLoading || rightsLoading, accesses: current?.accesses ?? [], operator: current?.operator ?? false, error: current?.error ?? false
    }}>
      {children}
    </SessionContext.Provider>
  );
}

export const useSession = () => useContext(SessionContext);

interface ClubContextValue { club: Club; access: Access; clubId: string; }
const ClubContext = createContext<ClubContextValue | null>(null);

export function ClubProvider({ clubId, children, fallback, noAccess }: { clubId: string; children: ReactNode; fallback: ReactNode; noAccess: ReactNode }) {
  const { accesses, operator, loading } = useSession();
  const access = accesses.find((x) => x.clubId === clubId)?.access
    ?? (operator ? { email: '', memberId: '', role: 'treasurer' as const } : undefined);
  const { data: club, loading: clubLoading } = useDocument<Club>(access ? `clubs/${clubId}` : null);
  useEffect(() => {
    if (club?.color) document.documentElement.style.setProperty('--accent', club.color);
    return () => { document.documentElement.style.removeProperty('--accent'); };
  }, [club?.color]);
  if (!access) return <>{loading ? fallback : noAccess}</>;
  if (!club) return <>{clubLoading ? fallback : noAccess}</>;
  return <ClubContext.Provider value={{ club, access, clubId }}>{children}</ClubContext.Provider>;
}

export function useClub(): ClubContextValue {
  const value = useContext(ClubContext);
  if (!value) throw new Error('useClub outside of ClubProvider');
  return value;
}

export const canSeeAdmin = (role: string) => role === 'treasurer' || role === 'auditor';

import { signOut } from 'firebase/auth';
import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from 'firebase/firestore';
import { auth, db } from './firebase';

// Löscht beim Abmelden den Offline-Speicher, damit auf gemeinsamen Geräten keine Daten zurückbleiben
export async function signOutAndClear() {
  const synced = await Promise.race([
    waitForPendingWrites(db).then(() => true, () => false),
    new Promise<boolean>((resolve) => window.setTimeout(() => resolve(false), 3000))
  ]);
  if (!synced && !window.confirm('Es gibt Buchungen, die noch nicht übertragen sind. Sie werden erst übertragen, wenn du dich auf diesem Gerät wieder anmeldest. Trotzdem abmelden?')) return;
  await signOut(auth);
  if (synced) await clearLocalData();
  window.location.replace('/');
}

export async function clearLocalData() {
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch { }
}

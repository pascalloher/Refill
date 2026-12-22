import { useRef, useState } from 'react';
import { ActionError } from './actions';
import { UploadError } from './upload';

const TIMEOUT_MS = 15000;

function message(e: unknown): string {
  if (e instanceof ActionError || e instanceof UploadError) return e.message;
  if ((e as { code?: string })?.code === 'permission-denied') {
    return 'Nicht erlaubt oder bereits verbucht. Bitte Seite neu laden und prüfen, bevor du es nochmals versuchst.';
  }
  return (e as Error)?.message ?? 'Das hat nicht geklappt.';
}

// Firestore wartet ohne Verbindung endlos; ein zweiter Klick würde doppelt buchen
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);

  async function submit(action: () => Promise<unknown>): Promise<boolean> {
    if (running.current) return false;
    if (!navigator.onLine) { setError('Keine Verbindung. In der Verwaltung kann nur online gebucht werden.'); return false; }
    running.current = true;
    setBusy(true); setError('');
    const timer = window.setTimeout(() => setError('Die Verbindung ist langsam. Bitte warten und nicht nochmals erfassen.'), TIMEOUT_MS);
    try { await action(); setError(''); return true; }
    catch (e) { setError(message(e)); return false; }
    finally { window.clearTimeout(timer); running.current = false; setBusy(false); }
  }
  return { busy, error, setError, submit };
}

import { registerSW } from 'virtual:pwa-register';

export const build: BuildInfo = __BUILD__;

const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const IDLE_MS = 20000;
let registration: ServiceWorkerRegistration | undefined;
let activate: ((reload?: boolean) => Promise<void>) | undefined;
let waiting = false;
let lastInput = 0;

// Nie mitten in einer Eingabe neu laden: sofort beim Start, sonst nur im Leerlauf und ausserhalb der Verwaltung
function mayReload(): boolean {
  if (lastInput === 0) return true;
  if (Date.now() - lastInput < IDLE_MS || /\/(admin|operator)(\/|$)/.test(window.location.pathname)) return false;
  return !Array.from(document.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"]), textarea')).some((i) => i.value);
}

function activateWhenIdle() {
  if (waiting && mayReload()) activate?.(true);
}

export function startUpdateChecks() {
  if (!('serviceWorker' in navigator)) return;
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { lastInput = Date.now(); }, { passive: true });
  activate = registerSW({
    immediate: true,
    onNeedRefresh() { waiting = true; activateWhenIdle(); },
    onRegisteredSW(_url, r) {
      registration = r;
      setInterval(() => r?.update().catch(() => {}), CHECK_INTERVAL_MS);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r?.update().catch(() => {}); });
    }
  });
  setInterval(activateWhenIdle, 5000);
}

export async function fetchLiveBuild(): Promise<BuildInfo | null> {
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.commit === 'string' && typeof data?.buildTime === 'string' ? data as BuildInfo : null;
  } catch { return null; }
}

export async function loadNewVersion() {
  try { await registration?.update(); } catch { }
  for (let i = 0; i < 20 && !waiting; i++) await new Promise((resolve) => setTimeout(resolve, 500));
  if (waiting && activate) await activate(true);
  else window.location.reload();
}

export function formatBuildTime(iso: string | null): string {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

import { registerSW } from 'virtual:pwa-register';

export const build: BuildInfo = __BUILD__;

const CHECK_INTERVAL_MS = 30 * 60 * 1000;
let registration: ServiceWorkerRegistration | undefined;

export function startUpdateChecks() {
  if (!('serviceWorker' in navigator)) return;
  registerSW({
    immediate: true,
    onRegisteredSW(_url, r) {
      registration = r;
      setInterval(() => r?.update(), CHECK_INTERVAL_MS);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r?.update(); });
    }
  });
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
  window.location.reload();
}

export function formatBuildTime(iso: string | null): string {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

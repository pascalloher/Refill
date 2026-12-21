export type ThemePreference = 'system' | 'light' | 'dark';

const KEY = 'refill.theme';
const THEME_COLORS = { light: '#F5F3F0', dark: '#121110' } as const;
const media = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<(p: ThemePreference) => void>();

export function getThemePreference(): ThemePreference {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch { return 'system'; }
}

function effective(p: ThemePreference): 'light' | 'dark' {
  return p === 'system' ? (media.matches ? 'dark' : 'light') : p;
}

function apply(p: ThemePreference) {
  const root = document.documentElement;
  if (p === 'system') delete root.dataset.theme; else root.dataset.theme = p;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.append(meta); }
  meta.content = THEME_COLORS[effective(p)];
}

export function setThemePreference(p: ThemePreference) {
  try { if (p === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p); } catch { }
  apply(p);
  listeners.forEach((l) => l(p));
}

export function onThemeChange(l: (p: ThemePreference) => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function initTheme() {
  apply(getThemePreference());
  media.addEventListener('change', () => apply(getThemePreference()));
  window.addEventListener('storage', (e) => { if (e.key === KEY) { const p = getThemePreference(); apply(p); listeners.forEach((l) => l(p)); } });
}

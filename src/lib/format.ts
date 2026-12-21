export function chf(rappen: number | undefined | null): string {
  const r = Math.round(rappen ?? 0);
  const abs = Math.abs(r);
  const francs = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return `${r < 0 ? '−' : ''}${francs}.${(abs % 100).toString().padStart(2, '0')}`;
}

export function toRappen(text: string): number | null {
  const t = text.trim().replace(/['’\s]/g, '').replace(',', '.').replace('−', '-');
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}

export const formatDate = (d: Date) => d.toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const formatTime = (d: Date) => d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
export const formatDayTitle = (d: Date) => d.toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' });

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function isoToCh(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

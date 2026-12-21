const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u2028\u2029\uFEFF]/g;

export function cleanText(value: string): string {
  return value.normalize('NFC').replace(CONTROL, '').trim();
}

export function cleanMultiline(value: string): string {
  return value.normalize('NFC').replace(/\r\n?/g, '\n').replace(CONTROL, '').trim();
}

export function normalizeEmail(value: string): string {
  return cleanText(value).toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@/\\]+@[^\s@/\\]+\.[^\s@/\\]+$/u.test(value);
}

export function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('de-CH');
}

const collator = new Intl.Collator('de-CH', { sensitivity: 'base', numeric: true });
export const compareText = (a: string, b: string) => collator.compare(a, b);
export const sameText = (a: string, b: string) => collator.compare(cleanText(a), cleanText(b)) === 0;

export function safeFileName(name: string): string {
  const cleaned = name.normalize('NFC').replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^\.+/, '').slice(-100);
  return cleaned || 'datei';
}

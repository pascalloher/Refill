import { toRappen } from './format';
import { cleanText, fold, isValidEmail, normalizeEmail, sameText } from './text';

export interface BalanceRow { lastName: string; firstName: string; email: string; balance: number; }

export function parseBalanceSheet(sheet: unknown[][]): { rows: BalanceRow[]; errors: string[] } {
  const head = (sheet[0] ?? []).map((c) => fold(cleanText(String(c ?? ''))));
  const find = (...names: string[]) => {
    const exact = head.findIndex((h) => names.includes(h));
    return exact >= 0 ? exact : head.findIndex((h) => !h.startsWith('vorname') && names.some((n) => h.includes(n)));
  };
  const iFirst = head.findIndex((h) => h.startsWith('vorname'));
  const iLast = find('name', 'nachname'), iMail = find('e-mail', 'email', 'mail'), iBalance = find('saldo', 'offener betrag', 'offen');
  if (iLast < 0 || iBalance < 0) return { rows: [], errors: ['Die erste Zeile braucht mindestens die Spalten «Name» und «Saldo».'] };

  const rows: BalanceRow[] = [];
  const errors: string[] = [];
  sheet.slice(1).forEach((r, index) => {
    const lastName = cleanText(String(r[iLast] ?? ''));
    if (!lastName) return;
    const firstName = iFirst >= 0 ? cleanText(String(r[iFirst] ?? '')) : '';
    const where = `Zeile ${index + 2} (${lastName} ${firstName})`;
    const raw = r[iBalance];
    const balance = typeof raw === 'number' ? Math.round(raw * 100) : cleanText(String(raw ?? '')) === '' ? 0 : toRappen(String(raw));
    const email = iMail >= 0 ? normalizeEmail(String(r[iMail] ?? '')) : '';
    if (balance === null || !Number.isFinite(balance)) { errors.push(`${where}: Der Saldo «${String(raw)}» ist keine Zahl.`); return; }
    if (email && !isValidEmail(email)) errors.push(`${where}: Die E-Mail-Adresse ist ungültig.`);
    if (email && rows.some((x) => x.email === email)) errors.push(`${where}: Die E-Mail-Adresse kommt mehrfach vor. Jedes Mitglied braucht eine eigene.`);
    if (rows.some((x) => sameText(x.lastName, lastName) && sameText(x.firstName, firstName))) errors.push(`${where}: Der Name kommt mehrfach vor.`);
    rows.push({ lastName, firstName, email, balance });
  });
  if (rows.length === 0 && errors.length === 0) errors.push('Die Datei enthält keine Mitglieder.');
  return { rows, errors };
}

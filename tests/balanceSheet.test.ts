import { describe, expect, it } from 'vitest';
import { parseBalanceSheet } from '../src/lib/balanceSheet';
import { chf, toRappen } from '../src/lib/format';

describe('Salden-Import', () => {
  it('findet «Name» auch, wenn «Vorname» zuerst kommt', () => {
    const { rows, errors } = parseBalanceSheet([['Vorname', 'Name', 'E-Mail', 'Saldo'], ['Zoë', 'Müller', 'Zoe@Example.ch', 12.35]]);
    expect(errors).toEqual([]);
    expect(rows).toEqual([{ lastName: 'Müller', firstName: 'Zoë', email: 'zoe@example.ch', balance: 1235 }]);
  });
  it('meldet unlesbare Salden, statt 0 zu buchen', () => {
    const { errors } = parseBalanceSheet([['Name', 'Saldo'], ['Müller', 'CHF 12.50']]);
    expect(errors).toHaveLength(1);
  });
  it('leerer Saldo ist 0, Guthaben negativ', () => {
    expect(parseBalanceSheet([['Name', 'Saldo'], ['A', null], ['B', "-1'200.05"]]).rows.map((r) => r.balance)).toEqual([0, -120005]);
  });
  it('meldet doppelte E-Mails und Namen', () => {
    const { errors } = parseBalanceSheet([['Name', 'E-Mail', 'Saldo'], ['A', 'x@y.ch', 1], ['B', 'x@y.ch', 1], ['A', '', 1]]);
    expect(errors).toHaveLength(2);
  });
  it('leere Datei und fehlende Spalten', () => {
    expect(parseBalanceSheet([]).errors).toHaveLength(1);
    expect(parseBalanceSheet([['Vorname', 'Saldo']]).errors).toHaveLength(1);
  });
});

describe('Beträge', () => {
  it('Eingabe und Anzeige', () => {
    expect(["1'234.50", '12,5', '-3', '1.005', 'abc', ''].map(toRappen)).toEqual([123450, 1250, -300, null, null, null]);
    expect([chf(123450), chf(-5), chf(0)]).toEqual(["1'234.50", '−0.05', '0.00']);
  });
});

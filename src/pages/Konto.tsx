import { signOut } from 'firebase/auth';
import { where } from 'firebase/firestore';
import { auth } from '../lib/firebase';
import { useVerein } from '../lib/sitzung';
import { useDokument, useSammlung } from '../lib/hooks';
import { chf, tagTitel, zeitKurz } from '../lib/format';
import { mitLaufendemSaldo, saldo, zeitMs } from '../lib/rechnen';
import type { Bezugsort, Buchung, Mitglied } from '../lib/types';
import AppNav from '../components/AppNav';

const label = (b: Buchung) => {
  switch (b.typ) {
    case 'konsum': return `${b.menge}× ${b.produktName}`;
    case 'storno': return `Rückgängig: ${Math.abs(b.menge ?? 1)}× ${b.produktName}`;
    case 'zahlung': return `Zahlung ${b.art === 'twint' ? 'TWINT' : b.art === 'bar' ? 'bar' : 'Bank'}`;
    case 'uebertrag': return 'Übertrag';
    default: return b.text || 'Korrektur';
  }
};

export default function Konto() {
  const { verein, zugang, vid } = useVerein();
  const p = `vereine/${vid}`;
  const mitglied = useDokument<Mitglied>(zugang.mitgliedId ? `${p}/mitglieder/${zugang.mitgliedId}` : null).daten;
  const buchungen = useSammlung<Buchung>(zugang.mitgliedId ? `${p}/buchungen` : null, [where('mitgliedId', '==', zugang.mitgliedId)], zugang.mitgliedId).daten;
  const orte = useSammlung<Bezugsort>(`${p}/bezugsorte`).daten;
  const offen = saldo(buchungen);
  const liste = mitLaufendemSaldo(buchungen);

  // nach Tagen gruppieren
  const tage: { titel: string; zeilen: typeof liste }[] = [];
  for (const b of liste) {
    const t = tagTitel(new Date(zeitMs(b)));
    if (tage.length === 0 || tage[tage.length - 1].titel !== t) tage.push({ titel: t, zeilen: [] });
    tage[tage.length - 1].zeilen.push(b);
  }
  const referenz = mitglied?.referenz || `${verein.kurz}-${zugang.mitgliedId.slice(0, 6).toUpperCase()}`;

  return (
    <div className="app">
      <div className="app-inhalt">
        <div className="reihe" style={{ justifyContent: 'space-between' }}>
          <h1>Mein Konto</h1>
          <button className="knopf klein" onClick={() => signOut(auth)}>Abmelden</button>
        </div>
        <div className="saldo-karte" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
          <div style={{ color: '#C9C4BE', fontSize: 14 }}>{offen < 0 ? 'Guthaben' : 'Offener Betrag'}</div>
          <div className="betrag">CHF {chf(Math.abs(offen))}</div>
          {verein.schuldengrenze && offen > verein.schuldengrenze ? (
            <div style={{ color: '#FFD27A', fontSize: 14 }}>Bitte begleiche deinen offenen Betrag, er liegt über CHF {chf(verein.schuldengrenze)}.</div>
          ) : null}
        </div>

        <div className="karte stapel">
          <h2>Bezahlen mit TWINT</h2>
          <div className="raster2">
            <div style={{ background: 'var(--grund)', borderRadius: 14, padding: 12 }}>
              <div className="grau klein">TWINT an</div><div style={{ fontWeight: 700 }}>{verein.twint || 'beim Kassier erfragen'}</div>
            </div>
            <div style={{ background: 'var(--grund)', borderRadius: 14, padding: 12 }}>
              <div className="grau klein">Mitteilung</div><div style={{ fontWeight: 700 }}>{referenz}</div>
            </div>
          </div>
          {offen > 0 && (
            <button className="knopf primaer" onClick={() => navigator.clipboard?.writeText(chf(offen).replace("'", ''))}>
              Betrag CHF {chf(offen)} kopieren
            </button>
          )}
          <div className="grau klein">Mit der Mitteilung kann der Kassier deine Zahlung deinem Konto zuordnen. Sie erscheint hier, sobald er sie verbucht hat.</div>
        </div>

        <div className="stapel" style={{ gap: 6 }}>
          <h2>Verlauf</h2>
          {tage.length === 0 && <div className="leer">Noch keine Buchungen.</div>}
          {tage.map((t) => (
            <div key={t.titel}>
              <div className="grau klein" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.6px', padding: '10px 4px 6px' }}>{t.titel}</div>
              <div className="karte" style={{ padding: 0, overflow: 'hidden' }}>
                {t.zeilen.map((b) => (
                  <div key={b.id} className="verlauf-zeile">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 500 }}>{label(b)}</div>
                      <div className="grau klein">
                        {orte.find((o) => o.id === b.bezugsortId)?.name ?? (b.text && b.typ !== 'korrektur' ? b.text : '')}
                        {b.typ === 'konsum' || b.typ === 'storno' ? ` · ${zeitKurz(new Date(zeitMs(b)))}` : ''}
                        {b.helfertagId ? ' · Helfertag' : ''}
                        {b.zeit === null ? ' · wird übertragen' : ''}
                      </div>
                    </div>
                    <div className="num" style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 700 }}>{b.betrag > 0 ? '−' : b.betrag < 0 ? '+' : ''}{chf(Math.abs(b.betrag))}</div>
                      <div className="grau klein">{b.nachher < 0 ? 'Guthaben' : 'Offen'} {chf(Math.abs(b.nachher))}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <AppNav />
    </div>
  );
}

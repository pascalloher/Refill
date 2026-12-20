import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, serverTimestamp, setDoc, Timestamp, where } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { useVerein } from '../lib/sitzung';
import { useSammlung } from '../lib/hooks';
import { chf } from '../lib/format';
import { saldo } from '../lib/rechnen';
import type { Bezugsort, Buchung, Helfertag, Mitglied, Produkt } from '../lib/types';
import { Flasche, hell, Logo } from '../components/Teile';
import AppNav from '../components/AppNav';

interface Posten { id: string; daten: Record<string, unknown>; }
interface Gruppe { produkt: Produkt; posten: Posten[]; betrag: number; helfertag: boolean; mitglied: string; }

export default function Erfassen() {
  const { verein, zugang, vid } = useVerein();
  const p = `vereine/${vid}`;
  const produkte = useSammlung<Produkt>(`${p}/produkte`, [where('aktiv', '==', true)], 'aktiv').daten
    .sort((a, b) => (a.sortierung ?? 0) - (b.sortierung ?? 0) || a.name.localeCompare(b.name));
  const orte = useSammlung<Bezugsort>(`${p}/bezugsorte`, [where('aktiv', '==', true)], 'aktiv').daten;
  const jetzt = useMemo(() => Timestamp.now(), []);
  const helfertage = useSammlung<Helfertag>(`${p}/helfertage`, [where('bis', '>=', jetzt)], 'offen').daten;
  const istHelfer = zugang.rolle === 'helfer' || zugang.rolle === 'kassier';
  const mitglieder = useSammlung<Mitglied>(istHelfer ? `${p}/mitglieder` : null, [where('aktiv', '==', true)], 'aktiv').daten;

  const [fuer, setFuer] = useState(zugang.mitgliedId);
  const darfSaldo = fuer === zugang.mitgliedId || zugang.rolle === 'kassier';
  const meine = useSammlung<Buchung>(fuer && darfSaldo ? `${p}/buchungen` : null, [where('mitgliedId', '==', fuer)], fuer).daten;

  const ortKey = `refill.ort.${vid}`;
  const [ortId, setOrtId] = useState<string>(() => { try { return localStorage.getItem(ortKey) ?? ''; } catch { return ''; } });
  const ort = orte.find((o) => o.id === ortId) ?? orte[0];
  useEffect(() => { if (ort) try { localStorage.setItem(ortKey, ort.id); } catch { /* egal */ } }, [ort?.id]);

  const [filter, setFilter] = useState('Alle');
  const [gruppe, setGruppe] = useState<Gruppe | null>(null);
  const [fehler, setFehler] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const timer = useRef<number>(0);
  useEffect(() => {
    const an = () => setOnline(true), aus = () => setOnline(false);
    window.addEventListener('online', an); window.addEventListener('offline', aus);
    return () => { window.removeEventListener('online', an); window.removeEventListener('offline', aus); };
  }, []);

  const tMs = Date.now();
  const helfertag = helfertage.find((h) => h.von.toMillis() <= tMs && h.bis.toMillis() >= tMs);
  const kategorien = ['Alle', ...Array.from(new Set(produkte.map((x) => x.kategorie).filter(Boolean)))];
  const sichtbar = produkte.filter((x) => filter === 'Alle' || x.kategorie === filter);
  const offen = saldo(meine);
  const fremd = fuer !== zugang.mitgliedId;
  const fuerName = mitglieder.find((m) => m.id === fuer);

  function buchen(produkt: Produkt) {
    if (!ort || !fuer) return;
    setFehler('');
    const ref = doc(collection(db, `${p}/buchungen`));
    const betrag = helfertag ? 0 : produkt.preis;
    const daten = {
      typ: 'konsum', mitgliedId: fuer, produktId: produkt.id, produktName: produkt.name,
      menge: 1, preis: produkt.preis, betrag,
      bezugsortId: ort.id, lagerortId: ort.lagerortId, helfertagId: helfertag?.id ?? null
    };
    setDoc(ref, { ...daten, zeit: serverTimestamp(), clientZeit: Timestamp.now(), erfasstVon: auth.currentUser!.uid })
      .catch((e) => setFehler(`Buchung abgelehnt: ${e.message}`));
    navigator.vibrate?.(30);
    setGruppe((g) => g && g.produkt.id === produkt.id && g.mitglied === fuer
      ? { ...g, posten: [...g.posten, { id: ref.id, daten }], betrag: g.betrag + betrag }
      : { produkt, posten: [{ id: ref.id, daten }], betrag, helfertag: !!helfertag, mitglied: fuer });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setGruppe(null), 8000);
  }

  function rueckgaengig() {
    if (!gruppe) return;
    const g = gruppe;
    setGruppe(null);
    for (const { id, daten: o } of g.posten) {
      setDoc(doc(db, `${p}/buchungen/storno_${id}`), {
        ...o, typ: 'storno', bezug: id, menge: -(o.menge as number), betrag: -(o.betrag as number),
        zeit: serverTimestamp(), clientZeit: Timestamp.now(), erfasstVon: auth.currentUser!.uid
      }).catch((e) => setFehler(`Rückgängig nicht möglich: ${e.message}`));
    }
  }

  const anzahl = (id: string) => (gruppe && gruppe.produkt.id === id ? gruppe.posten.length : 0);

  return (
    <div className="app">
      <div className="app-inhalt">
        <div className="kopf">
          <Logo verein={verein} />
          <div style={{ flex: 1 }}>
            <div className="grau klein">{verein.name}</div>
            <div style={{ fontWeight: 700, fontSize: 18 }}>{fremd ? `Für ${fuerName?.vorname ?? ''} ${fuerName?.name ?? ''}` : 'Getränk erfassen'}</div>
          </div>
          {orte.length > 1 && (
            <select className="eingabe" style={{ width: 'auto', borderRadius: 22 }} aria-label="Bezugsort"
              value={ort?.id} onChange={(e) => setOrtId(e.target.value)}>
              {orte.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          )}
        </div>

        {istHelfer && (
          <label className="feld">Erfassen für
            <select value={fuer} onChange={(e) => { setFuer(e.target.value); setGruppe(null); }}>
              {zugang.mitgliedId && <option value={zugang.mitgliedId}>mich selbst</option>}
              {mitglieder.filter((m) => m.id !== zugang.mitgliedId)
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((m) => <option key={m.id} value={m.id}>{m.name} {m.vorname}</option>)}
            </select>
          </label>
        )}

        {darfSaldo && <div className="saldo-karte">
          <div>
            <div style={{ color: '#C9C4BE', fontSize: 14 }}>{offen < 0 ? 'Guthaben' : 'Offener Betrag'}</div>
            <div className="betrag">CHF {chf(Math.abs(offen))}</div>
          </div>
          {!fremd && <Link className="knopf primaer" to={`/v/${vid}/konto`}>Bezahlen</Link>}
        </div>}

        {helfertag && (
          <div className="banner" role="status">
            <b>Heute Helfertag: {helfertag.anlass}</b><br />
            Getränke offeriert vom Verein. Bitte trotzdem jedes Getränk erfassen, damit das Inventar stimmt.
          </div>
        )}
        {!online && <div className="offline">● Offline – Buchungen werden übertragen, sobald wieder Empfang besteht.</div>}
        {fehler && <div className="fehler">{fehler}</div>}
        {!ort && <div className="hinweis">Es ist noch kein Bezugsort eingerichtet.</div>}
        {!fuer && <div className="hinweis">Dein Zugang ist mit keinem Mitglied verknüpft.</div>}

        {kategorien.length > 2 && (
          <div className="reihe">
            {kategorien.map((k) => <button key={k} className={`chip${filter === k ? ' an' : ''}`} onClick={() => setFilter(k)}>{k}</button>)}
          </div>
        )}

        <div className="produkte">
          {sichtbar.map((x) => (
            <button key={x.id} className="produkt" onClick={() => buchen(x)} disabled={!ort || !fuer}
              aria-label={`${x.name} buchen, CHF ${chf(helfertag ? 0 : x.preis)}`}>
              <div className="bild" style={{ background: hell(x.farbe || '#888888') }}><Flasche farbe={x.farbe || '#888888'} /></div>
              <div className="unten">
                <div>
                  <div style={{ fontWeight: 700 }}>{x.name}</div>
                  <div className="grau num klein">CHF {chf(helfertag ? 0 : x.preis)}</div>
                </div>
                <div className="plus" aria-hidden="true">+</div>
              </div>
              {anzahl(x.id) > 0 && <div className="anzahl">{anzahl(x.id)}</div>}
            </button>
          ))}
        </div>
        {produkte.length === 0 && <div className="leer">Noch keine Produkte eingerichtet.</div>}
      </div>

      {gruppe && (
        <div className="snack" role="status">
          <div><b>{gruppe.posten.length}× {gruppe.produkt.name}</b> · CHF {chf(gruppe.betrag)}{gruppe.helfertag ? ' (offeriert)' : ''}</div>
          <button onClick={rueckgaengig}>Rückgängig</button>
        </div>
      )}
      <AppNav />
    </div>
  );
}

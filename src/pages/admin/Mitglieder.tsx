import { useMemo, useState } from 'react';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { readSheet } from 'read-excel-file/browser';
import { db } from '../../lib/firebase';
import { useVerein } from '../../lib/sitzung';
import { chf, datumKurz, heuteIso, zuRappen } from '../../lib/format';
import { mitLaufendemSaldo, saldiJeMitglied, zeitMs } from '../../lib/rechnen';
import { kassierBuchung } from '../../lib/aktionen';
import type { Mitglied, Rolle } from '../../lib/types';
import { Dialog, Tabelle } from '../../components/Teile';
import { useDaten } from './daten';

const ROLLEN: [Rolle, string][] = [['mitglied', 'Mitglied'], ['helfer', 'Helfer'], ['kassier', 'Kassier'], ['revisor', 'Revisor']];
const leer: Omit<Mitglied, 'id'> = { name: '', vorname: '', email: '', telefon: '', rolle: 'mitglied', aktiv: true, referenz: '', beitragsbefreit: false };

export default function Mitglieder() {
  const { verein } = useVerein();
  const d = useDaten();
  const saldi = useMemo(() => saldiJeMitglied(d.buchungen), [d.buchungen]);
  const [filter, setFilter] = useState('alle');
  const [suche, setSuche] = useState('');
  const [bearbeiten, setBearbeiten] = useState<Mitglied | (Omit<Mitglied, 'id'> & { id?: string }) | null>(null);
  const [detail, setDetail] = useState<Mitglied | null>(null);
  const [importOffen, setImportOffen] = useState(false);

  const liste = d.mitglieder.filter((m) => {
    const s = saldi.get(m.id) ?? 0;
    if (filter === 'offen' && s <= 0) return false;
    if (filter === 'guthaben' && s >= 0) return false;
    if (filter === 'inaktiv' && m.aktiv) return false;
    if (filter !== 'inaktiv' && filter !== 'alle' && !m.aktiv) return false;
    const t = `${m.name} ${m.vorname} ${m.email} ${m.referenz}`.toLowerCase();
    return t.includes(suche.toLowerCase());
  });
  const summe = [...saldi.values()].filter((x) => x > 0).reduce((a, b) => a + b, 0);

  return (
    <>
      <div className="seitenkopf">
        <div><h1>Mitglieder</h1><div className="grau">{d.mitglieder.filter((m) => m.aktiv).length} aktiv · offen CHF {chf(summe)}</div></div>
        {d.kannAendern && (
          <div className="reihe">
            <button className="knopf" onClick={() => setImportOffen(true)}>Salden importieren</button>
            <button className="knopf primaer" onClick={() => setBearbeiten({ ...leer, referenz: `${verein.kurz}-${String(d.mitglieder.length + 1).padStart(3, '0')}` })}>Mitglied hinzufügen</button>
          </div>
        )}
      </div>
      <div className="reihe">
        {[['alle', 'Alle'], ['offen', 'Offener Betrag'], ['guthaben', 'Guthaben'], ['inaktiv', 'Inaktiv']].map(([k, t]) => (
          <button key={k} className={`chip${filter === k ? ' an' : ''}`} onClick={() => setFilter(k)}>{t}</button>
        ))}
        <input className="eingabe" style={{ flex: '1 1 220px', borderRadius: 22 }} placeholder="Suchen" aria-label="Mitglieder suchen" value={suche} onChange={(e) => setSuche(e.target.value)} />
      </div>
      <section className="karte">
        <Tabelle kopf={['Mitglied', 'Rolle', 'Saldo CHF', 'E-Mail', 'Referenz']} rechts={[2]} opt={[1, 3, 4]}>
          {liste.map((m) => {
            const s = saldi.get(m.id) ?? 0;
            return (
              <tr key={m.id} className="klickbar" onClick={() => setDetail(m)}>
                <td><b>{m.name} {m.vorname}</b> {!m.aktiv && <span className="badge">inaktiv</span>}</td>
                <td className="opt">{ROLLEN.find((r) => r[0] === m.rolle)?.[1]}</td>
                <td className="rechts num"><b>{chf(s)}</b> {verein.schuldengrenze && s > verein.schuldengrenze ? <span className="badge gelb">über Grenze</span> : s < 0 ? <span className="badge gruen">Guthaben</span> : null}</td>
                <td className="opt">{m.email || <span className="grau">ohne Login</span>}</td>
                <td className="opt">{m.referenz}</td>
              </tr>
            );
          })}
        </Tabelle>
        {liste.length === 0 && <div className="leer">Keine Mitglieder gefunden.</div>}
      </section>

      {detail && <MitgliedDetail m={detail} schliessen={() => setDetail(null)} bearbeiten={() => { setBearbeiten(detail); setDetail(null); }} />}
      {bearbeiten && <MitgliedForm start={bearbeiten} schliessen={() => setBearbeiten(null)} />}
      {importOffen && <SaldoImport schliessen={() => setImportOffen(false)} />}
    </>
  );
}

function MitgliedForm({ start, schliessen }: { start: Omit<Mitglied, 'id'> & { id?: string }; schliessen: () => void }) {
  const d = useDaten();
  const [m, setM] = useState(start);
  const [fehler, setFehler] = useState('');
  const set = (k: keyof Mitglied, v: unknown) => setM({ ...m, [k]: v });

  async function speichern() {
    setFehler('');
    const email = m.email.trim().toLowerCase();
    if (email && d.mitglieder.some((x) => x.email === email && x.id !== m.id)) { setFehler('Diese E-Mail gehört schon einem anderen Mitglied.'); return; }
    const b = writeBatch(db);
    const ref = m.id ? doc(db, `${d.pfad}/mitglieder/${m.id}`) : doc(collection(db, `${d.pfad}/mitglieder`));
    b.set(ref, { name: m.name.trim(), vorname: m.vorname.trim(), email, telefon: m.telefon.trim(), rolle: m.rolle, aktiv: m.aktiv, referenz: m.referenz.trim(), beitragsbefreit: m.beitragsbefreit });
    const alt = start.email?.trim().toLowerCase();
    if (alt && (alt !== email || !m.aktiv)) b.delete(doc(db, `${d.pfad}/zugang/${alt}`));
    if (email && m.aktiv) b.set(doc(db, `${d.pfad}/zugang/${email}`), { email, mitgliedId: ref.id, rolle: m.rolle });
    try { await b.commit(); schliessen(); } catch (e) { setFehler((e as Error).message); }
  }

  return (
    <Dialog titel={m.id ? 'Mitglied bearbeiten' : 'Mitglied hinzufügen'} schliessen={schliessen}>
      <div className="raster2">
        <label className="feld">Name<input value={m.name} onChange={(e) => set('name', e.target.value)} /></label>
        <label className="feld">Vorname<input value={m.vorname} onChange={(e) => set('vorname', e.target.value)} /></label>
      </div>
      <label className="feld">E-Mail (für die Anmeldung, leer = ohne App)<input type="email" value={m.email} onChange={(e) => set('email', e.target.value)} /></label>
      <div className="raster2">
        <label className="feld">Telefon<input value={m.telefon} onChange={(e) => set('telefon', e.target.value)} /></label>
        <label className="feld">Referenz für Zahlungen<input value={m.referenz} onChange={(e) => set('referenz', e.target.value)} /></label>
      </div>
      <label className="feld">Rolle
        <select value={m.rolle} onChange={(e) => set('rolle', e.target.value)}>{ROLLEN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      </label>
      <label className="check"><input type="checkbox" checked={m.aktiv} onChange={(e) => set('aktiv', e.target.checked)} />Aktiv</label>
      <label className="check"><input type="checkbox" checked={m.beitragsbefreit} onChange={(e) => set('beitragsbefreit', e.target.checked)} />Vom Mitgliederbeitrag befreit</label>
      {fehler && <div className="fehler">{fehler}</div>}
      <button className="knopf primaer" disabled={!m.name.trim()} onClick={speichern}>Speichern</button>
    </Dialog>
  );
}

function MitgliedDetail({ m, schliessen, bearbeiten }: { m: Mitglied; schliessen: () => void; bearbeiten: () => void }) {
  const d = useDaten();
  const eigene = d.buchungen.filter((b) => b.mitgliedId === m.id);
  const verlauf = mitLaufendemSaldo(eigene);
  const s = verlauf[0]?.nachher ?? 0;
  const [korr, setKorr] = useState({ betrag: '', text: '' });
  const [fehler, setFehler] = useState('');

  async function korrektur() {
    const r = zuRappen(korr.betrag);
    if (r === null || r === 0 || !korr.text.trim()) { setFehler('Betrag und Begründung angeben. Positiv erhöht den offenen Betrag.'); return; }
    try { await kassierBuchung(d.pfad, { typ: 'korrektur', mitgliedId: m.id, betrag: r, text: korr.text.trim(), datum: heuteIso() }); setKorr({ betrag: '', text: '' }); }
    catch (e) { setFehler((e as Error).message); }
  }

  return (
    <Dialog titel={`${m.name} ${m.vorname}`} schliessen={schliessen}>
      <div className="raster2">
        <div className="karte" style={{ background: 'var(--grund)', boxShadow: 'none', padding: 14 }}><div className="grau klein">Saldo</div><div style={{ fontSize: 22, fontWeight: 900 }} className="num">CHF {chf(s)}</div></div>
        <div className="karte" style={{ background: 'var(--grund)', boxShadow: 'none', padding: 14 }}><div className="grau klein">Referenz</div><div style={{ fontSize: 18, fontWeight: 700 }}>{m.referenz || '–'}</div></div>
      </div>
      <div className="grau klein">{m.email || 'ohne Login'} {m.telefon && `· ${m.telefon}`}</div>
      {d.kannAendern && <button className="knopf" onClick={bearbeiten}>Bearbeiten</button>}
      {d.kannAendern && (
        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Korrektur buchen</summary>
          <div className="stapel" style={{ marginTop: 10 }}>
            <div className="raster2">
              <label className="feld">Betrag CHF (+ erhöht offen)<input inputMode="decimal" value={korr.betrag} onChange={(e) => setKorr({ ...korr, betrag: e.target.value })} /></label>
              <label className="feld">Begründung<input value={korr.text} onChange={(e) => setKorr({ ...korr, text: e.target.value })} /></label>
            </div>
            {fehler && <div className="fehler">{fehler}</div>}
            <button className="knopf" onClick={korrektur}>Korrektur buchen</button>
          </div>
        </details>
      )}
      <h2>Verlauf</h2>
      <Tabelle kopf={['Datum', 'Buchung', 'CHF', 'Saldo']} rechts={[2, 3]}>
        {verlauf.map((b) => (
          <tr key={b.id}>
            <td className="num">{datumKurz(new Date(zeitMs(b)))}</td>
            <td>{b.typ === 'konsum' ? `${b.menge}× ${b.produktName}` : b.typ === 'storno' ? `Storno ${b.produktName}` : b.text || b.typ}</td>
            <td className="rechts num">{chf(b.betrag)}</td>
            <td className="rechts num">{chf(b.nachher)}</td>
          </tr>
        ))}
      </Tabelle>
    </Dialog>
  );
}

interface ImportZeile { name: string; vorname: string; email: string; saldo: number; vorhanden?: string; }

function SaldoImport({ schliessen }: { schliessen: () => void }) {
  const d = useDaten();
  const { verein } = useVerein();
  const [zeilen, setZeilen] = useState<ImportZeile[]>([]);
  const [stichtag, setStichtag] = useState(`${new Date().getFullYear() - (new Date().getMonth() < 6 ? 1 : 0)}-12-31`);
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);

  async function lesen(f: File) {
    setFehler('');
    try {
      const rows = await readSheet(f);
      const kopf = rows[0].map((c) => String(c ?? '').trim().toLowerCase());
      const idx = (...namen: string[]) => kopf.findIndex((k) => namen.some((n) => k === n || k.includes(n)));
      const iN = idx('name', 'nachname'), iV = idx('vorname'), iE = idx('e-mail', 'email'), iS = idx('saldo', 'offener betrag', 'offen');
      if (iN < 0 || iS < 0) { setFehler('Die erste Zeile braucht mindestens die Spalten «Name» und «Saldo».'); return; }
      const z: ImportZeile[] = [];
      for (const r of rows.slice(1)) {
        const name = String(r[iN] ?? '').trim();
        if (!name) continue;
        const vorname = iV >= 0 ? String(r[iV] ?? '').trim() : '';
        const roh = r[iS];
        const saldo = typeof roh === 'number' ? Math.round(roh * 100) : zuRappen(String(roh ?? '0')) ?? 0;
        const email = iE >= 0 ? String(r[iE] ?? '').trim().toLowerCase() : '';
        const vorhanden = d.mitglieder.find((m) => m.name.toLowerCase() === name.toLowerCase() && m.vorname.toLowerCase() === vorname.toLowerCase())?.id;
        z.push({ name, vorname, email, saldo, vorhanden });
      }
      setZeilen(z);
    } catch (e) { setFehler(`Datei konnte nicht gelesen werden: ${(e as Error).message}`); }
  }

  async function uebernehmen() {
    setLaeuft(true); setFehler('');
    try {
      let b = writeBatch(db); let n = 0; let nr = d.mitglieder.length;
      for (const z of zeilen) {
        let id = z.vorhanden;
        if (!id) {
          const ref = doc(collection(db, `${d.pfad}/mitglieder`)); id = ref.id; nr += 1;
          b.set(ref, { name: z.name, vorname: z.vorname, email: z.email, telefon: '', rolle: 'mitglied', aktiv: true, referenz: `${verein.kurz}-${String(nr).padStart(3, '0')}`, beitragsbefreit: false });
          if (z.email) b.set(doc(db, `${d.pfad}/zugang/${z.email}`), { email: z.email, mitgliedId: id, rolle: 'mitglied' });
          n += 2;
        }
        if (z.saldo !== 0) { await kassierBuchung(d.pfad, { typ: 'uebertrag', mitgliedId: id, betrag: z.saldo, text: `Übertrag per ${stichtag.split('-').reverse().join('.')}`, datum: stichtag }, b); n += 1; }
        if (n > 400) { await b.commit(); b = writeBatch(db); n = 0; }
      }
      await b.commit();
      schliessen();
    } catch (e) { setFehler((e as Error).message); } finally { setLaeuft(false); }
  }

  const total = zeilen.reduce((a, z) => a + z.saldo, 0);
  return (
    <Dialog titel="Salden importieren" schliessen={schliessen}>
      <div className="grau klein">Excel-Datei mit den Spalten <b>Name</b>, <b>Vorname</b>, <b>E-Mail</b> (optional) und <b>Saldo</b> (offener Betrag, Guthaben negativ). Bestehende Mitglieder mit gleichem Namen werden ergänzt, neue angelegt.</div>
      <input type="file" accept=".xlsx" aria-label="Excel-Datei wählen" onChange={(e) => e.target.files?.[0] && lesen(e.target.files[0])} />
      <label className="feld">Stichtag<input type="date" value={stichtag} onChange={(e) => setStichtag(e.target.value)} /></label>
      {zeilen.length > 0 && (
        <>
          <div>{zeilen.length} Zeilen · Summe CHF {chf(total)} · {zeilen.filter((z) => !z.vorhanden).length} neue Mitglieder</div>
          <Tabelle kopf={['Name', 'E-Mail', 'Saldo', '']} rechts={[2]}>
            {zeilen.map((z, i) => <tr key={i}><td>{z.name} {z.vorname}</td><td>{z.email}</td><td className="rechts num">{chf(z.saldo)}</td><td>{z.vorhanden ? <span className="badge">vorhanden</span> : <span className="badge blau">neu</span>}</td></tr>)}
          </Tabelle>
          <button className="knopf primaer" disabled={laeuft} onClick={uebernehmen}>Übernehmen</button>
        </>
      )}
      {fehler && <div className="fehler">{fehler}</div>}
    </Dialog>
  );
}

import { useEffect, useState } from 'react';
import { collection, doc, setDoc, updateDoc } from 'firebase/firestore';
import QRCode from 'qrcode';
import { db } from '../../lib/firebase';
import { useClub } from '../../lib/session';
import { uploadFile, UploadError } from '../../lib/upload';
import { chf, toRappen } from '../../lib/format';
import type { PickupLocation, StorageLocation } from '../../lib/types';
import { contrastOnWhite, Logo, Table } from '../../components/ui';
import { useAdminData } from './data';
import { cleanText } from '../../lib/text';

const COLORS = ['#E30613', '#1D4F86', '#1F6B3A', '#141414', '#6B3FA0', '#B34700'];
const HEX = /^#[0-9a-f]{6}$/i;

export default function Settings() {
  return (
    <>
      <div className="page-header"><div><h1>Einstellungen</h1><div className="muted">Verein, Lager- und Bezugsorte</div></div></div>
      <div className="columns">
        <ClubProfile />
        <Locations />
      </div>
    </>
  );
}

function ClubProfile() {
  const { club, clubId } = useClub();
  const d = useAdminData();
  const [f, setF] = useState({ name: club.name, shortName: club.shortName, color: club.color, twint: club.twint ?? '', debtLimit: chf(club.debtLimit ?? 0), membershipFees: !!club.membershipFees, contact: club.contact ?? '' });
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const contrast = HEX.test(f.color) ? contrastOnWhite(f.color) : 0;

  async function save() {
    setInfo(''); setError('');
    const limit = toRappen(f.debtLimit);
    if (!cleanText(f.name) || !cleanText(f.shortName) || limit === null || !HEX.test(f.color)) { setError('Name, Kurzname, Farbe (#RRGGBB) und Schuldengrenze prüfen.'); return; }
    try {
      await updateDoc(doc(db, `clubs/${clubId}`), { name: cleanText(f.name), shortName: cleanText(f.shortName).toLocaleUpperCase('de-CH'), color: f.color, twint: cleanText(f.twint), debtLimit: limit, membershipFees: f.membershipFees, contact: cleanText(f.contact) });
      setInfo('Gespeichert.');
    } catch (e) { setError((e as Error).message); }
  }
  async function uploadLogo(file: File) {
    setInfo(''); setError('');
    try {
      const path = await uploadFile(d.ctx, 'logo', file);
      await updateDoc(doc(db, `clubs/${clubId}`), { logoPath: path });
      setInfo('Logo gespeichert.');
    } catch (e) { setError(e instanceof UploadError ? e.message : (e as Error).message); }
  }
  const ro = !d.canEdit;
  return (
    <section className="card stack">
      <h2>Vereinsprofil</h2>
      <div className="row" style={{ gap: 16 }}>
        <Logo club={club} large />
        {!ro && <label className="btn small">Logo hochladen<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} /></label>}
      </div>
      <label className="field">Vereinsname<input disabled={ro} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <div className="grid2">
        <label className="field">Kurzname<input disabled={ro} maxLength={12} value={f.shortName} onChange={(e) => setF({ ...f, shortName: e.target.value })} /></label>
        <label className="field">Schuldengrenze CHF<input disabled={ro} inputMode="decimal" value={f.debtLimit} onChange={(e) => setF({ ...f, debtLimit: e.target.value })} /></label>
      </div>
      <label className="field">TWINT-Nummer für Zahlungen<input disabled={ro} value={f.twint} onChange={(e) => setF({ ...f, twint: e.target.value })} /></label>
      <label className="field">Kontakt für Fragen und Datenschutz<input disabled={ro} maxLength={120} placeholder="Name und E-Mail des Kassiers" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></label>
      <div className="field"><span>Primärfarbe</span>
        <div className="row">
          {COLORS.map((c) => (
            <button key={c} disabled={ro} aria-label={`Farbe ${c}`} onClick={() => setF({ ...f, color: c })}
              style={{ width: 40, height: 40, borderRadius: '50%', background: c, border: 'none', cursor: 'pointer', boxShadow: f.color.toLowerCase() === c.toLowerCase() ? '0 0 0 3px var(--bg), 0 0 0 5px var(--text)' : 'none' }} />
          ))}
          <input disabled={ro} className="input" style={{ width: 120 }} aria-label="Farbe als Hex" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} />
        </div>
      </div>
      {contrast > 0 && (contrast >= 4.5
        ? <span className="badge green">Kontrast {contrast.toFixed(1)} : 1 · gut lesbar</span>
        : <span className="badge red">Kontrast {contrast.toFixed(1)} : 1 · zu hell für weisse Schrift</span>)}
      <label className="check"><input type="checkbox" disabled={ro} checked={f.membershipFees} onChange={(e) => setF({ ...f, membershipFees: e.target.checked })} />Mitgliederbeiträge verwalten</label>
      <div className="muted text-small">Zeigt bei Zahlungen das Feld «davon Mitgliederbeitrag» und beim Mitglied die Beitragsbefreiung.</div>
      {error && <div className="error">{error}</div>}
      {info && <div className="notice">{info}</div>}
      {!ro && <button className="btn primary" onClick={save}>Speichern</button>}
    </section>
  );
}

function Locations() {
  const d = useAdminData();
  const { clubId, club } = useClub();
  const [error, setError] = useState('');
  const [newStorage, setNewStorage] = useState('');
  const [newPickup, setNewPickup] = useState({ name: '', storageLocationId: '' });
  const ro = !d.canEdit;
  const activeStorage = d.storageLocations.filter((l) => l.active);

  const saveStorage = (l: StorageLocation) => { const { id, ...r } = l; return setDoc(doc(db, `${d.base}/storageLocations/${id}`), r).catch((e) => setError(e.message)); };
  const savePickup = (p: PickupLocation) => { const { id, ...r } = p; return setDoc(doc(db, `${d.base}/pickupLocations/${id}`), r).catch((e) => setError(e.message)); };

  async function printQr(p: PickupLocation) {
    const url = `${window.location.origin}/q/${encodeURIComponent(clubId)}/${encodeURIComponent(p.id)}`;
    const image = await QRCode.toDataURL(url, { width: 600, margin: 1 });
    const w = window.open('', '_blank');
    if (!w) return;
    printSign(w, { title: `${club.shortName} · ${p.name}`, color: HEX.test(club.color) ? club.color : '#141414', image });
  }

  return (
    <div className="stack">
      <section className="card stack">
        <h2>Lagerorte</h2>
        <div className="muted text-small">Hier liegt die Ware und wird gezählt. Mit nur einem Lagerort gibt es keine Umlagerungen.</div>
        <Table head={['Lagerort', 'Aktiv']}>
          {d.storageLocations.map((l) => (
            <tr key={l.id}>
              <td><input className="input" disabled={ro} defaultValue={l.name} aria-label="Name des Lagerorts" onBlur={(e) => cleanText(e.target.value) && e.target.value !== l.name && saveStorage({ ...l, name: cleanText(e.target.value) })} /></td>
              <td><input type="checkbox" disabled={ro} checked={l.active} aria-label={`${l.name} aktiv`} style={{ width: 22, height: 22 }} onChange={(e) => saveStorage({ ...l, active: e.target.checked })} /></td>
            </tr>
          ))}
        </Table>
        {!ro && (
          <div className="row">
            <input className="input" style={{ flex: 1 }} placeholder="Neuer Lagerort" aria-label="Neuer Lagerort" value={newStorage} onChange={(e) => setNewStorage(e.target.value)} />
            <button className="btn" disabled={!cleanText(newStorage)} onClick={() => { saveStorage({ id: doc(collection(db, `${d.base}/storageLocations`)).id, name: cleanText(newStorage), active: true }); setNewStorage(''); }}>Hinzufügen</button>
          </div>
        )}
      </section>
      <section className="card stack">
        <h2>Bezugsorte</h2>
        <div className="muted text-small">Hier erfassen die Mitglieder. Jeder Bezugsort hat einen QR-Code und bucht aus einem Lagerort ab. Mit nur einem Bezugsort entfällt die Ortswahl in der App.</div>
        <Table head={['Bezugsort', 'Bucht ab aus', 'Aktiv', '']}>
          {d.pickupLocations.map((p) => (
            <tr key={p.id}>
              <td><input className="input" disabled={ro} defaultValue={p.name} aria-label="Name des Bezugsorts" onBlur={(e) => cleanText(e.target.value) && e.target.value !== p.name && savePickup({ ...p, name: cleanText(e.target.value) })} /></td>
              <td>
                <select className="input" disabled={ro || activeStorage.length < 2} value={p.storageLocationId} aria-label={`Lagerort für ${p.name}`} onChange={(e) => savePickup({ ...p, storageLocationId: e.target.value })}>
                  {d.storageLocations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </td>
              <td><input type="checkbox" disabled={ro} checked={p.active} aria-label={`${p.name} aktiv`} style={{ width: 22, height: 22 }} onChange={(e) => savePickup({ ...p, active: e.target.checked })} /></td>
              <td><QrButton location={p} onPrint={() => printQr(p)} /></td>
            </tr>
          ))}
        </Table>
        {!ro && (
          <div className="row">
            <input className="input" style={{ flex: '1 1 160px' }} placeholder="Neuer Bezugsort" aria-label="Neuer Bezugsort" value={newPickup.name} onChange={(e) => setNewPickup({ ...newPickup, name: e.target.value })} />
            {activeStorage.length > 1 && (
              <select className="input" style={{ flex: '1 1 160px' }} aria-label="Lagerort des neuen Bezugsorts" value={newPickup.storageLocationId || activeStorage[0]?.id} onChange={(e) => setNewPickup({ ...newPickup, storageLocationId: e.target.value })}>
                {activeStorage.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            )}
            <button className="btn" disabled={!cleanText(newPickup.name) || !activeStorage.length} onClick={() => {
              savePickup({ id: doc(collection(db, `${d.base}/pickupLocations`)).id, name: cleanText(newPickup.name), active: true, storageLocationId: newPickup.storageLocationId || activeStorage[0].id });
              setNewPickup({ name: '', storageLocationId: '' });
            }}>Hinzufügen</button>
          </div>
        )}
        {error && <div className="error">{error}</div>}
      </section>
    </div>
  );
}

function printSign(w: Window, sign: { title: string; color: string; image: string }) {
  const d = w.document;
  d.title = `QR ${sign.title}`;
  d.documentElement.lang = 'de-CH';
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, css: Partial<CSSStyleDeclaration>, text?: string) => {
    const node = d.createElement(tag);
    Object.assign(node.style, css);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  Object.assign(d.body.style, { fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '40px', margin: '0' });
  const frame = el('div', { display: 'inline-block', border: `3px solid ${sign.color}`, borderRadius: '32px', padding: '32px 40px' });
  const img = el('img', { width: '320px', height: '320px' });
  img.alt = 'QR-Code';
  frame.append(
    el('h1', { fontSize: '40px', margin: '0 0 8px' }, sign.title),
    img,
    el('p', { fontSize: '20px', margin: '8px 0', fontWeight: 'bold' }, 'Getränk genommen?'),
    el('p', { fontSize: '20px', margin: '8px 0' }, 'QR-Code scannen und in Refill erfassen.')
  );
  d.body.replaceChildren(frame);
  img.onload = () => w.print();
  img.src = sign.image;
}

function QrButton({ location, onPrint }: { location: PickupLocation; onPrint: () => void }) {
  const [image, setImage] = useState('');
  const { clubId } = useClub();
  useEffect(() => { QRCode.toDataURL(`${window.location.origin}/q/${clubId}/${location.id}`, { width: 120, margin: 0 }).then(setImage); }, [location.id, clubId]);
  return (
    <div className="row" style={{ flexWrap: 'nowrap' }}>
      {image && <img src={image} alt={`QR-Code ${location.name}`} width={44} height={44} />}
      <button className="btn small" onClick={onPrint}>QR-Schild</button>
    </div>
  );
}

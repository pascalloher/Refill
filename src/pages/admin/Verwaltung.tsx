import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useVerein, siehtVerwaltung } from '../../lib/sitzung';
import { Logo } from '../../components/Teile';
import { DatenProvider, useDaten } from './daten';
import Uebersicht from './Uebersicht';
import Mitglieder from './Mitglieder';
import Zahlungen from './Zahlungen';
import Kassabuch from './Kassabuch';
import Einkaeufe from './Einkaeufe';
import Inventar from './Inventar';
import Produkte from './Produkte';
import Helfertage from './Helfertage';
import Berichte from './Berichte';
import Einstellungen from './Einstellungen';

const MENUE: [string, string, string?][] = [
  ['uebersicht', 'Übersicht', 'Kasse'], ['mitglieder', 'Mitglieder'], ['zahlungen', 'Zahlungen'], ['kassabuch', 'Kassabuch'],
  ['einkaeufe', 'Einkäufe', 'Lager'], ['inventar', 'Inventar'], ['produkte', 'Produkte & Preise'],
  ['helfertage', 'Helfertage', 'Verein'], ['berichte', 'Berichte & Export'], ['einstellungen', 'Einstellungen']
];

function Inhalt() {
  const { fehler } = useDaten();
  return (
    <main className="inhalt">
      {fehler && <div className="fehler">Daten konnten nicht geladen werden: {fehler}</div>}
      <Routes>
        <Route path="uebersicht" element={<Uebersicht />} />
        <Route path="mitglieder" element={<Mitglieder />} />
        <Route path="zahlungen" element={<Zahlungen />} />
        <Route path="kassabuch" element={<Kassabuch />} />
        <Route path="einkaeufe" element={<Einkaeufe />} />
        <Route path="inventar" element={<Inventar />} />
        <Route path="produkte" element={<Produkte />} />
        <Route path="helfertage" element={<Helfertage />} />
        <Route path="berichte" element={<Berichte />} />
        <Route path="einstellungen" element={<Einstellungen />} />
        <Route path="*" element={<Navigate to="uebersicht" replace />} />
      </Routes>
    </main>
  );
}

export default function Verwaltung() {
  const { verein, zugang, vid } = useVerein();
  if (!siehtVerwaltung(zugang.rolle)) return <Navigate to={`/v/${vid}/erfassen`} replace />;
  return (
    <DatenProvider>
      <div className="verwaltung">
        <aside className="seitenleiste">
          <div className="reihe" style={{ gap: 12 }}>
            <Logo verein={verein} />
            <div><div style={{ fontWeight: 700 }}>{verein.name}</div><div style={{ fontSize: 13, color: '#A8A29C' }}>Verwaltung</div></div>
          </div>
          <nav aria-label="Verwaltung">
            {MENUE.map(([pfad, text, gruppe]) => (
              <div key={pfad} style={{ display: 'contents' }}>
                {gruppe && <div className="gruppe">{gruppe}</div>}
                <NavLink to={pfad} className={({ isActive }) => (isActive ? 'aktiv' : '')}>{text}</NavLink>
              </div>
            ))}
            <div className="gruppe">App</div>
            <NavLink to={`/v/${vid}/erfassen`}>Zur App</NavLink>
          </nav>
          <div className="wer" style={{ marginTop: 'auto', fontSize: 13, color: '#A8A29C' }}>
            {zugang.email || 'Betreiber'} · {zugang.rolle === 'revisor' ? 'Revisor (nur lesen)' : 'Kassier'}
          </div>
        </aside>
        <Inhalt />
      </div>
    </DatenProvider>
  );
}

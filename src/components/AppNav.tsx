import { NavLink } from 'react-router-dom';
import { useVerein, siehtVerwaltung } from '../lib/sitzung';

export default function AppNav() {
  const { vid, zugang } = useVerein();
  return (
    <nav className="unten-nav" aria-label="Navigation">
      <NavLink to={`/v/${vid}/erfassen`} className={({ isActive }) => (isActive ? 'aktiv' : '')}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 2h8l-1 6c3 2 4 4 4 7v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5c0-3 1-5 4-7z" /></svg>
        Erfassen
      </NavLink>
      <NavLink to={`/v/${vid}/konto`} className={({ isActive }) => (isActive ? 'aktiv' : '')}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18M16 15h2" /></svg>
        Konto
      </NavLink>
      {siehtVerwaltung(zugang.rolle) && (
        <NavLink to={`/v/${vid}/verwaltung`} className={({ isActive }) => (isActive ? 'aktiv' : '')}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
          Verwaltung
        </NavLink>
      )}
    </nav>
  );
}

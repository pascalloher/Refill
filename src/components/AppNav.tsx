import { NavLink } from 'react-router-dom';
import { canSeeAdmin, useClub } from '../lib/session';

const cls = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : '');

export default function AppNav() {
  const { clubId, access } = useClub();
  return (
    <nav className="bottom-nav" aria-label="Navigation">
      <NavLink to={`/c/${clubId}/capture`} className={cls}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 2h8l-1 6c3 2 4 4 4 7v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5c0-3 1-5 4-7z" /></svg>
        Erfassen
      </NavLink>
      <NavLink to={`/c/${clubId}/account`} className={cls}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M3 10h18M16 15h2" /></svg>
        Konto
      </NavLink>
      {canSeeAdmin(access.role) && (
        <NavLink to={`/c/${clubId}/admin`} className={cls}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
          Verwaltung
        </NavLink>
      )}
    </nav>
  );
}

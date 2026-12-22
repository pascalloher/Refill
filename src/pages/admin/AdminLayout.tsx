import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { canSeeAdmin, useClub } from '../../lib/session';
import { Logo } from '../../components/ui';
import { UpdateNotice, VersionInfo } from '../../components/VersionInfo';
import { ThemeSwitch } from '../../components/ThemeSwitch';
import { AdminDataProvider, useAdminData } from './data';
import Overview from './Overview';
import Members from './Members';
import Payments from './Payments';
import CashBook from './CashBook';
import Purchases from './Purchases';
import Inventory from './Inventory';
import Products from './Products';
import HelperDays from './HelperDays';
import Reports from './Reports';
import Settings from './Settings';

const MENU: [string, string, string?][] = [
  ['overview', 'Übersicht', 'Kasse'], ['members', 'Mitglieder'], ['payments', 'Zahlungen'], ['cashbook', 'Kassabuch'],
  ['purchases', 'Einkäufe', 'Lager'], ['inventory', 'Inventar'], ['products', 'Produkte & Preise'],
  ['helper-days', 'Helfertage', 'Verein'], ['reports', 'Berichte & Export'], ['settings', 'Einstellungen']
];

function Content() {
  const { error, loading } = useAdminData();
  return (
    <main className="content">
      <UpdateNotice />
      {error && <div className="error">Daten konnten nicht geladen werden: {error}</div>}
      {loading ? <div className="empty">Laden …</div> : <Routes>
        <Route path="overview" element={<Overview />} />
        <Route path="members" element={<Members />} />
        <Route path="payments" element={<Payments />} />
        <Route path="cashbook" element={<CashBook />} />
        <Route path="purchases" element={<Purchases />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="products" element={<Products />} />
        <Route path="helper-days" element={<HelperDays />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="overview" replace />} />
      </Routes>}
      <footer className="mobile-footer"><ThemeSwitch /><VersionInfo /></footer>
    </main>
  );
}

export default function AdminLayout() {
  const { club, access, clubId } = useClub();
  if (!canSeeAdmin(access.role)) return <Navigate to={`/c/${clubId}/capture`} replace />;
  const cls = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : '');
  return (
    <AdminDataProvider>
      <div className="admin">
        <aside className="sidebar">
          <div className="row" style={{ gap: 12 }}>
            <Logo club={club} />
            <div><div style={{ fontWeight: 700 }}>{club.name}</div><div style={{ fontSize: 13, color: 'var(--on-dark-muted)' }}>Verwaltung</div></div>
          </div>
          <nav aria-label="Verwaltung">
            {MENU.map(([path, text, group]) => (
              <div key={path} style={{ display: 'contents' }}>
                {group && <div className="group">{group}</div>}
                <NavLink to={path} className={cls}>{text}</NavLink>
              </div>
            ))}
            <div className="group">App</div>
            <NavLink to={`/c/${clubId}/capture`}>Zur App</NavLink>
          </nav>
          <div className="who">{access.email || 'Betreiber'} · {access.role === 'auditor' ? 'Revisor (nur lesen)' : 'Kassier'}<div style={{ marginTop: 12 }}><ThemeSwitch /></div><div style={{ marginTop: 10 }}><VersionInfo dark /></div></div>
        </aside>
        <Content />
      </div>
    </AdminDataProvider>
  );
}

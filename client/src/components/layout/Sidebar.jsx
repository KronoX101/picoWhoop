import { NavLink } from 'react-router-dom';
import { Activity } from 'lucide-react';

const navLinks = [
  { to: '/', label: 'Dashboard', exact: true },
  { to: '/devices', label: 'Devices' },
  { to: '/history', label: 'History' },
  { to: '/summary', label: 'Daily Summary' }
];

export const Sidebar = () => (
  <aside className="sidebar">
    <div className="sidebar__brand">
      <Activity size={28} />
      <div>
        <h1>ActivityBand</h1>
        <p>IoT Monitoring</p>
      </div>
    </div>

    <nav className="sidebar__nav">
      {navLinks.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.exact}
          className={({ isActive }) => (isActive ? 'nav-link nav-link--active' : 'nav-link')}
        >
          {item.label}
        </NavLink>
      ))}
    </nav>

    <p className="sidebar__footer">© {new Date().getFullYear()} ActivityBand</p>
  </aside>
);


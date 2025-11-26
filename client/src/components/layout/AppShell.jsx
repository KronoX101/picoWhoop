import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

export const AppShell = () => {
  const location = useLocation();

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-shell__main">
        <TopBar currentPath={location.pathname} />
        <main className="app-shell__content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};


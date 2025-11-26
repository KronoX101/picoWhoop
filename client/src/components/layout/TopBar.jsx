import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

const pathMap = {
  '/': 'Live Dashboard',
  '/devices': 'Device Management',
  '/history': 'History & Trends',
  '/summary': 'Daily Summary'
};

export const TopBar = ({ currentPath }) => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const title = useMemo(() => pathMap[currentPath] || 'ActivityBand', [currentPath]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="top-bar">
      <div>
        <p className="top-bar__eyebrow">Activity Monitor</p>
        <h2>{title}</h2>
      </div>
      <div className="top-bar__user">
        <div>
          <p className="top-bar__username">{user?.username}</p>
          <p className="top-bar__muted">Connected</p>
        </div>
        <button className="button button--ghost" onClick={handleLogout}>
          Logout
        </button>
      </div>
    </header>
  );
};


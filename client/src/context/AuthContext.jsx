import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { clearStoredSession, setAuthToken } from '../api/client';
import { loginUser, registerUser } from '../api/services';

const AuthContext = createContext(undefined);

const getStoredSession = () => {
  try {
    const token = localStorage.getItem('activityband:token');
    const user = localStorage.getItem('activityband:user');
    return {
      token: token || null,
      user: user ? JSON.parse(user) : null
    };
  } catch (error) {
    console.error('[Auth] Failed to read stored session', error);
    return { token: null, user: null };
  }
};

export const AuthProvider = ({ children }) => {
  const [{ token, user }, setSession] = useState(() => getStoredSession());
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    setAuthToken(token);
  }, [token]);

  const persistSession = useCallback((payload) => {
    setSession(payload);
    if (payload.token) {
      localStorage.setItem('activityband:user', JSON.stringify(payload.user));
    } else {
      clearStoredSession();
    }
  }, []);

  const handleAuth = useCallback(async (payload, type = 'login') => {
    setAuthLoading(true);
    try {
      const action = type === 'login' ? loginUser : registerUser;
      const data = await action(payload);
      persistSession({ token: data.token, user: data.user });
      return data;
    } finally {
      setAuthLoading(false);
    }
  }, [persistSession]);

  const login = useCallback((credentials) => handleAuth(credentials, 'login'), [handleAuth]);
  const register = useCallback((payload) => handleAuth(payload, 'register'), [handleAuth]);

  const logout = useCallback(() => {
    persistSession({ token: null, user: null });
  }, [persistSession]);

  const value = useMemo(() => ({
    user,
    token,
    authLoading,
    isAuthenticated: Boolean(token),
    login,
    register,
    logout
  }), [authLoading, login, logout, register, token, user]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuthContext must be used within an AuthProvider');
  }
  return context;
};


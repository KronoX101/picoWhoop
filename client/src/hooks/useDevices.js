import { useCallback, useEffect, useState } from 'react';
import { fetchDevices } from '../api/services';
import { useAuth } from './useAuth';

export const useDevices = () => {
  const { token } = useAuth();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDevices = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDevices();
      setDevices(data.devices);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  return {
    devices,
    loading,
    error,
    refresh: loadDevices
  };
};


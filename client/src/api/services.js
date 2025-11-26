import { apiClient } from './client';

export const registerUser = async (payload) => {
  const { data } = await apiClient.post('/api/auth/register', payload);
  return data;
};

export const loginUser = async (payload) => {
  const { data } = await apiClient.post('/api/auth/login', payload);
  return data;
};

export const fetchDevices = async () => {
  const { data } = await apiClient.get('/api/devices');
  return data;
};

export const pairDevice = async (payload) => {
  const { data } = await apiClient.post('/api/devices/pair', payload);
  return data;
};

export const fetchLatestReading = async (deviceId) => {
  const { data } = await apiClient.get('/api/data/latest', {
    params: { deviceId }
  });
  return data;
};

export const fetchHistory = async (deviceId, days = 7) => {
  const { data } = await apiClient.get('/api/data/history', {
    params: { deviceId, days }
  });
  return data;
};

export const fetchSummary = async (deviceId, date) => {
  const { data } = await apiClient.get('/api/data/summary', {
    params: { deviceId, date }
  });
  return data;
};


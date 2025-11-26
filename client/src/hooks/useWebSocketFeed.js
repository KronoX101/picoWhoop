import { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { WS_BASE_URL } from '../api/client';

const MAX_POINTS = 120;

export const useWebSocketFeed = (deviceId) => {
  const [connectionState, setConnectionState] = useState('idle');
  const [samples, setSamples] = useState([]);
  const [lastSample, setLastSample] = useState(null);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!deviceId) return undefined;

    const socket = new WebSocket(WS_BASE_URL);
    socketRef.current = socket;
    setConnectionState('connecting');

    socket.onopen = () => {
      setConnectionState('connected');
      socket.send(JSON.stringify({
        type: 'identify',
        clientType: 'browser'
      }));
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === 'sensor_update' && payload.deviceId === deviceId) {
          const dataPoint = {
            ...payload.data,
            deviceId,
            timestamp: payload.data.timestamp || payload.timestamp
          };
          setSamples((prev) => {
            const next = [...prev, dataPoint].slice(-MAX_POINTS);
            return next;
          });
          setLastSample(dataPoint);
        }
      } catch (error) {
        console.error('[WebSocket] Failed to parse message', error);
      }
    };

    socket.onerror = () => {
      setConnectionState('error');
    };

    socket.onclose = () => {
      setConnectionState('closed');
    };

    return () => {
      socket.close();
    };
  }, [deviceId]);

  const stats = useMemo(() => {
    if (!samples.length) return null;
    const varianceAvg = samples.reduce((sum, item) => sum + item.variance, 0) / samples.length;
    const activityCounts = samples.reduce((acc, item) => {
      acc[item.activityLevel] = (acc[item.activityLevel] || 0) + 1;
      return acc;
    }, {});

    const lastUpdated = samples[samples.length - 1]?.timestamp;

    return {
      varianceAvg,
      activityCounts,
      lastUpdated: lastUpdated ? dayjs(lastUpdated).format('HH:mm:ss') : null
    };
  }, [samples]);

  return {
    connectionState,
    samples,
    lastSample,
    stats
  };
};


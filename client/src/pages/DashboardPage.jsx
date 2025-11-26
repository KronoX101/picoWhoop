import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { useDevices } from '../hooks/useDevices';
import { DevicePicker } from '../components/DevicePicker';
import { StatCard } from '../components/StatCard';
import { LiveChart } from '../components/LiveChart';
import { fetchLatestReading } from '../api/services';
import { useWebSocketFeed } from '../hooks/useWebSocketFeed';

export const DashboardPage = () => {
  const { devices, loading } = useDevices();
  const [selectedDevice, setSelectedDevice] = useState('');
  const [latestReading, setLatestReading] = useState(null);
  const [latestError, setLatestError] = useState('');
  const { samples, stats } = useWebSocketFeed(selectedDevice);

  useEffect(() => {
    if (!loading && devices.length && !selectedDevice) {
      setSelectedDevice(devices[0].device_id);
    }
  }, [devices, loading, selectedDevice]);

  useEffect(() => {
    const loadLatest = async () => {
      if (!selectedDevice) return;
      try {
        setLatestError('');
        const data = await fetchLatestReading(selectedDevice);
        setLatestReading(data.reading);
      } catch (error) {
        setLatestError(error.message);
      }
    };
    loadLatest();
  }, [selectedDevice]);

  const activityHelper = useMemo(() => {
    if (!stats?.activityCounts) return 'No live samples yet';
    const entries = Object.entries(stats.activityCounts);
    const top = entries.sort((a, b) => b[1] - a[1])[0];
    if (!top) return 'Listening for motion…';
    return `${top[0]} most frequent in last ${samples.length} samples`;
  }, [samples.length, stats]);

  return (
    <div className="page">
      <div className="page__header">
        <DevicePicker devices={devices} value={selectedDevice} onChange={setSelectedDevice} />
        <div className="page__meta">
          {latestReading && (
            <p className="muted">
              Last persisted sample: {dayjs(latestReading.timestamp).format('MMM D, HH:mm:ss')}
            </p>
          )}
          {latestError && <p className="error">{latestError}</p>}
        </div>
      </div>

      <div className="grid grid--three">
        <StatCard
          label="Current activity"
          value={stats?.lastUpdated ? samples[samples.length - 1]?.activityLevel || '—' : 'Awaiting data'}
          helper={`Updated ${stats?.lastUpdated || '—'}`}
        />
        <StatCard
          label="Avg variance"
          value={stats ? stats.varianceAvg.toFixed(3) : '—'}
          helper={activityHelper}
          accent="secondary"
        />
        <StatCard
          label="Samples buffered"
          value={samples.length}
          helper="Rolling 2 minute window"
          accent="tertiary"
        />
      </div>

      <LiveChart data={samples} />

      {latestReading && (
        <div className="card latest-reading">
          <div>
            <p className="eyebrow">Most recent stored sample</p>
            <h3>{dayjs(latestReading.timestamp).format('MMM D, HH:mm:ss')}</h3>
          </div>
          <div className="latest-reading__values">
            <div>
              <span>X</span>
              <strong>{latestReading.x.toFixed(4)}</strong>
            </div>
            <div>
              <span>Y</span>
              <strong>{latestReading.y.toFixed(4)}</strong>
            </div>
            <div>
              <span>Z</span>
              <strong>{latestReading.z.toFixed(4)}</strong>
            </div>
            <div>
              <span>Variance</span>
              <strong>{latestReading.variance.toFixed(4)}</strong>
            </div>
            <div>
              <span>Activity</span>
              <strong>{latestReading.activityLevel}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


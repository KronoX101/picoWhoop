import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { DevicePicker } from '../components/DevicePicker';
import { HistoryChart } from '../components/HistoryChart';
import { fetchHistory } from '../api/services';
import { useDevices } from '../hooks/useDevices';

export const HistoryPage = () => {
  const { devices, loading } = useDevices();
  const [selectedDevice, setSelectedDevice] = useState('');
  const [days, setDays] = useState(3);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!loading && devices.length && !selectedDevice) {
      setSelectedDevice(devices[0].device_id);
    }
  }, [devices, loading, selectedDevice]);

  useEffect(() => {
    const loadHistory = async () => {
      if (!selectedDevice) return;
      setIsLoading(true);
      setError('');
      try {
        const data = await fetchHistory(selectedDevice, days);
        setHistory(
          data.data.map((item) => ({
            ...item,
            timestamp: item.timestamp,
            magnitude: Math.sqrt(item.x ** 2 + item.y ** 2 + item.z ** 2)
          }))
        );
      } catch (err) {
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };
    loadHistory();
  }, [selectedDevice, days]);

  return (
    <div className="page">
      <div className="page__header">
        <DevicePicker devices={devices} value={selectedDevice} onChange={setSelectedDevice} />
        <label className="form-control">
          <span>Days</span>
          <select value={days} onChange={(event) => setDays(Number(event.target.value))}>
            {[1, 3, 5, 7].map((value) => (
              <option key={value} value={value}>
                Last {value} day{value > 1 ? 's' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="error">{error}</p>}

      <HistoryChart data={history} />

      <div className="card">
        <div className="card__header">
          <div>
            <p className="eyebrow">Raw samples</p>
            <h3>Most recent entries</h3>
          </div>
          <p className="muted">{isLoading ? 'Updating…' : `${history.length} samples`}</p>
        </div>

        {history.length === 0 ? (
          <p className="muted">No samples captured in this period.</p>
        ) : (
          <div className="table">
            <div className="table__row table__row--head">
              <span>Timestamp</span>
              <span>Variance</span>
              <span>Activity</span>
            </div>
            {history.slice(0, 15).map((sample) => (
              <div key={sample.timestamp} className="table__row">
                <span>{dayjs(sample.timestamp).format('MMM D, HH:mm:ss')}</span>
                <span>{sample.variance.toFixed(4)}</span>
                <span>{sample.activityLevel}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};


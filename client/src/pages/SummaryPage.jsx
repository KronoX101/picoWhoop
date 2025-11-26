import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { DevicePicker } from '../components/DevicePicker';
import { ActivityBreakdown } from '../components/ActivityBreakdown';
import { fetchSummary } from '../api/services';
import { useDevices } from '../hooks/useDevices';

export const SummaryPage = () => {
  const { devices, loading } = useDevices();
  const [selectedDevice, setSelectedDevice] = useState('');
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && devices.length && !selectedDevice) {
      setSelectedDevice(devices[0].device_id);
    }
  }, [devices, loading, selectedDevice]);

  useEffect(() => {
    const loadSummary = async () => {
      if (!selectedDevice) return;
      setError('');
      try {
        const data = await fetchSummary(selectedDevice, date);
        setSummary(data.summary);
      } catch (err) {
        setError(err.message);
      }
    };
    loadSummary();
  }, [selectedDevice, date]);

  const totalSeconds = summary
    ? summary.idle_seconds + summary.light_seconds + summary.moderate_seconds + summary.high_seconds
    : 0;

  return (
    <div className="page">
      <div className="page__header">
        <DevicePicker devices={devices} value={selectedDevice} onChange={setSelectedDevice} />
        <label className="form-control">
          <span>Date</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="grid grid--two">
        <div className="card">
          <div className="card__header">
            <div>
              <p className="eyebrow">Overview</p>
              <h3>Summary metrics</h3>
            </div>
          </div>
          {summary ? (
            <dl className="summary-grid">
              <div>
                <dt>Idle</dt>
                <dd>{summary.idle_seconds.toFixed(0)}s</dd>
              </div>
              <div>
                <dt>Light</dt>
                <dd>{summary.light_seconds.toFixed(0)}s</dd>
              </div>
              <div>
                <dt>Moderate</dt>
                <dd>{summary.moderate_seconds.toFixed(0)}s</dd>
              </div>
              <div>
                <dt>High</dt>
                <dd>{summary.high_seconds.toFixed(0)}s</dd>
              </div>
              <div>
                <dt>Total Samples</dt>
                <dd>{summary.total_samples}</dd>
              </div>
              <div>
                <dt>Total Time</dt>
                <dd>{(totalSeconds / 60).toFixed(1)} minutes</dd>
              </div>
            </dl>
          ) : (
            <p className="muted">No summary data for this date.</p>
          )}
        </div>
        <ActivityBreakdown summary={summary} />
      </div>
    </div>
  );
};


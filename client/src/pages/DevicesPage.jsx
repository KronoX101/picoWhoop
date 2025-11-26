import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { pairDevice } from '../api/services';
import { useDevices } from '../hooks/useDevices';

export const DevicesPage = () => {
  const { devices, loading, refresh } = useDevices();
  const [form, setForm] = useState({ deviceId: '', deviceName: '' });
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatus('');
    setError('');
    try {
      await pairDevice({
        deviceId: form.deviceId.trim(),
        deviceName: form.deviceName || `ActivityBand ${form.deviceId.slice(0, 6)}`
      });
      setStatus('Device paired successfully.');
      setForm({ deviceId: '', deviceName: '' });
      refresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const guidance = useMemo(() => ([
    'Ensure the device ID matches the ID flashed onto your Pico firmware.',
    'Each device can only belong to one user account at a time.',
    'Once paired, the device will appear in the dashboard and history views.',
    'If a device was previously paired, you can rename it here by re-submitting the same ID.'
  ]), []);

  return (
    <div className="page">
      <section className="card">
        <div className="card__header">
          <div>
            <p className="eyebrow">Pairing</p>
            <h3>Add a new ActivityBand</h3>
          </div>
        </div>

        <form className="grid grid--two" onSubmit={handleSubmit}>
          <label className="form-control">
            <span>Device ID</span>
            <input
              name="deviceId"
              value={form.deviceId}
              onChange={handleChange}
              placeholder="e.g. PICO-ADXL335-01"
              required
            />
          </label>

          <label className="form-control">
            <span>Friendly name</span>
            <input
              name="deviceName"
              value={form.deviceName}
              onChange={handleChange}
              placeholder="Bedroom Band"
            />
          </label>

          {error && <p className="error">{error}</p>}
          {status && <p className="success">{status}</p>}

          <div className="form__actions">
            <button className="button" type="submit" disabled={!form.deviceId}>
              Pair device
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <p className="eyebrow">Fleet</p>
            <h3>Paired devices</h3>
          </div>
          <p className="muted">{devices.length} total</p>
        </div>

        {loading ? (
          <p className="muted">Loading devices…</p>
        ) : devices.length === 0 ? (
          <p className="muted">No devices yet—pair your Pico above.</p>
        ) : (
          <div className="device-list">
            {devices.map((device) => (
              <article key={device.device_id} className="device-card">
                <div>
                  <h4>{device.name}</h4>
                  <p className="muted">{device.device_id}</p>
                </div>
                <div>
                  <p className="eyebrow">Paired</p>
                  <p>{dayjs(device.created_at).format('MMM D, YYYY HH:mm')}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card__header">
          <div>
            <p className="eyebrow">Guidance</p>
            <h3>How pairing works</h3>
          </div>
        </div>
        <ol className="guidance">
          {guidance.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ol>
      </section>
    </div>
  );
};


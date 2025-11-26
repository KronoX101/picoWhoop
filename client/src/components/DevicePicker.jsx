export const DevicePicker = ({ devices, value, onChange, label = 'Device' }) => (
  <label className="form-control">
    <span>{label}</span>
    <select
      value={value || ''}
      onChange={(event) => onChange(event.target.value)}
      disabled={!devices.length}
    >
      {devices.length === 0 && <option value="">No devices paired</option>}
      {devices.map((device) => (
        <option key={device.device_id} value={device.device_id}>
          {device.name} ({device.device_id})
        </option>
      ))}
    </select>
  </label>
);


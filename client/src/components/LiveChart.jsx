import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend, CartesianGrid } from 'recharts';

const formatXAxis = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return `${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;
};

export const LiveChart = ({ data }) => (
  <div className="card">
    <div className="card__header">
      <div>
        <p className="eyebrow">Realtime</p>
        <h3>Sensor Stream (last {data.length} samples)</h3>
      </div>
    </div>
    <div className="chart-wrapper">
      {data.length === 0 ? (
        <p className="muted">Waiting for live samples…</p>
      ) : (
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="timestamp" tickFormatter={formatXAxis} />
            <YAxis />
            <Tooltip formatter={(value) => value.toFixed(3)} labelFormatter={formatXAxis} />
            <Legend />
            <Line type="monotone" dataKey="x" stroke="#6366f1" dot={false} />
            <Line type="monotone" dataKey="y" stroke="#22c55e" dot={false} />
            <Line type="monotone" dataKey="z" stroke="#f97316" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  </div>
);


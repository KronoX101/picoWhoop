import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const formatTimestamp = (value) => {
  const date = new Date(value);
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
};

export const HistoryChart = ({ data }) => (
  <div className="card">
    <div className="card__header">
      <div>
        <p className="eyebrow">Archive</p>
        <h3>Raw Sensor Magnitude</h3>
      </div>
    </div>
    <div className="chart-wrapper">
      {data.length === 0 ? (
        <p className="muted">Choose another date range to see historical samples.</p>
      ) : (
        <ResponsiveContainer width="100%" height={320}>
          <AreaChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="timestamp" tickFormatter={(value) => new Date(value).toLocaleDateString()} />
            <YAxis />
            <Tooltip labelFormatter={formatTimestamp} />
            <Area type="monotone" dataKey="variance" stroke="#6366f1" fill="#a5b4fc" />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  </div>
);


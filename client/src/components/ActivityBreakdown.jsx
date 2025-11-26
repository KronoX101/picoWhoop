import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

const COLORS = ['#22c55e', '#84cc16', '#f97316', '#ef4444'];

export const ActivityBreakdown = ({ summary }) => {
  const chartData = [
    { name: 'Idle', value: summary?.idle_seconds || 0 },
    { name: 'Light', value: summary?.light_seconds || 0 },
    { name: 'Moderate', value: summary?.moderate_seconds || 0 },
    { name: 'High', value: summary?.high_seconds || 0 }
  ].filter((item) => item.value > 0);

  const total = chartData.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="card">
      <div className="card__header">
        <div>
          <p className="eyebrow">Daily Load</p>
          <h3>Activity Breakdown</h3>
        </div>
      </div>
      <div className="chart-wrapper">
        {total === 0 ? (
          <p className="muted">No samples for selected date.</p>
        ) : (
          <ResponsiveContainer width="100%" height={320}>
            <PieChart>
              <Pie dataKey="value" data={chartData} innerRadius={70} outerRadius={120} label>
                {chartData.map((entry, index) => (
                  <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => `${value.toFixed(0)} seconds`} />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};


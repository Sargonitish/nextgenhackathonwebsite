'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#181B25',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#F5F5F7',
};

export function RegistrationVelocityChart({
  data,
}: {
  data: Array<{ date: string; count: number }>;
}) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
          <XAxis dataKey="date" stroke="#6B7280" tick={{ fontSize: 11, fill: '#A1A7B5' }} />
          <YAxis
            stroke="#6B7280"
            allowDecimals={false}
            tick={{ fontSize: 11, fill: '#A1A7B5' }}
          />
          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
          <Line
            type="monotone"
            dataKey="count"
            stroke="#EA580C"
            strokeWidth={2.5}
            dot={{ r: 3.5, fill: '#EA580C' }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TracksBreakdownChart({
  data,
}: {
  data: Array<{ track: string; count: number }>;
}) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
          <XAxis dataKey="track" stroke="#6B7280" tick={{ fontSize: 11, fill: '#A1A7B5' }} />
          <YAxis
            stroke="#6B7280"
            allowDecimals={false}
            tick={{ fontSize: 11, fill: '#A1A7B5' }}
          />
          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
          <Bar dataKey="count" fill="#FB923C" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HourlyCheckinsChart({
  data,
}: {
  data: Array<{ hour: string; count: number }>;
}) {
  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
          <XAxis dataKey="hour" stroke="#6B7280" tick={{ fontSize: 11, fill: '#A1A7B5' }} />
          <YAxis
            stroke="#6B7280"
            allowDecimals={false}
            tick={{ fontSize: 11, fill: '#A1A7B5' }}
          />
          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
          <Bar dataKey="count" fill="#34D399" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

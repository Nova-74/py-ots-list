import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

type Props = {
  points: { at: number; value: number | null }[]
  label: (value: unknown) => string
  tickLabel?: (value: number) => string
  seriesName: string
  showDots: boolean
}

// shadcn chart container for a neutral time series.
export function TimeSeriesChart({ points, label, tickLabel = label, seriesName, showDots }: Props) {
  return <div data-slot="chart" className="chart">
    <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: 240 }}>
      <LineChart data={points} title={seriesName} accessibilityLayer margin={{ left: 8, right: 16, top: 16 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="at" tickFormatter={tickLabel} minTickGap={36} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
        <YAxis dataKey="value" width="auto" allowDecimals={false} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
        <Tooltip labelFormatter={label} contentStyle={{ background: "var(--popover)", borderColor: "var(--border)" }} />
        <Line dataKey="value" name={seriesName} stroke="var(--foreground)" strokeWidth={1.8} dot={showDots && { r: 2 }}
          connectNulls={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>
}

export function RankedBarChart({ label, rows, format }: {
  label: string; rows: { name: string; value: number }[]; format: (value: number) => string
}) {
  const max = Math.max(1, ...rows.map(({ value }) => value))
  return <div data-slot="ranked-chart" className="ranked-chart" role="list" aria-label={label}>
    {rows.map(({ name, value }) => <div key={name} className="ranked-row" role="listitem">
      <div className="ranked-label"><span>{name}</span><span className="number">{format(value)}</span></div>
      <div className="ranked-track" aria-hidden="true"><div style={{ width: `${value / max * 100}%` }} /></div>
    </div>)}
  </div>
}

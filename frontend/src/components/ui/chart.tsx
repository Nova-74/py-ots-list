import { CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Link } from "react-router-dom"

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

type ChartRow = { id: string | number; name: string; value: number; href?: string }

export function RankedBarChart({ label, rows, max, format }: {
  label: string; rows: ChartRow[]; max: number; format: (value: number) => string
}) {
  return <div data-slot="ranked-chart" className="ranked-chart" role="list" aria-label={label}>
    {rows.map(({ id, name, value, href }) => <div key={id} className="ranked-row" role="listitem">
      <div className="ranked-label">
        {href ? <Link to={href}>{name}</Link> : <span>{name}</span>}
        <span className="number">{format(value)}</span>
      </div>
      <div className="ranked-track" aria-hidden="true"><div style={{ width: `${Math.abs(value) / max * 100}%` }} /></div>
    </div>)}
  </div>
}

export function ShareChart({ label, rows, total, count, share }: {
  label: string; rows: ChartRow[]; total: number; count: (value: number) => string; share: (value: number) => string
}) {
  const slices = rows.map((row, index) => ({
    ...row,
    fill: `color-mix(in oklch, var(--foreground) ${100 - index * 13}%, var(--background))`,
  }))

  return <div className="share-chart" data-slot="share-chart">
    <div className="share-ring" aria-hidden="true">
      <PieChart width={154} height={154} accessibilityLayer={false}>
        <Pie data={slices} dataKey="value" nameKey="name" innerRadius={53} outerRadius={73}
          stroke="var(--background)" strokeWidth={2} isAnimationActive={false} />
      </PieChart>
      <span className="number">{count(total)}</span>
    </div>
    <div className="share-legend" role="list" aria-label={label}>
      {slices.map(({ id, name, value, fill }) => <div key={id} className="share-row" role="listitem">
        <div className="share-name"><span aria-hidden="true" style={{ background: fill }} /><span>{name}</span></div>
        <span className="number">{count(value)}</span>
        <span className="share-percent number">{share(value)}</span>
      </div>)}
    </div>
  </div>
}

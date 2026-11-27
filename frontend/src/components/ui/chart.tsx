import { Area, AreaChart, CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Link } from "react-router-dom"

type Props = {
  points: { at: number; value: number | null }[]
  label: (value: unknown) => string
  tickLabel?: (value: number) => string
  seriesName: string
  showDots: boolean
  maximum?: number
  valueLabel?: (value: number) => string
}

// shadcn chart container for a neutral time series.
export function TimeSeriesChart({ points, label, tickLabel = label, seriesName, showDots, maximum, valueLabel }: Props) {
  return <div data-slot="chart" className="chart">
    <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: 240 }}>
      <LineChart data={points} title={seriesName} accessibilityLayer margin={{ left: 8, right: 16, top: 16 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="at" tickFormatter={tickLabel} minTickGap={36} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
        <YAxis dataKey="value" width="auto" domain={[0, maximum ?? "auto"]} tickFormatter={valueLabel} allowDecimals={maximum !== undefined} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
        <Tooltip labelFormatter={label} formatter={valueLabel as ((value: unknown) => string) | undefined} contentStyle={{ background: "var(--popover)", borderColor: "var(--border)" }} />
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


export function DivergingChart({ label, rows, format }: {
  label: string; rows: ChartRow[]; format: (value: number) => string
}) {
  const max = Math.max(...rows.map(({ value }) => Math.abs(value)))
  return <div className="movers-plot" role="list" aria-label={label}>
    {rows.map(({ id, href, name, value }) => <div className="movers-row" role="listitem" key={id}>
      <Link to={href!}>{name}</Link>
      <div className="movers-track" aria-hidden="true">
        <div data-loss={value < 0} style={{ width: `${Math.abs(value) / max * 50}%` }} />
      </div>
      <span className="number">{format(value)}</span>
    </div>)}
  </div>
}

export function ActivityHeatmap({ label, days, observation, points, locale }: {
  label: string; days: string[]; observation: string; points: { at: number; players: number | null }[]; locale: string
}) {
  const cells = Array.from({ length: 24 }, () => Array.from({ length: 7 }, () => ({ total: 0, count: 0 })))
  for (const point of points) {
    if (point.players === null) continue
    const stamp = new Date(point.at)
    const cell = cells[stamp.getHours()][(stamp.getDay() + 6) % 7]
    cell.total += point.players
    cell.count += 1
  }
  const max = Math.max(1, ...cells.flat().map(({ total, count }) => total / (count || 1)))
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  return <table className="activity-heatmap" aria-label={label}>
    <thead><tr><td /><>{days.map((day) => <th scope="col" key={day}>{day}</th>)}</></tr></thead>
    <tbody>{cells.map((row, hour) => <tr key={hour}>
      <th scope="row">{String(hour).padStart(2, "0")}:00</th>
      {row.map(({ total, count }, day) => {
        const text = count ? `${format.format(total / count)} · ${count} ${observation}` : "—"
        return <td key={day} data-observed={Boolean(count)} aria-label={text} title={text}
          style={{ opacity: count ? 0.2 + 0.8 * total / count / max : 1 }} />
      })}
    </tr>)}</tbody>
  </table>
}

export function CheckStrip({ label, states, points, date }: {
  label: string; states: readonly [string, string, string]; points: { at: number; success: boolean | null }[]
  date: (at: number) => string
}) {
  return <div className="check-strip" role="img" aria-label={label}>
    {points.map(({ at, success }) => {
      const index = success === null ? 2 : success ? 0 : 1
      return <span key={at} data-check={index} title={`${date(at)} · ${states[index]}`} />
    })}
  </div>
}

export function ShareTimeline({ points, series, title, tick, date, percent }: {
  points: { at: number; players: Record<string, number> }[]
  series: { key: string; name: string }[]; title: string
  tick: (value: number) => string; date: (value: unknown) => string; percent: (value: number) => string
}) {
  const data = points.map(({ at, players }) => {
    const total = Object.values(players).reduce((sum, value) => sum + value, 0)
    return { at, ...Object.fromEntries(series.map(({ key }) => [key, total ? (players[key] ?? 0) / total : null])) }
  })
  const fill = (index: number) => `color-mix(in oklch, var(--foreground) ${100 - index * 12}%, var(--background))`
  return <>
    <div className="chart" data-slot="chart">
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: 220 }}>
        <AreaChart data={data} title={title} accessibilityLayer margin={{ right: 16, top: 8 }}>
          <XAxis dataKey="at" tickFormatter={tick} minTickGap={36} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
          <YAxis domain={[0, 1]} width="auto" tickFormatter={percent} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
          <Tooltip labelFormatter={date} formatter={percent as (value: unknown) => string} contentStyle={{ background: "var(--popover)", borderColor: "var(--border)" }} />
          {series.map(({ key, name }, index) => <Area key={key} dataKey={key} name={name} stackId="share"
            stroke={fill(index)} fill={fill(index)} fillOpacity={1} isAnimationActive={false} />)}
        </AreaChart>
      </ResponsiveContainer>
    </div>
    <ul className="chart-key" aria-label={title}>
      {series.map(({ key, name }, index) => <li key={key}><span style={{ background: fill(index) }} />{name}</li>)}
    </ul>
  </>
}

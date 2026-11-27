import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

type Props = {
  points: { at: number; players: number | null }[]
  label: (value: unknown) => string
  seriesName: string
  showDots: boolean
}

// shadcn chart container with one neutral series for player history.
export function PlayerLineChart({ points, label, seriesName, showDots }: Props) {
  return <div data-slot="chart" className="chart">
    <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: 240 }}>
      <LineChart data={points} accessibilityLayer margin={{ left: 8, right: 16, top: 16 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="at" tickFormatter={label} minTickGap={56} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
        <YAxis dataKey="players" allowDecimals={false} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
        <Tooltip labelFormatter={label} contentStyle={{ background: "var(--popover)", borderColor: "var(--border)" }} />
        <Line dataKey="players" name={seriesName} stroke="var(--foreground)" strokeWidth={1.8} dot={showDots && { r: 2 }}
          connectNulls={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>
}

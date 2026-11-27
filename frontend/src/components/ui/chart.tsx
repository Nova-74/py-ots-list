import { Area, AreaChart, CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react"
import { Tooltip as HoverTooltip } from "radix-ui"
import { Button } from "./button"
import { Link } from "react-router-dom"

type Props = {
  points: { at: number; value: number | null }[]
  label: (value: unknown) => string
  tickLabel?: (value: number) => string
  seriesName: string
  showDots: boolean
  maximum?: number
  valueLabel?: (value: number) => string
  stroke?: string
}

function ChartTooltipContent({ title, rows, announce }: { title: string; rows: [string, string?][]; announce?: boolean }) {
  return <div className="chart-tooltip" data-slot="chart-tooltip" role={announce ? "status" : undefined}>
    <span className="chart-tooltip-title">{title}</span>
    {rows.map(([name, value]) => <div key={name} className="chart-tooltip-row">
      <span>{name}</span><span className="number">{value}</span>
    </div>)}
  </div>
}

function useChartPointer() {
  const element = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<"hover" | "tap" | "legend" | "dismissed">("hover")
  useEffect(() => {
    if (mode !== "tap" && mode !== "legend") return
    const chart = element.current!
    const dismissOutside = (event: globalThis.PointerEvent) => {
      if (!chart.contains(event.target as Node)) setMode("dismissed")
    }
    document.addEventListener("pointerdown", dismissOutside, true)
    return () => document.removeEventListener("pointerdown", dismissOutside, true)
  }, [mode])
  return {
    container: {
      ref: element,
      onPointerDownCapture: (event: PointerEvent) => setMode(event.pointerType === "mouse" ? "hover" : "tap"),
      onPointerMoveCapture: (event: PointerEvent) => {
        if (event.pointerType === "mouse") setMode("hover")
      },
      onPointerCancel: () => setMode("dismissed"),
      onKeyDownCapture: () => setMode("hover"),
    },
    mode,
    setMode,
  }
}

function ChartTooltip({ date = String, format = String, itemLabel, mode }: {
  date?: (value: unknown) => string; format?: (value: number) => string; itemLabel?: string
  mode: ReturnType<typeof useChartPointer>["mode"]
}) {
  return <Tooltip cursor={{ stroke: "var(--border)" }} wrapperStyle={{ zIndex: 1 }} isAnimationActive={false}
    trigger={mode === "tap" ? "click" : "hover"} active={mode === "dismissed" || mode === "legend" ? false : undefined}
    content={({ active, label, payload, accessibilityLayer }) =>
    active && payload.length > 0 ? <ChartTooltipContent title={itemLabel ? String(payload[0].name) : date(label)}
      rows={payload.map(({ name, value }) => [itemLabel ?? String(name), format(Number(value))])} announce={accessibilityLayer} /> : null
  } />
}

export function TimeSeriesChart({ points, label, tickLabel = label, seriesName, showDots, maximum, valueLabel, stroke = "var(--foreground)" }: Props) {
  const { container, mode } = useChartPointer()
  return <div data-slot="chart" className="chart" {...container}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: 240 }}>
      <LineChart data={points} title={seriesName} accessibilityLayer margin={{ left: 8, right: 16, top: 16 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="at" tickFormatter={tickLabel} minTickGap={36} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
        <YAxis dataKey="value" width="auto" domain={[0, maximum ?? "auto"]} tickFormatter={valueLabel} allowDecimals={maximum !== undefined} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
        <ChartTooltip mode={mode} date={label} format={valueLabel} />
        <Line dataKey="value" name={seriesName} stroke={stroke} strokeWidth={1.8} dot={showDots && { r: 2 }}
          connectNulls={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>
}

type ChartRow = { id: string | number; name: string; value: number; href?: string; color?: string }

export function RankedBarChart({ label, rows, max, format, tone }: {
  label: string; rows: ChartRow[]; max: number; format: (value: number) => string; tone?: "decline"
}) {
  return <div data-slot="ranked-chart" className="ranked-chart" data-tone={tone} role="list" aria-label={label}>
    {rows.map(({ id, name, value, href, color }) => <div key={id} className="ranked-row" role="listitem">
      <div className="ranked-label">
        {href ? <Link to={href}>{name}</Link> : <span>{name}</span>}
        <span className="number">{format(value)}</span>
      </div>
      <div className="ranked-track" aria-hidden="true"><div style={{ width: `${Math.abs(value) / max * 100}%`, background: color }} /></div>
    </div>)}
  </div>
}

export function ShareChart({ label, playersLabel, rows, total, count, share }: {
  label: string; playersLabel: string; rows: (ChartRow & { color: string })[]; total: number; count: (value: number) => string; share: (value: number) => string
}) {
  const { container: { ref, ...pointer }, mode, setMode } = useChartPointer()
  const [selectedId, select] = useState<ChartRow["id"]>()
  const selected = mode === "legend" ? rows.find(({ id }) => id === selectedId) : undefined
  const slices = rows.map((row) => ({
    ...row, fill: row.color, fillOpacity: selected && row !== selected ? 0.35 : 1,
    "data-selected": row === selected,
  }))
  const format = (value: number) => `${count(value)} · ${share(value)}`

  return <div ref={ref} className="share-chart" data-slot="share-chart" onKeyDown={(event) => {
    if (event.key === "Escape") setMode("dismissed")
  }}>
    <HoverTooltip.Provider disableHoverableContent>
      <HoverTooltip.Root open={Boolean(selected)}>
        <HoverTooltip.Trigger asChild>
          <div className="share-ring" aria-hidden="true" {...pointer}>
            <PieChart width={154} height={154} accessibilityLayer={false}>
              <Pie data={slices} dataKey="value" nameKey="name" innerRadius={53}
                outerRadius={(slice) => slice["data-selected"] ? 76 : 73}
                stroke="var(--background)" strokeWidth={2} isAnimationActive={false} />
              <ChartTooltip mode={mode} itemLabel={playersLabel} format={format} />
            </PieChart>
            <span className="number">{count(total)}</span>
          </div>
        </HoverTooltip.Trigger>
        {selected && <HoverTooltip.Portal>
          <HoverTooltip.Content side="top" sideOffset={6} collisionPadding={12} className="chart-tooltip-popover share-ring-tooltip"
            aria-label={`${selected.name} · ${playersLabel} ${format(selected.value)}`}>
            <ChartTooltipContent title={selected.name} rows={[[playersLabel, format(selected.value)]]} announce />
          </HoverTooltip.Content>
        </HoverTooltip.Portal>}
      </HoverTooltip.Root>
    </HoverTooltip.Provider>
    <div className="share-legend" role="list" aria-label={label}>
      {slices.map(({ id, name, value, fill, "data-selected": active }) => <div key={id} role="listitem">
        <Button type="button" variant="ghost" className="share-row" aria-pressed={active} onClick={() => {
          select(id)
          setMode("legend")
        }}>
          <span className="share-name"><span aria-hidden="true" style={{ background: fill }} /><span>{name}</span></span>
          <span className="number">{count(value)}</span>
          <span className="share-percent number">{share(value)}</span>
        </Button>
      </div>)}
    </div>
  </div>
}


export function DivergingChart({ label, rows, format }: {
  label: string; rows: ChartRow[]; format: (value: number) => string
}) {
  const max = Math.max(...rows.map(({ value }) => Math.abs(value)))
  return <div className="movers-plot" role="list" aria-label={label}>
    {rows.map(({ id, href, name, value }) => <div className="movers-row" role="listitem" key={id} data-gain={value > 0}>
      <Link to={href!}>{name}</Link>
      <div className="movers-track" aria-hidden="true">
        <div data-loss={value < 0} style={{ width: `${Math.abs(value) / max * 50}%` }} />
      </div>
      <span className="number">{format(value)}</span>
    </div>)}
  </div>
}

const heatmapDirections: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

export function ActivityHeatmap({ label, days, observation, points, locale, averageLabel, missing, scale }: {
  label: string; days: string[]; observation: string; averageLabel: string; missing: string; scale: [string, string]
  points: { at: number; players: number | null }[]; locale: string
}) {
  const [focused, setFocused] = useState(0)
  const [openCell, setOpenCell] = useState<number | null>(null)
  const cells = Array.from({ length: 24 }, () => Array.from({ length: 7 }, () => ({ total: 0, count: 0 })))
  for (const point of points) {
    if (point.players === null) continue
    const stamp = new Date(point.at)
    const cell = cells[stamp.getHours()][(stamp.getDay() + 6) % 7]
    cell.total += point.players
    cell.count += 1
  }
  const averages = cells.flat().filter(({ count }) => count).map(({ total, count }) => total / count)
  const minimum = Math.min(...averages)
  const spread = Math.max(1, Math.max(...averages) - minimum)
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  return <HoverTooltip.Provider delayDuration={100}>
    <table className="activity-heatmap" aria-label={label} onKeyDown={(event) => {
      const step = heatmapDirections[event.key]
      if (!step) return
      event.preventDefault()
      const next = Math.min(167, Math.max(0, focused + step))
      event.currentTarget.querySelector<HTMLButtonElement>(`[data-cell="${next}"]`)!.focus()
    }}>
      <thead><tr><td />{days.map((day) => <th scope="col" key={day}>{day}</th>)}</tr></thead>
      <tbody>{cells.map((row, hour) => {
        const time = `${String(hour).padStart(2, "0")}:00`
        return <tr key={hour}><th scope="row">{time}</th>
          {row.map(({ total, count }, day) => {
            const id = hour * 7 + day
            const heading = `${days[day]} · ${time}`
            const rows: [string, string?][] = count
              ? [[averageLabel, format.format(total / count)], [observation, format.format(count)]]
              : [[missing]]
            const description = [heading, ...rows.map((row) => row.join(" "))].join(", ")
            return <td key={day}>
              <HoverTooltip.Root open={openCell === id} onOpenChange={(open) => setOpenCell(open ? id : null)}>
                <HoverTooltip.Trigger asChild>
                  <Button type="button" variant="ghost" className="heatmap-cell" data-cell={id}
                    aria-label={description} tabIndex={focused === id ? 0 : -1}
                    onFocus={() => setFocused(id)} data-observed={Boolean(count)}
                    onClick={(event) => {
                      event.preventDefault()
                      setOpenCell(id)
                    }}
                    style={{ "--activity": `${count ? 100 * (total / count - minimum) / spread : 0}%` } as CSSProperties} />
                </HoverTooltip.Trigger>
                <HoverTooltip.Portal><HoverTooltip.Content aria-label={description} sideOffset={6} className="chart-tooltip-popover">
                  <ChartTooltipContent title={heading} rows={rows} />
                </HoverTooltip.Content></HoverTooltip.Portal>
              </HoverTooltip.Root>
            </td>
          })}
        </tr>
      })}</tbody>
    </table>
    <div className="activity-heatmap-key">
      <span>{scale[0]}</span><span aria-hidden="true" /><span>{scale[1]}</span>
    </div>
  </HoverTooltip.Provider>
}

export function ShareTimeline({ points, series, title, tick, date, percent }: {
  points: { at: number; players: Record<string, number> }[]
  series: { key: string; name: string; color: string }[]; title: string
  tick: (value: number) => string; date: (value: unknown) => string; percent: (value: number) => string
}) {
  const { container, mode } = useChartPointer()
  const [selected, select] = useState<string | null>(null)
  const data = points.map(({ at, players }) => {
    const total = Object.values(players).reduce((sum, value) => sum + value, 0)
    return { at, ...Object.fromEntries(series.map(({ key }) => [key, total ? (players[key] ?? 0) / total : null])) }
  })
  return <>
    <div className="chart" data-slot="chart" {...container}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: 220 }}>
        <AreaChart data={data} title={title} accessibilityLayer margin={{ right: 16, top: 8 }}>
          <XAxis dataKey="at" tickFormatter={tick} minTickGap={36} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
          <YAxis domain={[0, 1]} width="auto" tickFormatter={percent} stroke="var(--muted-foreground)" tick={{ fontSize: 11 }} />
          <ChartTooltip mode={mode} date={date} format={percent} />
          {series.map(({ key, name, color }) => {
            const highlighted = selected === key
            const opacity = selected === null || highlighted ? 1 : 0.25
            return <Area key={key} dataKey={key} name={name} stackId="share"
              stroke={color} strokeOpacity={opacity} strokeWidth={highlighted ? 2 : 1}
              fill={color} fillOpacity={opacity} isAnimationActive={false} />
          })}
        </AreaChart>
      </ResponsiveContainer>
    </div>
    <ul className="chart-key" aria-label={title}>
      {series.map(({ key, name, color }) => <li key={key}>
        <Button type="button" variant="ghost" size="sm" aria-pressed={selected === key}
          onClick={() => select(selected === key ? null : key)}>
          <span className="chart-key-swatch" aria-hidden="true" style={{ background: color }} />{name}
        </Button>
      </li>)}
    </ul>
  </>
}

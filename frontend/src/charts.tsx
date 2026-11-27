import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { ActivityHeatmap, CheckStrip, DivergingChart, RankedBarChart, ShareChart, ShareTimeline, TimeSeriesChart } from "@/components/ui/chart"
import { Box, Heading, Inline, Link, Section, Subheading, Text } from "@/components/ui/layout"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { RailToc } from "@/components/ui/rail-toc"
import { historyRanges, type ActivityPoint, type ChartHistory, type CheckHistory, type DiscordHistory, type HistoryRange, type Popularity, type Reliability, type ShareHistory, useResource } from "./api"
import { pvpTypes, type Pvp } from "./i18n"
import { Loaded, type Ui } from "./shared"

const headings = [
  { id: "activity", key: "activity" },
  { id: "movers", key: "movers" },
  { id: "reliability", key: "reliability" },
  { id: "popularity", key: "popularityIndex" },
  { id: "discord", key: "discordCommunity" },
] as const

function useChartFormat(locale: Ui["locale"], range: HistoryRange) {
  const tick = new Intl.DateTimeFormat(locale, range === "24h"
    ? { hour: "2-digit", minute: "2-digit" }
    : { month: "short", day: "numeric" }).format
  const full = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format
  return {
    tick, date: (value: unknown) => full(Number(value)),
    number: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format,
    percent: new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format,
  }
}

type ChartFormat = ReturnType<typeof useChartFormat>

export default function ChartsPage({ t, locale }: Ui) {
  const [range, setRange] = useState<HistoryRange>("7d")
  const timeline = useResource<ChartHistory>(`/charts?range=${range}`)
  const popularity = useResource<Popularity>("/charts/popularity")
  const sections = useMemo(() => headings.map(({ id, key }) => ({ id, label: t(key) })), [t])
  const format = useChartFormat(locale, range)

  return <>
    <Box className="panel-heading charts-heading">
      <Heading>{t("charts")}</Heading>
      <ButtonGroup aria-label={t("chartRange")}>
        {historyRanges.map((value) => <Button key={value} size="sm" type="button" variant="outline"
          aria-pressed={range === value} onClick={() => setRange(value)}>{value}</Button>)}
      </ButtonGroup>
    </Box>
    <Box className="charts-layout">
      <RailToc title={t("chartIndex")} items={sections} />
      <Box className="charts-content">
        <Section className="charts-section" id="activity" aria-label={t("activity")}>
          <Subheading>{t("activity")}</Subheading>
          <Text className="chart-summary">{t(range === "24h" ? "chartSamples" : "chartHours")}</Text>
          <Loaded load={timeline} t={t}>{({ points }) => <Activity points={points} range={range} format={format} t={t} locale={locale} />}</Loaded>
        </Section>
        <Section className="charts-section" id="movers" aria-label={t("movers")}>
          <Subheading>{t("movers")}</Subheading>
          <Text className="chart-summary">{t(range === "24h" ? "moverHours" : "moverDays")}</Text>
          <Loaded load={timeline} t={t}>{(data) => <PlayerChanges data={data} format={format} t={t} locale={locale} />}</Loaded>
        </Section>
        <Section className="charts-section" id="reliability" aria-label={t("reliability")}>
          <Subheading>{t("reliability")}</Subheading>
          <Loaded load={timeline} t={t}>{({ points }) => <ResponseHistory points={points} format={format} t={t} />}</Loaded>
          <ReliabilityPanel range={range} format={format} t={t} />
        </Section>
        <Section className="charts-section" id="popularity" aria-label={t("popularity")}>
          <Subheading>{t("popularity")}</Subheading>
          <Text className="chart-summary">{t("nowData")}</Text>
          <Loaded load={popularity} t={t}>{(data) => <PlayerPopularity data={data} format={format} t={t} />}</Loaded>
          <Subheading className="chart-subsection">{t("historicalShare")}</Subheading>
          <Loaded load={timeline} t={t}>{({ clientHistory, pvpHistory }) =>
            <PopularityHistory client={clientHistory} pvp={pvpHistory} format={format} t={t} />}</Loaded>
        </Section>
        <Section className="charts-section" id="discord" aria-label={t("discordCommunity")}>
          <Subheading>{t("discordCommunity")}</Subheading>
          <DiscordPanel range={range} format={format} t={t} />
        </Section>
      </Box>
    </Box>
  </>
}

function Activity({ points, range, format, t, locale }: Ui & { points: ActivityPoint[]; range: HistoryRange; format: ChartFormat }) {
  const observed = points.filter(({ checked }) => checked !== null)
  if (!observed.length) return <Text className="message">{t("noChartHistory")}</Text>
  const weekdays = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format
  return <>
    <Box className="chart-pair">
      <Section aria-label={t("players")}>
        <Subheading>{t("players")}</Subheading>
        <TimeSeriesChart points={points.map(({ at, players }) => ({ at, value: players }))}
          label={format.date} tickLabel={format.tick} seriesName={t("players")} showDots={observed.length <= 12} />
      </Section>
      <Section aria-label={t("responding")}>
        <Subheading>{t("responding")}</Subheading>
        <TimeSeriesChart points={points.map(({ at, online }) => ({ at, value: online }))}
          label={format.date} tickLabel={format.tick} seriesName={t("responding")} showDots={observed.length <= 12} />
      </Section>
    </Box>
    <Text className="chart-summary">{t("observedActivity")}</Text>
    {range !== "24h" && <Section className="chart-subsection">
      <Subheading>{t("typicalActivity")}</Subheading><Text className="chart-summary">{t("localTime")}</Text>
      <ActivityHeatmap label={t("typicalActivity")} points={points} locale={locale} observation={t("observations")}
        days={Array.from({ length: 7 }, (_, index) => weekdays(Date.UTC(2026, 0, 5 + index)))} />
    </Section>}
  </>
}

function PlayerChanges({ data, format, t, locale }: Ui & { data: ChartHistory; format: ChartFormat }) {
  const { gains, losses, comparable, surges } = data
  const signed = new Intl.NumberFormat(locale, { signDisplay: "always" }).format
  const rows = [...gains, ...losses].map(({ server_id, name, change }) => ({
    id: server_id, name, value: change, href: `/servers/${server_id}`,
  }))
  return <Box className="chart-pair">
    <Section>
      <Subheading>{t("netMovers")}</Subheading>
      {rows.length ? <DivergingChart label={t("netMovers")} rows={rows} format={signed} />
        : <Text className="chart-summary">{t(comparable ? "flatMovers" : "sparseMovers")}</Text>}
    </Section>
    <Section>
      <Subheading>{t("surges")}</Subheading><Text className="chart-summary">{t("surgeHint")}</Text>
      {surges.length ? <Box className="chart-key-list">{surges.map(({ server_id, name, change, before, after, at }) =>
        <Box key={server_id} className="surge-row">
          <Link to={`/servers/${server_id}`}>{name}</Link><Text className="number">{signed(change)}</Text>
          <Text className="chart-summary">{format.number(before)} → {format.number(after)} · {format.date(at)}</Text>
        </Box>)}</Box> : <Text className="chart-summary">{t("noSurges")}</Text>}
    </Section>
  </Box>
}

function ResponseHistory({ points, format, t }: { points: ActivityPoint[]; format: ChartFormat; t: Ui["t"] }) {
  const observed = points.filter(({ checked }) => checked)
  if (!observed.length) return <Text className="chart-summary">{t("noChartHistory")}</Text>
  return <Box className="chart-pair">
    <Section><Subheading>{t("responseShare")}</Subheading>
      <TimeSeriesChart points={points.map(({ at, checked, online }) => ({ at, value: checked ? online! / checked : null }))}
        maximum={1} valueLabel={format.percent} label={format.date} tickLabel={format.tick} seriesName={t("responseShare")} showDots={observed.length <= 12} />
    </Section>
    <Section><Subheading>{t("checkedServers")}</Subheading>
      <TimeSeriesChart points={points.map(({ at, checked }) => ({ at, value: checked }))}
        label={format.date} tickLabel={format.tick} seriesName={t("checkedServers")} showDots={observed.length <= 12} />
    </Section>
  </Box>
}

function ReliabilityPanel({ range, format, t }: { range: HistoryRange; format: ChartFormat; t: Ui["t"] }) {
  const [open, setOpen] = useState<number>()
  const load = useResource<Reliability>(`/charts/reliability?range=${range}`)
  return <Section className="chart-subsection">
    <Subheading>{t("observedFailures")}</Subheading>
    <Loaded load={load} t={t}>{({ items }) => items.length ? <Box className="check-rows">
      {items.map(({ server_id, name, attempts, failures }) => <Box key={server_id}>
        <Button type="button" variant="ghost" className="check-toggle" aria-expanded={open === server_id}
          onClick={() => setOpen(open === server_id ? undefined : server_id)}>
          <Inline>{name}</Inline><Inline className="number">{format.percent(failures / attempts)} · {failures}/{attempts} {t("failedChecks")}</Inline>
        </Button>
        {open === server_id && <ServerChecks id={server_id} range={range} format={format} t={t} />}
      </Box>)}
    </Box> : <Text className="chart-summary">{t("failuresEmpty")}</Text>}</Loaded>
  </Section>
}

function ServerChecks({ id, range, format, t }: { id: number; range: HistoryRange; format: ChartFormat; t: Ui["t"] }) {
  const load = useResource<CheckHistory>(`/charts/checks/${id}?range=${range}`)
  const states = [t("checkSuccess"), t("checkFailure"), t("checkMissing")] as const
  return <Loaded load={load} t={t}>{({ points }) => <>
    <CheckStrip label={t("reliability")} date={format.date} points={points} states={states} />
    <Box className="check-legend">{states.map((name, index) => <Text key={name} data-check={index}>{name}</Text>)}</Box>
  </>}</Loaded>
}

function PlayerPopularity({ data, format, t }: { data: Popularity; format: ChartFormat; t: Ui["t"] }) {
  const { total, client, pvp, worlds, otherPlayers } = data
  if (!total) return <Text className="chart-summary">{t("noOnlinePlayers")}</Text>
  const share = (value: number) => format.percent(value / total)
  const clientRows = client.map(({ name, players }) => ({
    id: JSON.stringify(name), name: name === null ? t("otherClients") : name || t("unknownChartCategory"), value: players,
  }))
  const pvpRows = pvp.map(({ name, players }) => ({ id: name, name: t(name || "unknownChartCategory"), value: players }))
  const worldRows = worlds.map(({ id, name, players }) => ({ id, name, value: players, href: `/servers/${id}` }))
  return <>
    <Box className="chart-pair">
      <Section aria-label={t("clientShare")}>
        <Subheading>{t("clientShare")}</Subheading>
        <ShareChart label={t("clientShare")} rows={clientRows} total={total} count={format.number} share={share} />
      </Section>
      <Section aria-label={t("pvpShare")}>
        <Subheading>{t("pvpShare")}</Subheading>
        <RankedBarChart label={t("pvpShare")} rows={pvpRows} max={total} format={share} />
      </Section>
    </Box>
    <Section className="chart-subsection">
      <Subheading>{t("concentration")}</Subheading>
      <RankedBarChart label={t("concentration")} rows={otherPlayers ? [...worldRows,
        { id: "other", name: t("otherWorlds"), value: otherPlayers }] : worldRows} max={total} format={share} />
    </Section>
  </>
}

function PopularityHistory({ client, pvp, format, t }: {
  client: ShareHistory; pvp: ShareHistory; format: ChartFormat; t: Ui["t"]
}) {
  if (!client.series.length && !pvp.series.length) return <Text className="chart-summary">{t("noShareHistory")}</Text>
  const name = (key: string, isPvp: boolean) => {
    if (key === "untracked") return t("untracked")
    if (key === "unreported") return t("unknownChartCategory")
    if (key === "other") return t("otherClients")
    const value = key.slice("value:".length)
    return isPvp ? t(pvpTypes.includes(value as Pvp) ? value as Pvp : "unknownChartCategory") : value
  }
  return <Box className="chart-pair">
    {([{ data: client, key: "clientHistory" }, { data: pvp, key: "pvpHistory" }] as const).map(({ data, key }) =>
      <Section key={key} aria-label={t(key)}>
        <Subheading>{t(key)}</Subheading>
        {data.series.length ? <ShareTimeline points={data.points}
          series={data.series.map((value) => ({ key: value, name: name(value, key === "pvpHistory") }))}
          title={t(key)} tick={format.tick} date={format.date} percent={format.percent} />
          : <Text className="chart-summary">{t("noShareHistory")}</Text>}
      </Section>)}
  </Box>
}

function DiscordPanel({ range, format, t }: { range: HistoryRange; format: ChartFormat; t: Ui["t"] }) {
  const [guild, setGuild] = useState("")
  const load = useResource<DiscordHistory>(`/charts/discord?range=${range}&guild=${encodeURIComponent(guild)}`)
  const approx = (value: number) => `≈${format.number(value)}`
  return <Loaded load={load} t={t}>{({ communities, guild: selected, points }) => {
    if (!communities.length) return <Text className="chart-summary">{t("noDiscord")}</Text>
    const observed = points.filter(({ members, online }) => members !== null || online !== null)
    return <>
      <Subheading>{t("discordLargest")}</Subheading>
      <RankedBarChart label={t("discordLargest")} max={Math.max(1, communities[0].members)}
        rows={communities.map(({ id, name, members }) => ({ id, name, value: members }))} format={approx} />
      <Section className="chart-subsection">
        <Label className="discord-history-label">{t("discordHistory")}<NativeSelect value={selected!} onChange={(event) => setGuild(event.target.value)}>
          {communities.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
        </NativeSelect></Label>
        {observed.length ? <Box className="chart-pair">
          {(["members", "online"] as const).map((key) => {
            const label = t(key === "members" ? "discordMembers" : "discordOnline")
            return <Section key={key} aria-label={label}>
              <Subheading>{label}</Subheading>
              <TimeSeriesChart points={points.map((point) => ({ at: point.at, value: point[key] }))}
                label={format.date} tickLabel={format.tick} seriesName={label} showDots={observed.length <= 12} />
            </Section>
          })}
        </Box> : <Text className="chart-summary">{t("noDiscord")}</Text>}
      </Section>
    </>
  }}</Loaded>
}
